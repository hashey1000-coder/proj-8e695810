/**
 * Many trust pages print when their figures were last refreshed. A page can
 * keep answering after its data feed stops — North Cheshire's sat on
 * "Wait times last updated: 22 Dec 2026 06:35" for days while we republished
 * its "Over 4 hours" as live every half hour. Reading that stamp lets the
 * scraper refuse figures the trust itself hasn't refreshed.
 */

/** Figures older than this, by the trust's own stamp, are not published as live. */
export const MAX_SOURCE_AGE_MINUTES = 180;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

// Separators between label, date and time vary by page (and by how tags
// were flattened), so allow spaces, commas and pipes between the parts, and
// a linking "on"/"at" ("Waiting times last updated at 27 December 2026 at 4:20pm").
const LEAD = String.raw`(?:last\s+updated|updated|correct\s+as\s+(?:of|at)|as\s+(?:of|at))[\s|]*:?[\s|]*(?:(?:on|at)[\s|]+)?`;
const DATE = String.raw`(?:[a-z]+day[\s,|]+)?(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\.?\s+(\d{4})`;
const TIME = String.raw`(\d{1,2})[:.](\d{2})\s*(am|pm)?`;
// "22 Dec 2026 06:35"  ·  "27 Dec 2026 at 3.40 pm"
const DATE_THEN_TIME = new RegExp(LEAD + DATE + String.raw`[\s,|]*(?:at[\s|]+)?` + TIME, "gi");
// "10:13 on 27th December 2026"  ·  "10:09 , Sunday, 27 December 2026"  ·  "3.40 pm, Sunday 27 December 2026"
const TIME_THEN_DATE = new RegExp(LEAD + TIME + String.raw`[\s,|]*(?:on[\s|]+)?[\s,|]*` + DATE, "gi");

// UK numeric dates, day first: "13:32 | 23/12/26" (Wigan) · "23/12/2026 13:32"
const NUM_DATE = String.raw`(\d{1,2})/(\d{1,2})/(\d{2}|\d{4})`;
const TIME_THEN_NUM_DATE = new RegExp(LEAD + TIME + String.raw`[\s,|]*(?:on[\s|]+)?[\s,|]*` + NUM_DATE, "gi");
const NUM_DATE_THEN_TIME = new RegExp(LEAD + NUM_DATE + String.raw`[\s,|]*(?:at[\s|]+)?` + TIME, "gi");

/** Offset of UK local time from UTC at a given instant, in minutes (0 or 60). */
function londonOffsetMinutes(utcMs: number): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London", hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(new Date(utcMs));
  const n = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return (Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute")) - utcMs) / 60000;
}

function toUtc(day: string, month: string, year: string, hour: string, minute: string, ampm?: string): number | null {
  const mo = MONTHS.indexOf(month.slice(0, 3).toLowerCase());
  if (mo < 0) return null;
  let h = Number(hour);
  if (ampm) {
    const pm = ampm.toLowerCase() === "pm";
    if (h === 12) h = pm ? 12 : 0;
    else if (pm) h += 12;
  }
  if (h > 23 || Number(minute) > 59) return null;
  const wall = Date.UTC(Number(year), mo, Number(day), h, Number(minute));
  return wall - londonOffsetMinutes(wall) * 60000;
}

/**
 * The most recent "last updated"-style stamp in a page's text, as a UTC
 * timestamp, or null when the page doesn't print one. Times are read as UK
 * local time. The newest stamp wins, so one stale site on a multi-site page
 * doesn't condemn the rest (blocks are checked separately where they carry
 * their own stamps).
 */
export function sourceUpdatedAt(text: string): number | null {
  const flat = text.replace(/\s+/g, " ");
  const stamps: number[] = [];
  for (const m of flat.matchAll(DATE_THEN_TIME)) {
    const t = toUtc(m[1], m[2], m[3], m[4], m[5], m[6]);
    if (t !== null) stamps.push(t);
  }
  for (const m of flat.matchAll(TIME_THEN_DATE)) {
    const t = toUtc(m[4], m[5], m[6], m[1], m[2], m[3]);
    if (t !== null) stamps.push(t);
  }
  const numeric = (d: string, mo: string, y: string) => {
    const month = Number(mo);
    if (month < 1 || month > 12) return null;
    return { day: d, month: MONTHS[month - 1], year: y.length === 2 ? `20${y}` : y };
  };
  for (const m of flat.matchAll(TIME_THEN_NUM_DATE)) {
    const d = numeric(m[4], m[5], m[6]);
    const t = d && toUtc(d.day, d.month, d.year, m[1], m[2], m[3]);
    if (t) stamps.push(t);
  }
  for (const m of flat.matchAll(NUM_DATE_THEN_TIME)) {
    const d = numeric(m[1], m[2], m[3]);
    const t = d && toUtc(d.day, d.month, d.year, m[4], m[5], m[6]);
    if (t) stamps.push(t);
  }
  return stamps.length ? Math.max(...stamps) : null;
}

/**
 * Minutes since the page says it was updated, when that is too long ago to
 * publish as live; null when the page is fresh or prints no stamp. A stamp in
 * the future (clock skew, or a misread) is ignored rather than trusted.
 */
export function staleByMinutes(text: string, now: number = Date.now()): number | null {
  const stamp = sourceUpdatedAt(text);
  if (stamp === null || stamp > now + 60 * 60000) return null;
  const age = Math.round((now - stamp) / 60000);
  return age > MAX_SOURCE_AGE_MINUTES ? age : null;
}
