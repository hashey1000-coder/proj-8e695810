import * as cheerio from "cheerio";
import { getDb } from "../db";
import { formatWaitTime, generateId, slugify } from "../utils";
import type { SourceConfig, ParsedWaitTime, HospitalDetails } from "./sources";
import { validateReading } from "./validate";
import { staleByMinutes } from "./freshness";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

/**
 * Trust sites occasionally drop a single connection ("fetch failed"),
 * which used to cost a whole half-hour cycle for that source. Retry a
 * couple of times with a short pause before giving up.
 */
export async function fetchWithRetry(
  url: string,
  init?: RequestInit,
  attempts = 3
): Promise<Response> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fetch(url, init);
    } catch (err) {
      lastError = err;
      if (i < attempts - 1) {
        await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
      }
    }
  }
  throw lastError;
}

function parseBody(body: string, config: SourceConfig): ParsedWaitTime[] {
  switch (config.sourceType) {
    case "json":
      return parseJson(body, config);
    case "plain-text":
      return parsePlainText(body, config);
    case "html-table":
      return parseHtmlTable(body, config);
    case "html-embedded":
      return parseHtmlEmbedded(body, config);
    case "generic":
    default:
      return parseGeneric(body, config);
  }
}

/** One-line description of a page that gave no figures: size, title, and
 *  whether it mentions a wait at all. */
export function describePage(body: string): string {
  const title = body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1].replace(/\s+/g, " ").trim().slice(0, 60);
  const mentionsWait = /wait/i.test(body.replace(/<[^>]+>/g, " "));
  return `${body.length} bytes, title "${title ?? "none"}", ${mentionsWait ? "mentions waits" : "no mention of waits"}`;
}

