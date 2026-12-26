import { runAllScrapers } from "../src/lib/scrapers";
import { refreshOfficialStats } from "../src/lib/scrapers/official-stats";
import { getDb } from "../src/lib/db";
import fs from "fs";
import path from "path";

async function main() {
  console.log(`[${new Date().toISOString()}] Starting scrape…`);

  const db = getDb();
  const hospitalCount = (db.prepare("SELECT COUNT(*) as c FROM hospitals").get() as { c: number }).c;
  if (hospitalCount === 0) {
    const seedPath = path.join(process.cwd(), "data", "seed.sql");
    if (fs.existsSync(seedPath)) {
      console.log("  Seeding database with hospital data…");
      const seed = fs.readFileSync(seedPath, "utf-8");
      db.exec(seed);
      const seeded = (db.prepare("SELECT COUNT(*) as c FROM hospitals").get() as { c: number }).c;
      console.log(`  Seeded ${seeded} hospitals`);
    }
  }

  // Remove hospitals that are no longer valid A&E/UTC/MIU departments. The live DB
  // persists across runs (via cache), so retiring an entry from the seed is not enough —
  // we must delete any already-seeded row and its readings here.
  const RETIRED_SLUGS = [
    "sandwell-general-hospital", // A&E closed 2024; replaced by Midland Metropolitan University Hospital
    "princess-alexandra-hospital-sdec", // SDEC has no published live wait; produced bogus readings
  ];
  for (const slug of RETIRED_SLUGS) {
    const row = db.prepare("SELECT id FROM hospitals WHERE slug = ?").get(slug) as { id: string } | undefined;
    if (row) {
      db.prepare("DELETE FROM wait_readings WHERE hospital_id = ?").run(row.id);
      db.prepare("DELETE FROM hospitals WHERE id = ?").run(row.id);
      console.log(`  Retired obsolete hospital: ${slug}`);
    }
  }

  // One-off data corrections for rows already persisted in the live DB.
  const CORRECTIONS: { slug: string; column: "city" | "region" | "lat" | "lng"; value: string | number }[] = [
    { slug: "herne-bay-utc", column: "city", value: "Herne Bay" }, // city was missing
    { slug: "tunbridge-wells-hospital", column: "region", value: "Kent" }, // was "South East", inconsistent with other Kent units
    // Queen Victoria Memorial Hospital, King Edward Avenue, Herne Bay CT6 6EB —
    // without coordinates the unit is invisible to near-me and nearby lists.
    { slug: "herne-bay-utc", column: "lat", value: 51.3688 },
    { slug: "herne-bay-utc", column: "lng", value: 1.1315 },
  ];
  for (const c of CORRECTIONS) {
    const res = db
      .prepare(`UPDATE hospitals SET ${c.column} = ?, updated_at = datetime('now') WHERE slug = ? AND (${c.column} IS NULL OR ${c.column} != ?)`)
      .run(c.value, c.slug, c.value);
    if (res.changes > 0) console.log(`  Corrected ${c.slug}.${c.column} → ${c.value}`);
  }

  // Trust "source" links rot as NHS trusts restructure their websites
  // (link-health audit, Sept 2026). These are display-only links on
  // hospital pages — the scraper feeds are configured separately.
  const TRUST_SOURCE_CORRECTIONS: { trust: string; url: string }[] = [
    // deep waiting-times pages removed by the trusts; homepages verified live
    { trust: "Barts Health NHS Trust", url: "https://www.bartshealth.nhs.uk/" },
    { trust: "East Kent Hospitals University NHS Foundation Trust", url: "https://www.ekhuft.nhs.uk/" },
    { trust: "University Hospitals of North Midlands NHS Trust", url: "https://www.uhnm.nhs.uk/" }, // waittimes microsite returns 503
    // UHB's live waits page (Dec 2026); its feed is api.uhbdev.co.uk, see sources.ts
    { trust: "University Hospitals Birmingham NHS Foundation Trust", url: "https://www.uhb.nhs.uk/services/emergency-department/live-emergency-department-a-and-e-waiting-times/" },
    // live waits page removed Dec 2026 (404); feed disabled in sources.ts
    { trust: "The Princess Alexandra Hospital NHS Trust", url: "https://www.pah.nhs.uk/" },
    // organisations that moved or merged
    { trust: "University Hospitals of Leicester NHS Trust", url: "https://www.uhleicester.nhs.uk/" },
    { trust: "Warrington and Halton Teaching Hospitals NHS Foundation Trust", url: "https://northcheshireandmersey.nhs.uk/urgent-and-emergency-care-wait-times/" },
    { trust: "University Hospitals Coventry and Warwickshire NHS Trust", url: "https://www.uhcw.nhs.uk/live-waiting-times/" },
  ];
  for (const c of TRUST_SOURCE_CORRECTIONS) {
    const res = db
      .prepare("UPDATE trusts SET source_url = ?, updated_at = datetime('now') WHERE name = ? AND source_url != ?")
      .run(c.url, c.trust, c.url);
    if (res.changes > 0) console.log(`  Updated source link for ${c.trust}`);
  }

  // NHS Wales' live feed (aeinfo.nhs.wales) was decommissioned; Welsh figures
  // now come from StatsWales' monthly statistics. Rename the trust so Welsh
  // pages stop saying "data via … aeinfo.nhs.wales", and point its source link
  // at the dataset the figures come from. The slug stays, since seeds link by it.
  const walesRename = db
    .prepare("UPDATE trusts SET name = ?, source_url = ?, updated_at = datetime('now') WHERE name = ?")
    .run(
      "NHS Wales",
      "https://stats.gov.wales/en-GB/3ce1cc28-0625-4674-89d6-9cf3a56f2d9c",
      "NHS Wales (via aeinfo.nhs.wales)"
    );
  if (walesRename.changes > 0) console.log("  Renamed the Welsh trust and pointed it at StatsWales");

  // Official statistics (England monthly, Scotland weekly) feed the
  // "estimated wait" fallbacks. Re-saved every run, so a newly configured
  // trust or site mapping takes effect without waiting for the next release.
  await refreshOfficialStats(db);

  // Contact details and alternative names, backfilled from OpenStreetMap
  // hospital records (data/hospital-details.json). Only fills empty fields,
  // so hand-curated values always win.
  const detailsPath = path.join(process.cwd(), "data", "hospital-details.json");
  if (fs.existsSync(detailsPath)) {
    const details = JSON.parse(fs.readFileSync(detailsPath, "utf-8")) as Record<
      string,
      { address?: string; postcode?: string; phone?: string; aliases?: string }
    >;
    let filled = 0;
    for (const [slug, d] of Object.entries(details)) {
      for (const col of ["address", "postcode", "phone", "aliases"] as const) {
        const v = d[col];
        if (!v) continue;
        filled += db
          .prepare(`UPDATE hospitals SET ${col} = ?, updated_at = datetime('now') WHERE slug = ? AND (${col} IS NULL OR ${col} = '')`)
          .run(v, slug).changes;
      }
    }
    if (filled > 0) console.log(`  Backfilled ${filled} contact/alias fields`);
  }

  const results = await runAllScrapers();

  let totalUpdated = 0;
  let totalErrors = 0;

  for (const r of results) {
    const status = r.success ? "✓" : "✗";
    console.log(`  ${status} ${r.source}: ${r.hospitalsUpdated} updated`);
    if (r.errors.length > 0) {
      for (const e of r.errors) console.error(`    Error: ${e}`);
    }
    totalUpdated += r.hospitalsUpdated;
    totalErrors += r.errors.length;
  }

  // Prune readings older than 7 days to keep DB size manageable
  const pruned = db
    .prepare("DELETE FROM wait_readings WHERE scraped_at < datetime('now', '-7 days')")
    .run();
  console.log(`  Pruned ${pruned.changes} old readings`);

  console.log(
    `[${new Date().toISOString()}] Done — ${totalUpdated} hospitals updated, ${totalErrors} errors`
  );

  // Checkpoint the WAL into the main DB file and close cleanly. Without this,
  // this run's inserts live only in aewaittime.db-wal — and CI caches just
  // aewaittime.db, silently losing every reading and breaking 24h history.
  db.pragma("wal_checkpoint(TRUNCATE)");
  db.close();

  const allFailed = results.every((r) => !r.success);
  process.exit(allFailed ? 1 : 0);
}

main();
