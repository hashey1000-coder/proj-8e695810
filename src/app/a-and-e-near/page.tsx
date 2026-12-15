// Index of every "A&E near <town>" page, grouped by region.
import Link from "next/link";
import type { Metadata } from "next";
import { getTowns, departmentsNear, RADIUS_MI } from "@/lib/data/towns";

export const metadata: Metadata = {
  title: "A&E Near You, Town by Town — Every Town We Cover",
  description: `Find the A&E and urgent care departments around your town, with live waiting times. Every town we cover, grouped by region.`,
  alternates: { canonical: "/a-and-e-near/" },
};

export default function TownsIndexPage() {
  const towns = getTowns().map((t) => {
    const near = departmentsNear(t);
    return { t, count: near.length, live: near.filter((x) => x.h.wait_minutes !== null).length };
  });

  const byRegion = new Map<string, typeof towns>();
  for (const row of towns) {
    const list = byRegion.get(row.t.region) ?? [];
    list.push(row);
    byRegion.set(row.t.region, list);
  }
  const regions = [...byRegion.entries()].sort((a, b) => a[0].localeCompare(b[0]));

  return (
    <div>
      <section className="bg-slate-900">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 md:py-10">
          <nav className="text-xs font-semibold text-slate-500 mb-5 uppercase tracking-wide">
            <Link href="/" className="hover:text-teal-400">Home</Link>
            <span className="mx-1.5">/</span>
            Towns
          </nav>
          <h1 className="text-3xl md:text-4xl font-extrabold text-white tracking-tight">
            A&amp;E near you, town by town
          </h1>
          <p className="mt-2 text-slate-400 max-w-2xl">
            Pick your town to see every department within {RADIUS_MI} miles, nearest first,
            with the latest queue at each. {towns.length} towns across{" "}
            {regions.length} regions.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 space-y-10">
        {regions.map(([region, rows]) => (
          <section key={region}>
            <h2 className="text-xl font-extrabold text-stone-900 tracking-tight mb-3">
              {region}{" "}
              <span className="text-sm font-semibold text-stone-400">
                · {rows.length} {rows.length === 1 ? "town" : "towns"}
              </span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {rows.map(({ t, count, live }) => (
                <Link
                  key={t.slug}
                  href={`/a-and-e-near/${t.slug}`}
                  className="flex items-center justify-between rounded-lg border border-stone-200 border-l-4 border-l-teal-600 bg-white px-3.5 py-2.5 hover:border-teal-500 transition-colors"
                >
                  <span className="font-bold text-stone-900 text-sm truncate">{t.name}</span>
                  <span className="text-xs text-stone-500 shrink-0 ml-2">
                    {count} nearby{live > 0 ? ` · ${live} live` : ""}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