export async function scrapeSource(config: SourceConfig): Promise<{
  success: boolean;
  hospitalsUpdated: number;
  errors: string[];
}> {
  const errors: string[] = [];
  let hospitalsUpdated = 0;

  try {
    // A page that loads but has no figures (Torbay does this every few
    // runs) is fetched once more after a short pause before we give up.
    let body = "";
    let parsed: ParsedWaitTime[] = [];
    for (let attempt = 1; attempt <= 2; attempt++) {
      const response = await fetchWithRetry(config.sourceUrl, {
        headers: { "User-Agent": USER_AGENT },
      });

      if (!response.ok) {
        return {
          success: false,
          hospitalsUpdated: 0,
          errors: [`HTTP ${response.status} from ${config.sourceUrl}`],
        };
      }

      body = await response.text();

      // Refuse figures the trust's own page says it hasn't refreshed.
      const pageText = body
        .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ");
      const staleFor = staleByMinutes(pageText);
      if (staleFor !== null) {
        const hrs = Math.round(staleFor / 60);
        return {
          success: false,
          hospitalsUpdated: 0,
          errors: [`page says its figures were last updated ${hrs >= 48 ? `${Math.round(hrs / 24)} days` : `${hrs} hours`} ago — not published as live`],
        };
      }

      parsed = parseBody(body, config);
      if (parsed.length > 0 || attempt === 2) break;
      await new Promise((r) => setTimeout(r, 5000));
    }

    if (parsed.length === 0) {
      // Say what came back, so a block page or redesign shows in the run log.
      errors.push(`No wait times found in response (${describePage(body)})`);
    }

    const db = getDb();
    const trustId = ensureTrust(db, config);
    db.prepare("UPDATE trusts SET wait_metric = ? WHERE id = ? AND (wait_metric IS NULL OR wait_metric != ?)")
      .run(config.metric, trustId, config.metric);

    for (const p of parsed) {
      try {
        const check = validateReading(p);
        if (!check.ok) {
          errors.push(`${p.hospitalName}: rejected ${check.reason}`);
          continue;
        }
        const hospitalId = ensureHospital(
          db, p, config, trustId,
          config.hospitals.find((h) => h.slug === p.hospitalSlug)?.details
        );
        db.prepare(
          `INSERT INTO wait_readings (id, hospital_id, wait_minutes, patients_waiting, total_patients, source_timestamp, freshness, wait_label)
           VALUES (?, ?, ?, ?, ?, datetime('now'), 'live', ?)`
        ).run(generateId(), hospitalId, p.waitMinutes, p.patientsWaiting ?? null, p.totalPatients ?? null, p.waitLabel ?? null);
        // Keep opening hours in sync when the source publishes them
        if (p.openingHours) {
          db.prepare(
            "UPDATE hospitals SET opening_hours = ?, updated_at = datetime('now') WHERE id = ? AND (opening_hours IS NULL OR opening_hours != ?)"
          ).run(p.openingHours, hospitalId, p.openingHours);
        }
        hospitalsUpdated++;
      } catch (err) {
        errors.push(`${p.hospitalName}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
  }

  return { success: errors.length === 0 || hospitalsUpdated > 0, hospitalsUpdated, errors };
}

export function parseJson(body: string, config: SourceConfig): ParsedWaitTime[] {
  const results: ParsedWaitTime[] = [];
  try {
    const data = JSON.parse(body);
    const items = Array.isArray(data) ? data : [data];

    for (const item of items) {
      const siteName = item.Site || item.site || item.name || item.hospital || "";
      const mapping = config.hospitals.find(
        (h) => siteName.toLowerCase().includes(h.siteKey.toLowerCase())
      );
      if (!mapping) continue;

      const waitMinutes = item.WTBS ?? item.waitMinutes ?? item.wait_minutes ?? item.waitTime ?? null;

      results.push({
        hospitalSlug: mapping.slug,
        hospitalName: mapping.name,
        waitMinutes: typeof waitMinutes === "number" ? waitMinutes : parseWaitText(String(waitMinutes)),
        waitLabel: typeof waitMinutes === "number" ? null : parseWaitLabel(String(waitMinutes)),
        type: mapping.type,
      });
    }
  } catch {
    // not valid JSON
  }
  return results;
}

export function parsePlainText(body: string, config: SourceConfig): ParsedWaitTime[] {
  const text = body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const wait = parseWait(text);
  const mapping = config.hospitals[0];
  if (!mapping) return [];

  return [{
    hospitalSlug: mapping.slug,
    hospitalName: mapping.name,
    waitMinutes: wait?.minutes ?? null,
    waitLabel: wait?.label ?? null,
    type: mapping.type,
  }];
}

export function parseHtmlTable(body: string, config: SourceConfig): ParsedWaitTime[] {
  const $ = cheerio.load(body);
  const results: ParsedWaitTime[] = [];

  // Strategy 1: actual HTML tables (NCIC-style)
  $("table tr, tbody tr").each((_i, row) => {
    const cells = $(row).find("td");
    if (cells.length < 2) return;

    const cellTexts = cells.map((_j, c) => $(c).text().trim()).get();
    const firstCell = cellTexts[0];
    if (!firstCell) return;

    const mapping = config.hospitals.find(
      (h) => firstCell.toLowerCase().includes(h.siteKey.toLowerCase())
    );
    if (!mapping) return;

    let waitMinutes: number | null = null;
    let waitLabel: string | null = null;
    let totalPatients: number | null = null;

    for (const text of cellTexts.slice(1)) {
      if (text === "CLOSED" || text === "-" || text === "No data") continue;
      const parsed = parseWait(text);
      if (parsed !== null && waitMinutes === null) {
        waitMinutes = parsed.minutes;
        waitLabel = parsed.label;
        continue;
      }
      const num = parseInt(text);
      if (!isNaN(num) && num >= 0 && num < 500 && totalPatients === null) {
        totalPatients = num;
      }
    }

    results.push({
      hospitalSlug: mapping.slug,
      hospitalName: mapping.name,
      waitMinutes,
      waitLabel,
      totalPatients,
      type: mapping.type,
    });
  });

  if (results.length > 0) return results;

  // Strategy 2: div-based blocks (Kent UTC-style with .waiting-times sections)
  $(".waiting-times, .live-service-data-wrapper, [class*='wait-time']").each((_i, section) => {
    const sectionEl = $(section);
    const heading = sectionEl.find("h2, h3.site-name, .site-data-content h2").first().text().trim();
    if (!heading) return;

    const mapping = config.hospitals.find(
      (h) => heading.toLowerCase().includes(h.siteKey.toLowerCase())
    );
    if (!mapping) return;
    if (results.find((r) => r.hospitalSlug === mapping.slug)) return;
    // Kent prints "Last updated" per unit: skip a unit whose own figures
    // have stopped refreshing even while the rest of the page is current.
    if (staleByMinutes(sectionEl.text()) !== null) return;

    let dataNumbers = sectionEl.find(".data-number, .data-display").map((_j, el) => $(el).text().trim()).get().filter(Boolean);
    if (dataNumbers.length === 0) {
      dataNumbers = sectionEl.find(".data-item").map((_j, el) => $(el).text().trim()).get().filter(Boolean);
    }
    let waitMinutes: number | null = null;
    let waitLabel: string | null = null;
    let patientsWaiting: number | null = null;

    for (const text of dataNumbers) {
      const parsed = parseWait(text);
      if (parsed !== null) {
        if (waitMinutes === null) {
          waitMinutes = parsed.minutes;
          waitLabel = parsed.label;
        }
        continue;
      }
      const num = parseInt(text.replace(/[^\d]/g, ""));
      if (!isNaN(num) && num >= 0 && num < 500 && patientsWaiting === null) {
        patientsWaiting = num;
      }
    }

    if (waitMinutes !== null || patientsWaiting !== null) {
      results.push({
        hospitalSlug: mapping.slug,
        hospitalName: mapping.name,
        waitMinutes,
        waitLabel,
        patientsWaiting,
        type: mapping.type,
      });
    }
  });

  return results;
}

function parseWaitNearLabel(text: string): number | null {
  const labelPattern = /(?:wait(?:ing)?\s+(?:time\s+)?to\s+be\s+seen|current\s+(?:longest\s+)?wait|wait\s+time\s+to\s+be\s+seen)[^]*?(\d+)\s*(?:hours?|hrs?|h)\s*[,&]?\s*(\d+)\s*(?:minutes?|mins?|m)/i;
  const m = text.match(labelPattern);
  if (m) return parseInt(m[1]) * 60 + parseInt(m[2]);
  const labelMins = text.match(/(?:wait(?:ing)?\s+(?:time\s+)?to\s+be\s+seen|current\s+wait)[^]*?(\d+)\s*(?:minutes?|mins?)/i);
  if (labelMins) return parseInt(labelMins[1]);
  const overLabel = text.match(/(?:wait(?:ing)?\s+(?:time\s+)?to\s+be\s+seen|current\s+wait)[^]*?(?:over|more than)\s+(\d+)\s*(?:hours?|hrs?)/i);
  if (overLabel) return parseInt(overLabel[1]) * 60 + 30;
  return null;
}

export function parseHtmlEmbedded(body: string, config: SourceConfig): ParsedWaitTime[] {
  const $ = cheerio.load(body);
  const results: ParsedWaitTime[] = [];

  if (config.hospitals.length === 1 && config.hospitals[0].siteKey === "default") {
    const mapping = config.hospitals[0];
    const pageText = $("body").text();
    let waitMinutes: number | null = null;
    let waitLabel: string | null = null;

    // A source can name the exact element holding its figure (Milton Keynes
    // shows a triage wait and a time in department side by side).
    if (config.waitSelector) {
      const w = parseWait($(config.waitSelector).first().text());
      if (w) {
        waitMinutes = w.minutes;
        waitLabel = w.label;
      }
    }

    const triageEl = $("[class*='AverageWaitTime']:not([class*='AverageWaitTime2']), [class*='averageWaitTime']:not([class*='averageWaitTime2'])").first();
    if (waitMinutes === null && triageEl.length) waitMinutes = parseWaitText(triageEl.text());

    if (waitMinutes === null) waitMinutes = parseWaitNearLabel(pageText);
    if (waitMinutes === null) waitMinutes = parseWaitText(pageText);
    let totalPatients: number | null = null;

    const patientsText = config.patientsSelector ? $(config.patientsSelector).first().text() : pageText;
    const patientMatch = patientsText.match(/(\d+)\s*patient/i);
    if (patientMatch) totalPatients = parseInt(patientMatch[1]);

    if (waitMinutes !== null) {
      results.push({
        hospitalSlug: mapping.slug,
        hospitalName: mapping.name,
        waitMinutes,
        waitLabel,
        totalPatients,
        type: mapping.type,
      });
    }
    return results;
  }

  interface EmbeddedCandidate { slug: string; name: string; wait: number; label: string | null; type?: "AE" | "MIU" | "UTC"; len: number }
  const candidates: EmbeddedCandidate[] = [];

  for (const mapping of config.hospitals) {
    const sections = $("tr, .department, .site, .hospital, [class*='site'], [class*='hospital'], [class*='panel'], [class*='card'], [class*='monitor']");
    sections.each((_i, el) => {
      const text = $(el).text();
      const lower = text.toLowerCase();
      if (!lower.includes(mapping.siteKey.toLowerCase())) return;
      // A block that also names another of the trust's sites can't say whose
      // figure it holds — North Cheshire's page gave Runcorn ("Data
      // unavailable") Warrington's "Over 4 hours" this way. Better no figure
      // than someone else's.
      if (config.hospitals.some((o) => o.slug !== mapping.slug && lower.includes(o.siteKey.toLowerCase()))) return;

      const wait = parseWait(text);
      if (wait !== null) {
        candidates.push({
          slug: mapping.slug, name: mapping.name,
          wait: wait.minutes, label: wait.label, type: mapping.type, len: text.length,
        });
      }
    });
  }

  candidates.sort((a, b) => a.len - b.len);
  const seen = new Set<string>();
  for (const c of candidates) {
    if (seen.has(c.slug)) continue;
    seen.add(c.slug);
    results.push({
      hospitalSlug: c.slug,
      hospitalName: c.name,
      waitMinutes: c.wait,
      waitLabel: c.label,
      type: c.type,
    });
  }

  return results;
}

export function parseGeneric(body: string, config: SourceConfig): ParsedWaitTime[] {
  const $ = cheerio.load(body);
  const results: ParsedWaitTime[] = [];

  const selectors = [
    "[class*='wait'], [class*='Wait']",
    "[class*='department-time']",
    "table tr",
    ".department, .location, .site, .ed-section",
    "[class*='hospital'], [class*='Hospital']",
    "article, .card, .panel",
    "section, .content-item-container",
    ".row",
  ];

  const norm = (s: string) => s.toLowerCase().replace(/[‘’′`]/g, "'");

  interface Candidate { text: string; slug: string; name: string; wait: number; label: string | null; type?: "AE" | "MIU" | "UTC"; len: number; closed: boolean }
  const candidates: Candidate[] = [];

  for (const selector of selectors) {
    $(selector).each((_i, el) => {
      const text = $(el).text();
      const textLen = text.length;
      const normText = norm(text);

      for (const mapping of config.hospitals) {
        if (!normText.includes(norm(mapping.siteKey))) continue;
        // Never take a figure from a block that also names another site.
        if (config.hospitals.some((o) => o.slug !== mapping.slug && normText.includes(norm(o.siteKey)))) continue;
        const wait = parseWait(text);
        if (wait === null) continue;
        // A block that publishes its own status element (Cornwall's
        // `MIUWaits_Status_Open` / `MIUWaits_Status_Closed`) is believed over its
        // wording: its opening-hours notes routinely say things like "Closed on
        // Friday 25 December. Usually open every day…" while the unit is open,
        // which the keyword check below read as closed — dropping six open
        // Cornish units for a week over Christmas 2026.
        const statusEls = $(el).find("[class*='Status_Open'], [class*='Status_Closed']");
        let closed: boolean;
        if (statusEls.length === 1) {
          closed = /Status_Closed/.test(statusEls.attr("class") ?? "");
        } else {
          // No single status element: fall back to the wording. Ignore "closed"
          // inside X-ray schedule notes ("Open X-Ray: Closed on Sunday"), which
          // aren't the unit's own status.
          const statusText = text.replace(/(?:open|closed)\s*x-?ray:[^.]*\.?/gi, " ");
          closed = /\bcurrently closed\b|\breopening on\b|\bclosed\b/i.test(statusText);
        }
        candidates.push({
          text, slug: mapping.slug, name: mapping.name,
          wait: wait.minutes, label: wait.label, type: mapping.type, len: textLen, closed,
        });
      }
    });
  }

  // Prefer the smallest container for each hospital (most specific match)
  // Among similarly-sized containers, deprioritize children's departments
  const isChildrens = (t: string) => /\bchildren'?s?\b|\bpaediatric\b|\bpediatric\b/i.test(t);
  candidates.sort((a, b) => {
    if (a.len !== b.len) return a.len - b.len;
    const ac = isChildrens(a.text) ? 1 : 0;
    const bc = isChildrens(b.text) ? 1 : 0;
    return ac - bc;
  });
  const seen = new Set<string>();
  for (const c of candidates) {
    if (seen.has(c.slug)) continue;
    // Skip children's dept if an adult candidate exists for the same slug
    if (isChildrens(c.text) && candidates.some(o => o.slug === c.slug && !isChildrens(o.text) && o.wait !== null)) continue;
    seen.add(c.slug);
    if (c.closed) continue;
    // Capture opening hours when the source publishes them alongside the wait
    // (Cornwall's blocks read "Open: Every day, 8am to 8pm. Walk in or…").
    const openMatch = c.text
      .replace(/\s+/g, " ")
      .match(/Open:\s*([^.]{3,100}\.)/);
    results.push({
      hospitalSlug: c.slug,
      hospitalName: c.name,
      waitMinutes: c.wait,
      waitLabel: c.label,
      type: c.type,
      openingHours: openMatch ? `Open: ${openMatch[1].trim()}` : null,
    });
  }

  if (results.length === 0 && config.hospitals.length === 1) {
    const pageText = $("body").text();
    const waitMinutes = parseWaitText(pageText);
    if (waitMinutes !== null) {
      results.push({
        hospitalSlug: config.hospitals[0].slug,
        hospitalName: config.hospitals[0].name,
        waitMinutes,
        type: config.hospitals[0].type,
      });
    }
  }

  return results;
}

/**
 * Minutes for ranking plus, when the trust only gives a band or range, the
 * trust's own wording to display ("Over 6 hr", "2 hr 30 min – 3 hr") so the
 * site never shows a precise-looking midpoint the trust didn't publish.
 */
export function parseWait(text: string): { minutes: number; label: string | null } | null {
  if (!text) return null;
  const exact = (minutes: number) => ({ minutes, label: null });

  // "2:00 hrs" / "0:30 hrs" (Wigan): clock-style hours and minutes. Checked
  // first, or the hours-only rule below would read "00 hrs" as no wait.
  const clockMatch = text.match(/\b(\d{1,2}):([0-5]\d)\s*(?:hours?|hrs?)\b/i);
  if (clockMatch) return exact(parseInt(clockMatch[1]) * 60 + parseInt(clockMatch[2]));

  const rangeMatch = text.match(/(\d+)\s*(?:hours?|hrs?)\s*(?:(\d+)\s*(?:minutes?|mins?))?\s*-\s*(\d+)\s*(?:hours?|hrs?)\s*(?:(\d+)\s*(?:minutes?|mins?))?/i);
  if (rangeMatch) {
    const low = parseInt(rangeMatch[1]) * 60 + (rangeMatch[2] ? parseInt(rangeMatch[2]) : 0);
    const high = parseInt(rangeMatch[3]) * 60 + (rangeMatch[4] ? parseInt(rangeMatch[4]) : 0);
    return { minutes: Math.round((low + high) / 2), label: `${formatWaitTime(low)} – ${formatWaitTime(high)}` };
  }

  const mixedRangeMatch = text.match(/(\d+)\s*(?:minutes?|mins?)\s*-\s*(\d+)\s*(?:hours?|hrs?)\s*(?:(\d+)\s*(?:minutes?|mins?))?/i);
  if (mixedRangeMatch) {
    const low = parseInt(mixedRangeMatch[1]);
    const high = parseInt(mixedRangeMatch[2]) * 60 + (mixedRangeMatch[3] ? parseInt(mixedRangeMatch[3]) : 0);
    return { minutes: Math.round((low + high) / 2), label: `${formatWaitTime(low)} – ${formatWaitTime(high)}` };
  }

  const hourMinMatch = text.match(/(\d+)\s*(?:hours?|hrs?|h)\s*(?:&amp;|&|,|and)?\s*(\d+)\s*(?:minutes?|mins?|m)/i);
  if (hourMinMatch) return exact(parseInt(hourMinMatch[1]) * 60 + parseInt(hourMinMatch[2]));

  const moreMatch = text.match(/(?:over|more than)\s+(\d+)\s*(?:hours?|hrs?)/i);
  if (moreMatch) return { minutes: parseInt(moreMatch[1]) * 60 + 30, label: `Over ${moreMatch[1]} hr` };

  const lessMatch = text.match(/(?:less than|under)\s+(\d+)\s*(?:hours?|hrs?)/i);
  if (lessMatch) return { minutes: Math.max(parseInt(lessMatch[1]) * 60 - 30, 15), label: `Under ${lessMatch[1]} hr` };

  const hoursOnly = text.match(/(\d+)\s*(?:hours?|hrs?|h)\b/i);
  if (hoursOnly) {
    const hrs = parseInt(hoursOnly[1]);
    if (hrs >= 0 && hrs < 24) return exact(hrs * 60);
  }

  const minsOnly = text.match(/(\d+)\s*(?:minutes?|mins?|m)\b/i);
  if (minsOnly) return exact(parseInt(minsOnly[1]));

  return null;
}

export function parseWaitText(text: string): number | null {
  return parseWait(text)?.minutes ?? null;
}

export function parseWaitLabel(text: string): string | null {
  return parseWait(text)?.label ?? null;
}

export function ensureTrust(db: ReturnType<typeof getDb>, config: SourceConfig): string {
  const slug = slugify(config.name);
  const existing = db.prepare("SELECT id FROM trusts WHERE slug = ?").get(slug) as { id: string } | undefined;
  if (existing) return existing.id;

  const id = generateId();
  db.prepare("INSERT INTO trusts (id, name, slug, source_url, country) VALUES (?, ?, ?, ?, ?)")
    .run(id, config.name, slug, config.sourceUrl, config.country);
  return id;
}

export function ensureHospital(
  db: ReturnType<typeof getDb>,
  p: ParsedWaitTime,
  config: { country: string; region: string },
  trustId: string,
  details?: HospitalDetails
): string {
  const existing = db.prepare("SELECT id FROM hospitals WHERE slug = ?").get(p.hospitalSlug) as { id: string } | undefined;
  if (existing) {
    if (details) {
      // Fill location fields the record is still missing; never overwrite.
      db.prepare(
        `UPDATE hospitals SET
           address = COALESCE(address, ?), city = COALESCE(city, ?), postcode = COALESCE(postcode, ?),
           lat = COALESCE(lat, ?), lng = COALESCE(lng, ?), opening_hours = COALESCE(opening_hours, ?)
         WHERE id = ? AND (lat IS NULL OR city IS NULL OR postcode IS NULL)`
      ).run(details.address, details.city, details.postcode, details.lat, details.lng, details.openingHours ?? null, existing.id);
    }
    return existing.id;
  }

  const id = generateId();
  db.prepare(
    `INSERT INTO hospitals (id, name, slug, type, country, region, trust_id, address, city, postcode, lat, lng, opening_hours)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id, p.hospitalName, p.hospitalSlug, p.type || "AE", config.country, config.region, trustId,
    details?.address ?? null, details?.city ?? null, details?.postcode ?? null,
    details?.lat ?? null, details?.lng ?? null, details?.openingHours ?? null
  );
  return id;
}
