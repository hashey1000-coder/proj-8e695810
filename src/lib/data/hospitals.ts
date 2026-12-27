import { getDb } from "../db";
import { METRICS, comparableWait, metricOf, peerKey, type WaitMetric } from "../wait-metric";
import { waitSeverity } from "../utils";

/**
 * SQL for a reading rescaled onto the longest-wait scale (see comparableWait),
 * so lists ranked in SQL treat a typical wait and a longest wait fairly.
 * Expects the reading aliased `r` and its trust `t`.
 */
const COMPARABLE_SQL = `(r.wait_minutes * 240.0 / CASE t.wait_metric ${Object.entries(METRICS)
  .map(([k, m]) => `WHEN '${k}' THEN ${m.busyAt}`)
  .join(" ")} ELSE 240 END)`;

export interface Hospital {
  id: string;
  name: string;
  slug: string;
  type: string;
  address: string | null;
  city: string | null;
  postcode: string | null;
  phone: string | null;
  website: string | null;
  lat: number | null;
  lng: number | null;
  region: string | null;
  country: string;
  opening_hours: string | null;
  image_url: string | null;
  aliases: string | null;
  about_text: string | null;
  departments: string | null;
  trust_id: string;
  trust_name?: string;
  trust_source_url?: string;
}

export interface HospitalWithWait extends Hospital {
  wait_minutes: number | null;
  /** The trust's band or range when it doesn't publish an exact time ("Over 6 hr"). */
  wait_label: string | null;
  /** What the figure measures (src/lib/wait-metric.ts); null until the trust's first scrape. */
  wait_metric: string | null;
  patients_waiting: number | null;
  total_patients: number | null;
  source_timestamp: string | null;
  freshness: string;
  avg_wait: number | null;
}

export interface WaitReading {
  id: string;
  hospital_id: string;
  wait_minutes: number | null;
  patients_waiting: number | null;
  total_patients: number | null;
  source_timestamp: string | null;
  scraped_at: string;
  freshness: string;
}

export function getAllHospitalsWithWaits(): HospitalWithWait[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT h.*, t.name as trust_name, t.source_url as trust_source_url,
              r.wait_minutes, r.patients_waiting, r.total_patients, r.source_timestamp, r.freshness, r.wait_label, t.wait_metric,
              a.avg_wait
       FROM hospitals h
       JOIN trusts t ON h.trust_id = t.id
       LEFT JOIN (
         SELECT wr.*
         FROM wait_readings wr
         INNER JOIN (
           SELECT hospital_id, MAX(scraped_at) as max_time
           FROM wait_readings
           WHERE scraped_at > datetime('now', '-2 hours')
           GROUP BY hospital_id
         ) latest ON wr.hospital_id = latest.hospital_id AND wr.scraped_at = latest.max_time
       ) r ON h.id = r.hospital_id
       LEFT JOIN (
         SELECT hospital_id, ROUND(AVG(wait_minutes)) as avg_wait
         FROM wait_readings
         WHERE wait_minutes IS NOT NULL AND wait_minutes > 0
         GROUP BY hospital_id
       ) a ON h.id = a.hospital_id
       ORDER BY h.name`
    )
    .all() as HospitalWithWait[];
}

export function getHospitalBySlug(slug: string): HospitalWithWait | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT h.*, t.name as trust_name, t.source_url as trust_source_url,
              r.wait_minutes, r.patients_waiting, r.total_patients, r.source_timestamp, r.freshness, r.wait_label, t.wait_metric,
              a.avg_wait
       FROM hospitals h
       JOIN trusts t ON h.trust_id = t.id
       LEFT JOIN (
         SELECT wr.*
         FROM wait_readings wr
         INNER JOIN (
           SELECT hospital_id, MAX(scraped_at) as max_time
           FROM wait_readings
           WHERE scraped_at > datetime('now', '-2 hours')
           GROUP BY hospital_id
         ) latest ON wr.hospital_id = latest.hospital_id AND wr.scraped_at = latest.max_time
       ) r ON h.id = r.hospital_id
       LEFT JOIN (
         SELECT hospital_id, ROUND(AVG(wait_minutes)) as avg_wait
         FROM wait_readings
         WHERE wait_minutes IS NOT NULL AND wait_minutes > 0
         GROUP BY hospital_id
       ) a ON h.id = a.hospital_id
       WHERE h.slug = ?`
    )
    .get(slug) as HospitalWithWait | undefined;
  return row ?? null;
}

