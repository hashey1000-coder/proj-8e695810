// "A&E near <town>" — every department we track within RADIUS_MI of a town,
// nearest first, with live waits (or the official estimate where a trust
// publishes no live feed). Towns are defined in src/lib/data/towns.ts.
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { formatWaitDisplay, formatWaitTime, waitSeverity, severityLabel, severityPill } from "@/lib/utils";
import { METRICS, comparableWait, metricOf, withArticle } from "@/lib/wait-metric";

/** "longest wait to be seen of about 2 hr 10 min" / "… of over 6 hr" — always with its measure. */
function figure(h: { wait_minutes: number | null; wait_label: string | null; wait_metric: string | null }): string {
  if (!h.wait_label && h.wait_minutes === 0) return "no queue at all";
  const what = h.wait_label ? h.wait_label.toLowerCase() : `about ${formatWaitTime(h.wait_minutes!)}`;
  return `${withArticle(METRICS[metricOf(h.wait_metric)].phrase)} of ${what}`;
}
import { TrustBlock } from "@/components/TrustBlock";
import { AdSlot } from "@/components/Ads";
import { getTypicalWait } from "@/lib/data/typical";
import { getTowns, getTown, departmentsNear, nearbyTowns, RADIUS_MI } from "@/lib/data/towns";

