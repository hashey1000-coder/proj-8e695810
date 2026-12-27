import { getDb } from "../db";
import { generateId } from "../utils";
import { ensureHospital, ensureTrust, fetchWithRetry } from "./generic";
import { MAX_SOURCE_AGE_MINUTES } from "./freshness";
import type { HospitalDetails, SourceConfig } from "./sources";
import { validateReading } from "./validate";

/**
 * East and North Hertfordshire NHS Trust (Lister, Stevenage; New QEII, Welwyn
 * Garden City). Their public page (enherts-tr.nhs.uk/ae-waiting-times/)
 * fills its figures from one small JSON document per unit:
 *   {"last_updated":"2026-12-27T15:51:30Z","wait_time":{"majors":189}}
 * EDs give `majors`; UTCs give `minors` (their "Minor Injuries Wait Time")
 * and `primary_care` ("Minor Illness Wait Time"). Added Dec 2026.
 */
const API = "https://lynx.enherts-tr.nhs.uk/api/location/";

const CONFIG: SourceConfig = {
  name: "East and North Hertfordshire NHS Trust",
  // Attribution links to the trust's public page, not the API.
  sourceUrl: "https://www.enherts-tr.nhs.uk/ae-waiting-times/",
  sourceType: "json",
  metric: "published", // "Current wait time" (kind not stated)
  country: "England",
  region: "East of England",
  hospitals: [],
};

const LISTER: Omit<HospitalDetails, "openingHours"> = {
  address: "Lister Hospital, Coreys Mill Lane",
  city: "Stevenage",
  postcode: "SG1 4AB",
  lat: 51.924246,
  lng: -0.211889,
};

interface Unit {
  id: string;
  field: "majors" | "minors";
  slug: string;
  name: string;
  type: "AE" | "UTC";
  details: HospitalDetails;
  /** UK local hours the unit takes patients, [open, close); omitted = 24h. */
  hours?: [number, number];
}

const UNITS: Unit[] = [
  {
    id: "lister_ed", field: "majors", type: "AE",
    slug: "lister-hospital", name: "Lister Hospital",
    details: { ...LISTER, openingHours: "Open: 24 hours, 7 days a week" },
  },
  {
    id: "lister_paeds_ed", field: "majors", type: "AE",
    slug: "lister-hospital-childrens-ae", name: "Lister Hospital Children's A&E",
    details: { ...LISTER, openingHours: "Open: 24 hours, 7 days a week" },
  },
  {
    // "Open every day from 8am to 10pm – with last admissions from 8pm."
    id: "lister_utc", field: "minors", type: "UTC", hours: [8, 22],
    slug: "lister-urgent-treatment-centre", name: "Lister Urgent Treatment Centre",
    details: { ...LISTER, openingHours: "Open: every day, 8am to 10pm (last admissions 8pm)" },
  },
  {
    // "Open every day from 8am to midnight with last admissions from 10pm."
    id: "qeii_utc", field: "minors", type: "UTC", hours: [8, 24],
    slug: "new-qeii-urgent-treatment-centre", name: "New QEII Urgent Treatment Centre",
    details: {
      address: "New QEII Hospital, Howlands",
      city: "Welwyn Garden City",
      postcode: "AL7 4HQ",
      lat: 51.783371,
      lng: -0.188611,
      openingHours: "Open: every day, 8am to midnight (last admissions 10pm)",
    },
  },
];

function londonHour(now: Date): number {
  return Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", hourCycle: "h23" }).format(now)
  );
}

export async function scrapeEastNorthHerts(): Promise<{
  success: boolean;
  hospitalsUpdated: number;
  errors: string[];
}> {
  const errors: string[] = [];
  let hospitalsUpdated = 0;
  const db = getDb();
  const trustId = ensureTrust(db, CONFIG);
  db.prepare("UPDATE trusts SET wait_metric = ?, source_url = ? WHERE id = ?").run(CONFIG.metric, CONFIG.sourceUrl, trustId);

  const now = new Date();
  for (const unit of UNITS) {
    try {
      // A UTC's feed keeps a figure overnight; don't publish it while closed.
      if (unit.hours) {
        const h = londonHour(now);
        if (h < unit.hours[0] || h >= unit.hours[1]) continue;
      }
      const res = await fetchWithRetry(API + unit.id, {
        headers: {
          "User-Agent": "AEWaitTimes/1.0 (+https://aewaittimes.co.uk; independent NHS wait time aggregator)",
          Accept: "application/json",
        },
      });
      if (!res.ok) {
        errors.push(`${unit.name}: HTTP ${res.status}`);
        continue;
      }
      const data = (await res.json()) as { last_updated?: string; wait_time?: Record<string, unknown> };
      const updated = data.last_updated ? Date.parse(data.last_updated) : NaN;
      if (!Number.isFinite(updated)) {
        errors.push(`${unit.name}: no last_updated time`);
        continue;
      }
      const age = (now.getTime() - updated) / 60000;
      if (age > MAX_SOURCE_AGE_MINUTES) {
        errors.push(`${unit.name}: figures last updated ${Math.round(age / 60)} hours ago — not published as live`);
        continue;
      }
      const raw = data.wait_time?.[unit.field];
      const waitMinutes = typeof raw === "number" ? Math.round(raw) : null;
      const check = validateReading({ waitMinutes });
      if (waitMinutes === null || !check.ok) {
        errors.push(`${unit.name}: ${check.ok ? "no figure" : `rejected ${check.reason}`}`);
        continue;
      }
      const hospitalId = ensureHospital(
        db,
        { hospitalSlug: unit.slug, hospitalName: unit.name, waitMinutes, type: unit.type },
        CONFIG,
        trustId,
        unit.details
      );
      db.prepare(
        `INSERT INTO wait_readings (id, hospital_id, wait_minutes, source_timestamp, freshness)
         VALUES (?, ?, ?, datetime('now'), 'live')`
      ).run(generateId(), hospitalId, waitMinutes);
      hospitalsUpdated++;
    } catch (err) {
      errors.push(`${unit.name}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return { success: errors.length === 0 || hospitalsUpdated > 0, hospitalsUpdated, errors };
}