export function getHospitalReadings(
  hospitalId: string,
  hours: number = 24
): WaitReading[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT * FROM wait_readings
       WHERE hospital_id = ?
         AND scraped_at >= datetime('now', ?)
       ORDER BY scraped_at DESC`
    )
    .all(hospitalId, `-${hours} hours`) as WaitReading[];
}

export function getHospitalsByRegion(region: string): HospitalWithWait[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT h.*, t.name as trust_name, t.source_url as trust_source_url,
              r.wait_minutes, r.patients_waiting, r.total_patients, r.source_timestamp, r.freshness, r.wait_label, t.wait_metric,
              a.avg_wait
       FROM hospitals h
       JOIN trusts t ON h.trust_id = t.id
       LEFT JOIN (
         SELECT wr.*
         FROM wait_readings wr
         INNER JOIN (
           SELECT hospital_id, MAX(scraped_at) as max_time
           FROM wait_readings
           WHERE scraped_at > datetime('now', '-2 hours')
           GROUP BY hospital_id
         ) latest ON wr.hospital_id = latest.hospital_id AND wr.scraped_at = latest.max_time
       ) r ON h.id = r.hospital_id
       LEFT JOIN (
         SELECT hospital_id, ROUND(AVG(wait_minutes)) as avg_wait
         FROM wait_readings
         WHERE wait_minutes IS NOT NULL AND wait_minutes > 0
         GROUP BY hospital_id
       ) a ON h.id = a.hospital_id
       WHERE h.region = ?
       ORDER BY ${COMPARABLE_SQL} ASC`
    )
    .all(region) as HospitalWithWait[];
}

export function getLongestWaits(limit: number = 3): HospitalWithWait[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT h.*, t.name as trust_name, t.source_url as trust_source_url,
              r.wait_minutes, r.patients_waiting, r.total_patients, r.source_timestamp, r.freshness, r.wait_label, t.wait_metric
       FROM hospitals h
       JOIN trusts t ON h.trust_id = t.id
       INNER JOIN (
         SELECT wr.*
         FROM wait_readings wr
         INNER JOIN (
           SELECT hospital_id, MAX(scraped_at) as max_time
           FROM wait_readings
           WHERE scraped_at > datetime('now', '-2 hours')
           GROUP BY hospital_id
         ) latest ON wr.hospital_id = latest.hospital_id AND wr.scraped_at = latest.max_time
       ) r ON h.id = r.hospital_id
       WHERE r.wait_minutes IS NOT NULL
       ORDER BY ${COMPARABLE_SQL} DESC
       LIMIT ?`
    )
    .all(limit) as HospitalWithWait[];
}

export function getShortestWaits(limit: number = 3): HospitalWithWait[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT h.*, t.name as trust_name, t.source_url as trust_source_url,
              r.wait_minutes, r.patients_waiting, r.total_patients, r.source_timestamp, r.freshness, r.wait_label, t.wait_metric
       FROM hospitals h
       JOIN trusts t ON h.trust_id = t.id
       INNER JOIN (
         SELECT wr.*
         FROM wait_readings wr
         INNER JOIN (
           SELECT hospital_id, MAX(scraped_at) as max_time
           FROM wait_readings
           WHERE scraped_at > datetime('now', '-2 hours')
           GROUP BY hospital_id
         ) latest ON wr.hospital_id = latest.hospital_id AND wr.scraped_at = latest.max_time
       ) r ON h.id = r.hospital_id
       WHERE r.wait_minutes IS NOT NULL AND r.wait_minutes > 0
       ORDER BY ${COMPARABLE_SQL} ASC
       LIMIT ?`
    )
    .all(limit) as HospitalWithWait[];
}