export function generateStaticParams() {
  return getTowns().map((t) => ({ town: t.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ town: string }>;
}): Promise<Metadata> {
  const { town } = await params;
  const t = getTown(town);
  if (!t) return { title: "Not found" };
  return {
    title: `A&E Near ${t.name} — Live Waits at Every Department Within ${RADIUS_MI} Miles`,
    description: `Which A&E or urgent treatment centre near ${t.name} has the shortest queue right now? Departments within ${RADIUS_MI} miles, ranked by distance with live waiting times.`,
    alternates: { canonical: `/a-and-e-near/${town}/` },
  };
}

function typeLabel(t: string): string {
  return t === "UTC" ? "Urgent treatment centre" : t === "MIU" ? "Minor injuries unit" : "A&E";
}

function regionSlug(r: string): string {
  return r.toLowerCase().replace(/\s+&\s+/g, "-and-").replace(/\s+/g, "-");
}

export default async function AreaPage({ params }: { params: Promise<{ town: string }> }) {
  const { town } = await params;
  const t = getTown(town);
  if (!t) notFound();

  const near = departmentsNear(t);
  const live = near.filter((x) => x.h.wait_minutes !== null);
  // Calmest on the fair basis: trusts publish different measures.
  // Children's departments are listed but never offered as the calmest
  // option: most visitors can't use them.
  const quickest = [...live].filter((x) => !/children|paediatric/i.test(x.h.name)).sort(
    (a, b) => comparableWait(a.h.wait_minutes!, a.h.wait_metric) - comparableWait(b.h.wait_minutes!, b.h.wait_metric)
  )[0];
  const nearestAE = near.find((x) => x.h.type === "AE");
  const nearestMinor = near.find((x) => x.h.type !== "AE");
  const aeCount = near.filter((x) => x.h.type === "AE").length;
  const minorCount = near.length - aeCount;

  const summary: string[] = [];
  summary.push(
    `We track ${near.length} ${near.length === 1 ? "department" : "departments"} within ${RADIUS_MI} miles of ${t.name}: ${aeCount} full A&E ${
      aeCount === 1 ? "department" : "departments"
    } and ${minorCount} ${
      minorCount === 1 ? "urgent treatment centre or minor injuries unit" : "urgent treatment centres or minor injuries units"
    }. ${live.length} of them ${live.length === 1 ? "is" : "are"} publishing a live wait right now.`
  );
  if (quickest) {
    let s = `Allowing for what each trust measures, the calmest at the moment is ${quickest.h.name}, ${quickest.mi.toFixed(
      1
    )} miles away, reporting ${figure(quickest.h)}`;
    if (nearestAE && nearestAE.h.id !== quickest.h.id && nearestAE.h.wait_minutes !== null) {
      s += `; ${nearestAE.h.name}, the closest A&E we track, reports ${figure(nearestAE.h)}`;
    }
    summary.push(s + ".");
  }
  if (nearestMinor) {
    summary.push(
      `For a sprain, cut or suspected simple fracture, ${nearestMinor.h.name} (${nearestMinor.mi.toFixed(
        1
      )} miles) is ${
        nearestMinor.h.type === "UTC" ? "an urgent treatment centre" : "a minor injuries unit"
      } and is usually quicker than a full A&E.`
    );
  }

  return (
    <div>
      <section className="bg-slate-900">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 md:py-10">
          <nav className="text-xs font-semibold text-slate-500 mb-5 uppercase tracking-wide">
            <Link href="/" className="hover:text-teal-400">Home</Link>
            <span className="mx-1.5">/</span>
            <Link href="/a-and-e-near" className="hover:text-teal-400">Towns</Link>
            <span className="mx-1.5">/</span>
            {t.name}
          </nav>
          <h1 className="text-3xl md:text-4xl font-extrabold text-white tracking-tight">
            A&amp;E near {t.name}
          </h1>
          <p className="mt-2 text-slate-400 max-w-2xl">
            Every department we track within {RADIUS_MI} miles of {t.name}, nearest first, with
            the latest queue figure from each trust.
          </p>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-3xl">
            {nearestAE && (
              <Link
                href={`/hospitals/${nearestAE.h.slug}`}
                className="rounded-xl bg-slate-800/80 border border-slate-700 px-4 py-3 hover:border-teal-500 transition-colors"
              >
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                  Nearest A&amp;E we track
                </p>
                <p className="text-sm font-bold text-white mt-0.5">{nearestAE.h.name}</p>
                <p className="text-xs text-slate-400">
                  {nearestAE.mi.toFixed(1)} mi ·{" "}
                  {nearestAE.h.wait_minutes !== null
                    ? `${formatWaitDisplay(nearestAE.h.wait_minutes, nearestAE.h.wait_label)} ${METRICS[metricOf(nearestAE.h.wait_metric)].phrase}`
                    : "no live feed"}
                </p>
              </Link>
            )}
            {quickest && (
              <Link
                href={`/hospitals/${quickest.h.slug}`}
                className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-3 hover:bg-emerald-500/20 transition-colors"
              >
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-400">
                  Calmest within {RADIUS_MI} mi
                </p>
                <p className="text-sm font-bold text-white mt-0.5">{quickest.h.name}</p>
                <p className="text-xs text-slate-400">
                  {quickest.mi.toFixed(1)} mi · {formatWaitDisplay(quickest.h.wait_minutes!, quickest.h.wait_label)}{" "}
                  {METRICS[metricOf(quickest.h.wait_metric)].phrase}
                </p>
              </Link>
            )}
          </div>
        </div>
      </section>

      <section className="border-b border-stone-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-7">
          <div className="max-w-3xl space-y-2.5 text-stone-600 leading-relaxed">
            {summary.map((s, i) => (
              <p key={i}>{s}</p>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10">
        <AdSlot unit="Leaderboard" />
        <h2 className="text-2xl font-extrabold text-stone-900 tracking-tight mb-4">
          Departments near {t.name}, nearest first
        </h2>
        <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
          {near.map((x, i) => {
            const sev = waitSeverity(x.h.wait_minutes, x.h.wait_metric);
            return (
              <Link
                key={x.h.id}
                href={`/hospitals/${x.h.slug}`}
                className="flex items-center gap-3 px-4 py-3.5 border-b border-stone-100 last:border-b-0 hover:bg-stone-50"
              >
                <span className="w-6 text-sm font-extrabold text-stone-400 tabular-nums">{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-stone-900 truncate">{x.h.name}</p>
                  <p className="text-xs text-stone-500">
                    {typeLabel(x.h.type)} · {x.h.city} · {x.mi.toFixed(1)} mi
                  </p>
                </div>
                {x.h.wait_minutes !== null ? (
                  <div className="text-right shrink-0">
                    <p className="font-extrabold text-stone-900 tabular-nums whitespace-nowrap">
                      {formatWaitDisplay(x.h.wait_minutes, x.h.wait_label)}
                    </p>
                    <p className="text-[10px] text-stone-400 whitespace-nowrap">
                      {METRICS[metricOf(x.h.wait_metric)].short}
                    </p>
                    <span
                      className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wide ${severityPill(sev)}`}
                    >
                      {severityLabel(sev)}
                    </span>
                  </div>
                ) : (
                  (() => {
                    // Same priority as the hospital page header: the
                    // department's own usual wait, else the trust estimate.
                    const typical =
                      x.h.avg_wait === null ? getTypicalWait(x.h.slug, x.h.trust_name) : null;
                    return (
                      <p className="text-xs text-stone-400 text-right shrink-0">
                        no live feed
                        {x.h.avg_wait !== null ? (
                          <>
                            <br />
                            usual ~{formatWaitTime(x.h.avg_wait)}
                          </>
                        ) : typical ? (
                          <>
                            <br />
                            est. ~{formatWaitTime(typical.avgWaitMinutes)}
                          </>
                        ) : null}
                      </p>
                    );
                  })()
                )}
              </Link>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-stone-400 max-w-2xl">
          This list covers the departments AEWaitTimes tracks. Your closest A&amp;E may not be
          one of them — if you&apos;re unsure where to go, call NHS 111.
        </p>

        <AdSlot unit="In_Content" />

        <div className="mt-10 flex flex-wrap gap-2 text-sm">
          <span className="text-stone-500 mr-1 py-1">Nearby towns:</span>
          {nearbyTowns(t).map((o) => (
            <Link
              key={o.slug}
              href={`/a-and-e-near/${o.slug}`}
              className="rounded-full border border-stone-200 bg-white px-3 py-1 font-semibold text-teal-700 hover:border-teal-500"
            >
              {o.name}
            </Link>
          ))}
          <Link
            href="/a-and-e-near"
            className="rounded-full border border-stone-200 bg-white px-3 py-1 font-semibold text-stone-600 hover:border-teal-500"
          >
            All towns
          </Link>
          {t.region && (
            <Link
              href={`/regions/${regionSlug(t.region)}`}
              className="rounded-full border border-stone-200 bg-white px-3 py-1 font-semibold text-stone-600 hover:border-teal-500"
            >
              All of the {t.region}
            </Link>
          )}
        </div>
      </div>

      <TrustBlock />
    </div>
  );
}
