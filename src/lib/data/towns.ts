// Town pages ("A&E near <town>"). Towns come from the cities of the
// departments we track, centred on the average of their hospitals unless a
// real town-centre coordinate is given below. A town only gets a page when it
// has at least MIN_DEPARTMENTS within RADIUS_MI, so no page is thin.
import { getAllHospitalsWithWaits, type HospitalWithWait } from "./hospitals";
import { haversineDistance, slugify } from "../utils";

export const KM_PER_MILE = 1.609344;
export const RADIUS_MI = 25;
export const MIN_DEPARTMENTS = 3;

export interface Town {
  name: string;
  slug: string;
  lat: number;
  lng: number;
  region: string;
  country: string;
}

export interface NearbyDepartment {
  h: HospitalWithWait;
  mi: number;
}

// Real town-centre coordinates where the average of the town's hospitals
// would sit noticeably off-centre.
const CENTRE_OVERRIDE: Record<string, { lat: number; lng: number }> = {
  Manchester: { lat: 53.4808, lng: -2.2426 },
};

// Shortcuts shown on the homepage, in display order. Every slug must pass the
// MIN_DEPARTMENTS bar; getPopularTowns() silently drops any that don't.
const POPULAR_TOWN_SLUGS = [
  "london",
  "birmingham",
  "manchester",
  "glasgow",
  "liverpool",
  "belfast",
  "edinburgh",
  "leicester",
  "coventry",
  "nottingham",
  "bristol",
  "cardiff",
  "plymouth",
];

export function departmentsNear(t: { lat: number; lng: number }): NearbyDepartment[] {
  return getAllHospitalsWithWaits()
    .filter((h) => h.lat !== null && h.lng !== null)
    .map((h) => ({ h, mi: haversineDistance(t.lat, t.lng, h.lat!, h.lng!) / KM_PER_MILE }))
    .filter((x) => x.mi <= RADIUS_MI)
    .sort((a, b) => a.mi - b.mi);
}

let townsCache: Town[] | null = null;

/** Every town that qualifies for a page, alphabetically. */
export function getTowns(): Town[] {
  if (townsCache) return townsCache;
  const byCity = new Map<string, HospitalWithWait[]>();
  for (const h of getAllHospitalsWithWaits()) {
    if (!h.city || h.lat === null || h.lng === null) continue;
    const list = byCity.get(h.city) ?? [];
    list.push(h);
    byCity.set(h.city, list);
  }
  townsCache = [...byCity.entries()]
    .map(([name, hs]) => {
      const c = CENTRE_OVERRIDE[name] ?? {
        lat: hs.reduce((s, h) => s + h.lat!, 0) / hs.length,
        lng: hs.reduce((s, h) => s + h.lng!, 0) / hs.length,
      };
      return {
        name,
        slug: slugify(name),
        lat: c.lat,
        lng: c.lng,
        region: hs[0].region ?? "Other",
        country: hs[0].country ?? "",
      };
    })
    .filter((t) => departmentsNear(t).length >= MIN_DEPARTMENTS)
    .sort((a, b) => a.name.localeCompare(b.name));
  return townsCache;
}

export function getTown(slug: string): Town | undefined {
  return getTowns().find((t) => t.slug === slug);
}

export function getPopularTowns(): Town[] {
  return POPULAR_TOWN_SLUGS.map((s) => getTown(s)).filter((t): t is Town => !!t);
}

export function nearbyTowns(t: Town, n = 6): Town[] {
  return getTowns()
    .filter((o) => o.slug !== t.slug)
    .map((o) => ({ o, d: haversineDistance(t.lat, t.lng, o.lat, o.lng) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, n)
    .map((x) => x.o);
}