interface StatHospital { minutes: number; label: string | null; metric: WaitMetric; name: string; slug: string }

export interface NationalStats {
  totalTracked: number;
  reporting: number;
  /**
   * Departments in each band, each judged against the thresholds for what
   * its trust measures (waitSeverity). Replaces a single UK "average wait",
   * which blended longest waits with typical waits and meant neither.
   */
  quiet: number;
  steady: number;
  busy: number;
  /** Lowest / highest on the fair (comparable) basis, shown with their own measure. */
  shortestWait: StatHospital | null;
  longestWait: StatHospital | null;
  /** Average and count per peer group (measure + kind of department, see peerKey), for like-for-like comparisons. */
  byPeerGroup: Record<string, { avg: number; count: number }>;
  totalPatientsWaiting: number;
  hospitalsReportingPatients: number;
}

export function getNationalStats(): NationalStats {
  const db = getDb();
  const rows = db.prepare(
    `SELECT h.name, h.slug, h.type, r.wait_minutes, r.wait_label, r.patients_waiting, t.wait_metric
     FROM hospitals h
     JOIN trusts t ON h.trust_id = t.id
     INNER JOIN (
       SELECT wr.*
       FROM wait_readings wr
       INNER JOIN (
         SELECT hospital_id, MAX(scraped_at) as max_time
         FROM wait_readings
         WHERE scraped_at > datetime('now', '-2 hours')
         GROUP BY hospital_id
       ) latest ON wr.hospital_id = latest.hospital_id AND wr.scraped_at = latest.max_time
     ) r ON h.id = r.hospital_id
     WHERE r.wait_minutes IS NOT NULL AND r.wait_minutes > 0`
  ).all() as { name: string; slug: string; type: string; wait_minutes: number; wait_label: string | null; patients_waiting: number | null; wait_metric: string | null }[];

  const totalTracked = db.prepare("SELECT COUNT(*) as c FROM hospitals").get() as { c: number };
  const hospitals: StatHospital[] = rows
    .map((r) => ({ minutes: r.wait_minutes, label: r.wait_label, metric: metricOf(r.wait_metric), name: r.name, slug: r.slug }))
    .sort((a, b) => comparableWait(a.minutes, a.metric) - comparableWait(b.minutes, b.metric));
  const sev = hospitals.map((h) => waitSeverity(h.minutes, h.metric));

  const groups = new Map<string, number[]>();
  for (const r of rows) {
    const k = peerKey(r.wait_metric, r.type);
    groups.set(k, [...(groups.get(k) ?? []), r.wait_minutes]);
  }
  const byPeerGroup: NationalStats["byPeerGroup"] = {};
  for (const [k, ws] of groups) {
    byPeerGroup[k] = { avg: Math.round(ws.reduce((a, b) => a + b, 0) / ws.length), count: ws.length };
  }

  return {
    totalTracked: totalTracked.c,
    reporting: hospitals.length,
    quiet: sev.filter((x) => x === "short").length,
    steady: sev.filter((x) => x === "moderate").length,
    busy: sev.filter((x) => x === "long").length,
    shortestWait: hospitals[0] ?? null,
    longestWait: hospitals[hospitals.length - 1] ?? null,
    byPeerGroup,
    totalPatientsWaiting: rows.reduce((sum, h) => sum + (h.patients_waiting || 0), 0),
    hospitalsReportingPatients: rows.filter((h) => h.patients_waiting !== null && h.patients_waiting > 0).length,
  };
}

export function getRegions(): { region: string; country: string; count: number }[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT region, country, COUNT(*) as count
       FROM hospitals
       WHERE region IS NOT NULL
       GROUP BY region
       ORDER BY region`
    )
    .all() as { region: string; country: string; count: number }[];
}
