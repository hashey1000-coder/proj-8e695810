import Link from "next/link";
import { TrustBlock } from "@/components/TrustBlock";
import { AdSlot } from "@/components/Ads";
import Image from "next/image";
import { notFound } from "next/navigation";
import {
  getHospitalBySlug,
  getHospitalReadings,
  getAllHospitalsWithWaits,
  getNationalStats,
} from "@/lib/data/hospitals";
import {
  formatWaitTime,
  waitSeverity,
  severityLabel,
  severityPill,
  severityDotColor,
  haversineDistance,
} from "@/lib/utils";
import { formatWaitDisplay } from "@/lib/utils";
import { METRICS, comparableWait, metricOf, peerKey, withArticle } from "@/lib/wait-metric";
import { getHospitalImage } from "@/lib/hospital-images";
import { getTypicalWait } from "@/lib/data/typical";
import { getWeeklyPattern, getDailyTrend, DAY_LABELS } from "@/lib/data/history";
import type { WeeklyPattern, TrendPoint } from "@/lib/data/history";
import { HospitalHistory } from "@/components/HospitalHistory";
import { WeeklyHeatmap } from "@/components/WeeklyHeatmap";
import { TrendChart } from "@/components/TrendChart";
import { TimeAgo } from "@/components/TimeAgo";
import type { Metadata } from "next";

export function generateStaticParams() {
  const hospitals = getAllHospitalsWithWaits();
  return hospitals.map((h) => ({ slug: h.slug }));
}

function deptLabel(type: string): string {
  return type === "UTC" ? "urgent treatment centre" : type === "MIU" ? "minor injuries unit" : "A&E";
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const hospital = getHospitalBySlug(slug);
  if (!hospital) return { title: "Hospital Not Found" };
  const imageUrl = getHospitalImage(slug) || hospital.image_url;
  // Only promise "live" data in metadata when this hospital actually has
  // a reporting feed — Welsh trusts and others without one get honest copy.
  const hasLive = hospital.wait_minutes !== null;
  return {
    title: hasLive
      ? `${hospital.name} A&E Wait Time Today — Live Queue Check`
      : `${hospital.name} A&E Waiting Times & Department Info`,
    description: hasLive
      ? `How long is the wait at ${hospital.name} right now? Live queue data for this ${hospital.city ?? "UK"} ${deptLabel(hospital.type)}, plus 24-hour trends and quicker alternatives nearby.`
      : `Waiting-time information for ${hospital.name} in ${hospital.city ?? "the UK"}: typical waits, opening hours, contact details and nearby ${deptLabel(hospital.type)} alternatives with live queues.`,
    alternates: { canonical: `/hospitals/${slug}/` },
    openGraph: imageUrl ? { images: [{ url: imageUrl }] } : undefined,
  };
}

export default async function HospitalDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const hospital = getHospitalBySlug(slug);
  if (!hospital) notFound();

  const readings = getHospitalReadings(hospital.id, 24);
  const severity = waitSeverity(hospital.wait_minutes, hospital.wait_metric);
  const metric = METRICS[metricOf(hospital.wait_metric)];
  const weeklyPattern = getWeeklyPattern(hospital.id);
  const waitTrend = getDailyTrend(hospital.id, 30);

  const allHospitals = getAllHospitalsWithWaits();
  // Like-for-like comparison: the average of departments publishing the same
  // measure, only when enough do for it to mean something.
  const sameMeasure = getNationalStats().byPeerGroup[peerKey(hospital.wait_metric, hospital.type)];
  const peerAvg = sameMeasure && sameMeasure.count >= 3 ? sameMeasure : null;
  const typicalWait = getTypicalWait(slug, hospital.trust_name);
  const summary = buildHospitalSummary(
    hospital,
    weeklyPattern,
    waitTrend,
    peerAvg,
    typicalWait
  );
  // Nearest departments by distance, capped at 100 km so a hospital in a
  // sparse area never recommends "alternatives" hundreds of kilometres away.
  // Hospitals without live data still appear — a real A&E 40 km away is a
  // better suggestion than one across the country that happens to have a feed.
  const nearby =
    hospital.lat && hospital.lng
      ? allHospitals
          .filter((h) => h.id !== hospital.id && h.lat !== null && h.lng !== null)
          .map((h) => ({
            ...h,
            distance: haversineDistance(hospital.lat!, hospital.lng!, h.lat!, h.lng!),
          }))
          .filter((h) => h.distance <= 100)
          .sort((a, b) => a.distance - b.distance)
          .slice(0, 5)
      : [];

  const prevReading = readings.length > 1 ? readings[1] : null;
  const change =
    hospital.wait_minutes !== null &&
    prevReading?.wait_minutes !== null &&
    prevReading?.wait_minutes !== undefined
      ? hospital.wait_minutes - prevReading.wait_minutes
      : null;

  const departments: string[] = hospital.departments
    ? JSON.parse(hospital.departments)
    : [];

  const hospitalFaqs = buildLocalFaqs(hospital);
  const imageUrl = getHospitalImage(slug) || hospital.image_url;
  const is24h = hospital.opening_hours?.includes("24");

  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "Hospital",
      name: hospital.name,
      url: `https://aewaittimes.co.uk/hospitals/${slug}/`,
      ...(imageUrl ? { image: imageUrl } : {}),
      ...(hospital.phone ? { telephone: hospital.phone } : {}),
      ...(is24h ? { openingHours: "Mo-Su 00:00-24:00" } : {}),
      address: {
        "@type": "PostalAddress",
        ...(hospital.address ? { streetAddress: hospital.address } : {}),
        ...(hospital.city ? { addressLocality: hospital.city } : {}),
        ...(hospital.postcode ? { postalCode: hospital.postcode } : {}),
        addressCountry: "GB",
      },
      ...(hospital.lat !== null && hospital.lng !== null
        ? {
            geo: {
              "@type": "GeoCoordinates",
              latitude: hospital.lat,
              longitude: hospital.lng,
            },
          }
        : {}),
      ...(hospital.trust_name
        ? {
            parentOrganization: {
              "@type": "MedicalOrganization",
              name: hospital.trust_name,
            },
          }
        : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: "https://aewaittimes.co.uk/" },
        { "@type": "ListItem", position: 2, name: "Live Waits", item: "https://aewaittimes.co.uk/hospitals/" },
        { "@type": "ListItem", position: 3, name: hospital.name },
      ],
    },
  ];

  return (
    <div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      {/* Dark header band carrying the live figure */}
      <section className="bg-slate-900">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 md:py-10">
          <nav className="text-xs font-semibold text-slate-500 mb-5 uppercase tracking-wide">
            <Link href="/" className="hover:text-teal-400">Home</Link>
            <span className="mx-1.5">/</span>
            <Link href="/hospitals" className="hover:text-teal-400">Live waits</Link>
            {hospital.region && (
              <>
                <span className="mx-1.5">/</span>
                <Link
                  href={`/regions/${hospital.region.toLowerCase().replace(/\s+&\s+/g, "-and-").replace(/\s+/g, "-")}`}
                  className="hover:text-teal-400"
                >
                  {hospital.region}
                </Link>
              </>
            )}
          </nav>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <span
                  className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold uppercase tracking-wide ${
                    is24h
                      ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                      : "bg-slate-800 text-slate-300 border border-slate-700"
                  }`}
                >
                  {is24h ? "Open around the clock" : hospital.opening_hours || "Hours vary"}
                </span>
                <span className="px-2.5 py-1 rounded-md text-[11px] font-extrabold uppercase tracking-wide bg-teal-500/15 text-teal-300 border border-teal-500/30">
                  {hospital.type === "UTC"
                    ? "Urgent Treatment Centre"
                    : hospital.type === "MIU"
                      ? "Minor Injuries Unit"
                      : "Emergency Dept (Type 1)"}
                </span>
              </div>
              <h1 className="text-2xl md:text-4xl font-extrabold text-white tracking-tight">
                {hospital.name}
              </h1>
              <p className="text-slate-400 mt-2 text-sm">
                {hospital.city}
                {hospital.postcode ? ` · ${hospital.postcode}` : ""} · data via{" "}
                {hospital.trust_name}
                {hospital.source_timestamp && (
                  <>
                    {" · read "}
                    <TimeAgo timestamp={hospital.source_timestamp} />
                  </>
                )}
              </p>
              {hospital.aliases && (
                <p className="text-xs text-slate-500 mt-1.5">
                  Locals may know it as: {hospital.aliases}
                </p>
              )}
            </div>

            {/* Live figure */}
            <div className="shrink-0 rounded-2xl bg-slate-800/80 border border-slate-700 px-6 py-5 md:text-right">
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1">
                {hospital.wait_minutes !== null ? metric.label : "Current wait"}
              </p>
              {hospital.wait_minutes !== null ? (
                <>
                  <div className="flex md:justify-end items-baseline gap-2">
                    <span className="text-4xl md:text-5xl font-extrabold text-white">
                      {formatWaitDisplay(hospital.wait_minutes, hospital.wait_label)}
                    </span>
                  </div>
                  <div className="flex md:justify-end items-center gap-2 mt-2">
                    <span
                      className={`px-2 py-1 rounded-md text-[10px] font-extrabold uppercase tracking-wide ${severityPill(severity)}`}
                    >
                      {severityLabel(severity)}
                    </span>
                    {change !== null && change !== 0 && !hospital.wait_label && (
                      <span
                        className={`text-xs font-bold ${change < 0 ? "text-emerald-400" : "text-rose-400"}`}
                      >
                        {change > 0 ? "▲" : "▼"} {Math.abs(change)} min since last reading
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <p className="text-lg font-bold text-slate-300">No live feed</p>
                  {(() => {
                    const typical = getTypicalWait(slug, hospital.trust_name);
                    if (hospital.avg_wait !== null) {
                      return (
                        <p className="text-xs text-slate-500 mt-1">
                          Usual figure here: ~{formatWaitTime(hospital.avg_wait)}
                        </p>
                      );
                    }
                    if (typical) {
                      return (
                        <div className="text-xs text-slate-500 mt-1">
                          <p>
                            Estimated wait: ~{formatWaitTime(typical.avgWaitMinutes)}
                          </p>
                          <p className="mt-0.5">
                            {typical.pctWithin4h}% done within 4 hrs ·{" "}
                            {typical.period}
                          </p>
                        </div>
                      );
                    }
                    return (
                      <p className="text-xs text-slate-500 mt-1">
                        No published figures for this department yet
                      </p>
                    );
                  })()}
                </>
              )}
              {(hospital.patients_waiting !== null || hospital.total_patients !== null) && (
                <div className="flex md:justify-end gap-5 mt-3 pt-3 border-t border-slate-700">
                  {hospital.patients_waiting !== null && (
                    <span className="text-xs text-slate-400">
                      <strong className="text-white text-sm">{hospital.patients_waiting}</strong>{" "}
                      queueing
                    </span>
                  )}
                  {hospital.total_patients !== null && (
                    <span className="text-xs text-slate-400">
                      <strong className="text-white text-sm">{hospital.total_patients}</strong>{" "}
                      in dept
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {hospital.trust_source_url && (
            <p className="mt-5 text-xs text-slate-500">
              Primary source:{" "}
              <a
                href={hospital.trust_source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-teal-400 hover:text-teal-300 underline underline-offset-2"
              >
                {hospital.trust_name} — published waiting times
              </a>
              {hospital.country === "Wales" && (
                <span className="text-slate-600">
                  {" "}
                  (NHS Wales withdrew its live feed, so the figure above is a
                  monthly estimate from StatsWales, not a live reading)
                </span>
              )}
            </p>
          )}
        </div>
      </section>

      {summary.length > 0 && (
        <section className="border-b border-stone-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-7">
            <h2 className="sr-only">At a glance</h2>
            <div className="max-w-3xl space-y-2.5 text-stone-600 leading-relaxed">
              {summary.map((s, i) => (
                <p key={i}>{s}</p>
              ))}
            </div>
          </div>
        </section>
      )}

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10">
        <AdSlot unit="Leaderboard" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main column */}
          <div className="lg:col-span-2 space-y-8">
            {imageUrl && (
              <div className="relative h-52 md:h-72 w-full rounded-xl overflow-hidden border border-stone-200">
                <Image
                  src={imageUrl}
                  alt={`${hospital.name} exterior`}
                  fill
                  className="object-cover"
                  sizes="(max-width: 768px) 100vw, 800px"
                  priority
                  unoptimized
                />
              </div>
            )}

            {hospital.about_text && (
              <div className="rounded-xl border border-stone-200 bg-white p-6 border-l-4 border-l-teal-600">
                <h2 className="text-lg font-extrabold text-stone-900 mb-3">
                  About this department
                </h2>
                <p className="text-sm text-stone-600 leading-relaxed">
                  {hospital.about_text}
                </p>
              </div>
            )}

            {/* Practical details */}
            <div className="rounded-xl border border-stone-200 bg-white p-6">
              <h2 className="text-lg font-extrabold text-stone-900 mb-4">
                Getting there &amp; getting in touch
              </h2>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
                {hospital.address && (
                  <div>
                    <dt className="text-[11px] font-extrabold uppercase tracking-widest text-stone-400">
                      Address
                    </dt>
                    <dd className="text-stone-800 mt-1 font-medium">{hospital.address}</dd>
                  </div>
                )}
                {hospital.city && (
                  <div>
                    <dt className="text-[11px] font-extrabold uppercase tracking-widest text-stone-400">
                      Town / postcode
                    </dt>
                    <dd className="text-stone-800 mt-1 font-medium">
                      {hospital.city}
                      {hospital.postcode ? `, ${hospital.postcode}` : ""}
                    </dd>
                  </div>
                )}
                {hospital.phone && (
                  <div>
                    <dt className="text-[11px] font-extrabold uppercase tracking-widest text-stone-400">
                      Switchboard
                    </dt>
                    <dd className="mt-1">
                      <a
                        href={`tel:${hospital.phone}`}
                        className="font-bold text-teal-700 hover:underline"
                      >
                        {hospital.phone}
                      </a>
                    </dd>
                  </div>
                )}
                {hospital.opening_hours && (
                  <div>
                    <dt className="text-[11px] font-extrabold uppercase tracking-widest text-stone-400">
                      Hours
                    </dt>
                    <dd className="text-stone-800 mt-1 font-medium">{hospital.opening_hours}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-[11px] font-extrabold uppercase tracking-widest text-stone-400">
                    Run by
                  </dt>
                  <dd className="text-stone-800 mt-1 font-medium">{hospital.trust_name}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-extrabold uppercase tracking-widest text-stone-400">
                    Service level
                  </dt>
                  <dd className="text-stone-800 mt-1 font-medium">
                    {hospital.type === "UTC"
                      ? "Urgent Treatment Centre"
                      : hospital.type === "MIU"
                        ? "Minor Injuries Unit"
                        : "Full A&E (Type 1 emergency department)"}
                  </dd>
                </div>
              </dl>
            </div>

            {departments.length > 0 && (
              <div className="rounded-xl border border-stone-200 bg-white p-6">
                <h2 className="text-lg font-extrabold text-stone-900 mb-4">
                  On-site services
                </h2>
                <div className="flex flex-wrap gap-2">
                  {departments.map((dept) => (
                    <span
                      key={dept}
                      className="px-3 py-1.5 rounded-full bg-stone-100 text-stone-700 text-xs font-semibold"
                    >
                      {dept}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {readings.length > 0 && (
              <HospitalHistory readings={readings} hospitalName={hospital.name} />
            )}

            {/* ===== Weekly "best time to go" pattern ===== */}
            {weeklyPattern.sufficient && (
              <div className="rounded-xl border border-stone-200 bg-white p-6">
                <h2 className="text-lg font-extrabold text-stone-900 mb-1">
                  The quietest times at {hospital.name}
                </h2>
                <p className="text-xs text-stone-400 mb-5">
                  Average wait by day and hour, built from{" "}
                  {weeklyPattern.coverageDays} days of our own readings. Teal is
                  calmer than usual for this department, rose is busier.
                </p>
                <WeeklyHeatmap pattern={weeklyPattern} metric={hospital.wait_metric} />
              </div>
            )}

            {/* ===== 30-day wait trend ===== */}
            {waitTrend.length >= 2 && (
              <div className="rounded-xl border border-stone-200 bg-white p-6">
                <h2 className="text-lg font-extrabold text-stone-900 mb-1">
                  How the wait has moved
                </h2>
                <p className="text-xs text-stone-400 mb-5">
                  Daily average wait over the last {waitTrend.length} days with a
                  reading. Each point is the mean of that day&apos;s readings.
                </p>
                <TrendChart points={waitTrend} />
              </div>
            )}

            <AdSlot unit="In_Content" />

            {/* Context paragraph */}
            <div className="rounded-xl border border-stone-200 bg-white p-6">
              <h2 className="text-lg font-extrabold text-stone-900 mb-3">
                How this compares locally
              </h2>
              <p className="text-sm text-stone-600 leading-relaxed mb-4">
                {hospital.wait_minutes !== null ? (
                  <>
                    Right now the trust reports {withArticle(metric.phrase)} of{" "}
                    <strong>{formatWaitDisplay(hospital.wait_minutes, hospital.wait_label)}</strong>.{" "}
                    {(() => {
                      // Rank among live neighbours on the fair basis: trusts
                      // publish different measures, so raw minutes (or a
                      // regional average of them) don't compare.
                      const regionHospitals = allHospitals.filter(
                        (h) =>
                          h.region === hospital.region &&
                          h.wait_minutes !== null &&
                          (h.type === "AE") === (hospital.type === "AE")
                      );
                      if (regionHospitals.length < 3) return null;
                      const score = (h: { wait_minutes: number | null; wait_metric: string | null }) =>
                        comparableWait(h.wait_minutes!, h.wait_metric);
                      const mine = score(hospital);
                      const calmer = regionHospitals.filter((h) => score(h) < mine).length;
                      const rank = calmer + 1;
                      const n = regionHospitals.length;
                      return (
                        <>
                          Of the {n} {hospital.region}{" "}
                          {hospital.type === "AE" ? "A&Es" : "urgent care and minor injury units"} publishing
                          live figures, it currently ranks <strong>{rank === 1 ? "calmest" : `${rank} of ${n}`}</strong>
                          {rank === 1 ? "" : " (1 = calmest)"}, allowing for what each trust measures.{" "}
                          {rank > n * 0.7
                            ? "It's among the busiest in its area — check the alternatives panel before setting off."
                            : rank <= Math.max(1, Math.floor(n * 0.3))
                              ? "It's one of the calmer options in its area right now."
                              : "It's tracking close to the middle of its area."}
                        </>
                      );
                    })()}
                  </>
                ) : (
                  `There's no recent reading for ${hospital.name}. Check back shortly, or ring the trust for the current picture.`
                )}
              </p>
              {hospital.type === "AE" && (
                <Link
                  href="/guides/ae-vs-urgent-care"
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-teal-700 hover:underline"
                >
                  Not sure A&amp;E is the right door? Read this first →
                </Link>
              )}
            </div>

            {hospitalFaqs.length > 0 && (
              <div className="rounded-xl border border-stone-200 bg-white p-6">
                <h2 className="text-lg font-extrabold text-stone-900 mb-4">
                  Quick answers for {hospital.name}
                </h2>
                <div className="space-y-4">
                  {hospitalFaqs.map((faq, i) => (
                    <div
                      key={i}
                      className="border-b border-stone-100 last:border-0 pb-4 last:pb-0"
                    >
                      <h3 className="text-sm font-bold text-stone-900 mb-1.5">{faq.q}</h3>
                      <p className="text-sm text-stone-600 leading-relaxed">{faq.a}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            <AdSlot unit="Sidebar_Top" />
            {nearby.length > 0 && (
              <div className="rounded-xl border border-stone-200 bg-white p-5">
                <h2 className="text-sm font-extrabold text-stone-900 uppercase tracking-wide mb-4">
                  Could you be seen sooner?
                </h2>
                <div className="space-y-2.5">
                  {nearby.map((h) => {
                    const s = waitSeverity(h.wait_minutes, h.wait_metric);
                    return (
                      <Link
                        key={h.id}
                        href={`/hospitals/${h.slug}`}
                        className="flex items-center justify-between gap-3 p-3 rounded-lg border border-stone-100 hover:border-teal-300 hover:bg-teal-50/40 transition-all"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-stone-900 truncate">{h.name}</p>
                          <p className="text-xs text-stone-500">
                            {h.distance.toFixed(1)} km
                            {h.type !== "AE" ? ` · ${h.type}` : ""}
                          </p>
                        </div>
                        {h.wait_minutes !== null ? (
                          <span className="flex items-center gap-1.5 shrink-0">
                            <span className={`w-2 h-2 rounded-full ${severityDotColor(s)}`} />
                            <span className="text-sm font-extrabold text-stone-900 whitespace-nowrap">
                              {h.wait_label ?? `${h.wait_minutes}m`}
                            </span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-stone-400 shrink-0 text-right">
                            no feed
                            {h.avg_wait !== null && (
                              <span className="block">~{h.avg_wait}m usual</span>
                            )}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
                <Link
                  href="/near-me"
                  className="mt-4 block text-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 transition-colors"
                >
                  Rank everything near me
                </Link>
              </div>
            )}

            {/* Status legend */}
            <div className="rounded-xl border border-stone-200 bg-white p-5">
              <h2 className="text-sm font-extrabold text-stone-900 uppercase tracking-wide mb-3">
                What the labels mean
              </h2>
              <div className="space-y-2.5 text-sm">
                <div className="flex items-center gap-2.5">
                  <span className="px-2 py-1 rounded-md text-[10px] font-extrabold uppercase bg-emerald-100 text-emerald-800">
                    Quiet
                  </span>
                  <span className="text-stone-600 text-xs">under 2 hours</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="px-2 py-1 rounded-md text-[10px] font-extrabold uppercase bg-amber-100 text-amber-800">
                    Steady
                  </span>
                  <span className="text-stone-600 text-xs">2 to 4 hours</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="px-2 py-1 rounded-md text-[10px] font-extrabold uppercase bg-rose-100 text-rose-800">
                    Busy
                  </span>
                  <span className="text-stone-600 text-xs">over 4 hours</span>
                </div>
              </div>
            </div>

            {/* Guide links */}
            <div className="rounded-xl border border-stone-200 bg-white p-5">
              <h2 className="text-sm font-extrabold text-stone-900 uppercase tracking-wide mb-3">
                Worth reading first
              </h2>
              <div className="space-y-2">
                {[
                  { href: "/guides/ae-vs-urgent-care", label: "A&E or urgent care — choosing well" },
                  { href: "/guides/cut-your-ae-wait", label: "Ways to spend less time waiting" },
                  { href: "/guides/quietest-times-to-visit", label: "The hours when queues shrink" },
                ].map((g) => (
                  <Link
                    key={g.href}
                    href={g.href}
                    className="block p-3 rounded-lg bg-stone-50 hover:bg-teal-50 text-sm font-semibold text-stone-800 hover:text-teal-800 transition-colors"
                  >
                    {g.label}
                  </Link>
                ))}
              </div>
            </div>

            {/* Emergency reminder */}
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-5">
              <h2 className="text-sm font-extrabold text-rose-900 mb-1.5">
                Don&apos;t wait on a webpage
              </h2>
              <p className="text-xs text-rose-800 leading-relaxed">
                If someone is seriously unwell — chest pain, stroke signs, heavy
                bleeding, struggling to breathe — call <strong>999</strong>{" "}
                immediately instead of comparing queues.
              </p>
            </div>

            <AdSlot unit="Sidebar_Bottom" desktopOnly />
          </div>
        </div>
      </div>

      <TrustBlock />
    </div>
  );
}

function slotLabel(day: number, hour: number): string {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  const ap = hour < 12 ? "am" : "pm";
  return `${DAY_LABELS[day]} around ${h}${ap}`;
}

/**
 * A short, genuinely per-hospital summary written from this department's OWN
 * numbers — current reading vs the UK average, its recent daily trend, and its
 * calmest/busiest window. Every sentence is computed from real data and gated
 * on there being enough of it, so no page claims more than it can support.
 */
function buildHospitalSummary(
  h: { name: string; type: string; wait_minutes: number | null; wait_label: string | null; wait_metric: string | null; avg_wait: number | null },
  weeklyPattern: WeeklyPattern,
  waitTrend: TrendPoint[],
  peerAvg: { avg: number; count: number } | null,
  typical: { avgWaitMinutes: number; pctWithin4h: number; period: string } | null
): string[] {
  const out: string[] = [];
  const dept = h.type === "AE" ? "A&E" : deptLabel(h.type);

  if (h.wait_minutes !== null) {
    const sev = severityLabel(waitSeverity(h.wait_minutes, h.wait_metric)).toLowerCase();
    const m = METRICS[metricOf(h.wait_metric)];
    let s = `At the last reading, ${h.name} was reporting ${withArticle(m.phrase)} of ${
      h.wait_label ? h.wait_label.toLowerCase() : h.wait_minutes === 0 ? "zero (no queue)" : `about ${formatWaitTime(h.wait_minutes)}`
    } — ${sev} for that measure`;
    // Compare only with departments publishing the same measure.
    if (peerAvg && !h.wait_label) {
      const diff = h.wait_minutes - peerAvg.avg;
      if (Math.abs(diff) >= 20) {
        s += `, roughly ${formatWaitTime(Math.abs(diff))} ${
          diff < 0 ? "shorter" : "longer"
        } than the ${formatWaitTime(peerAvg.avg)} average across the ${peerAvg.count} ${
          h.type === "AE" ? "A&Es" : "similar units"
        } we track that publish the same measure`;
      } else {
        s += `, in line with the ${formatWaitTime(peerAvg.avg)} average across the ${peerAvg.count} ${
          h.type === "AE" ? "A&Es" : "similar units"
        } that publish the same measure`;
      }
    }
    out.push(s + ".");
  } else if (h.avg_wait !== null) {
    out.push(
      `${h.name} isn't publishing a live waiting figure right now; the usual wait here runs around ${formatWaitTime(
        h.avg_wait
      )}, and the figures below draw on the most recent data we hold.`
    );
  } else if (typical) {
    out.push(
      `${h.name} isn't publishing a live waiting figure right now. Official statistics put the typical wait here at around ${formatWaitTime(
        typical.avgWaitMinutes
      )}, with ${typical.pctWithin4h}% of patients seen inside four hours (${typical.period}) — the figures below use that estimate alongside the most recent data we hold.`
    );
  } else {
    out.push(
      `${h.name} isn't publishing a live waiting figure at the moment, and we don't yet have an official estimate for it — so it's worth checking back after the next data run, or calling ahead if timing matters.`
    );
  }

  if (waitTrend.length >= 5) {
    const vals = waitTrend.map((p) => p.avgWait);
    const mean = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
    const n = Math.max(1, Math.floor(vals.length / 3));
    const first = vals.slice(0, n).reduce((a, b) => a + b, 0) / n;
    const last = vals.slice(-n).reduce((a, b) => a + b, 0) / n;
    const delta = last - first;
    const dir =
      Math.abs(delta) < 15
        ? "holding fairly steady"
        : delta < 0
          ? "easing lower"
          : "creeping up";
    out.push(
      `Across the last ${waitTrend.length} days its daily average has run around ${formatWaitTime(
        mean
      )}, ${dir}.`
    );
  }

  if (weeklyPattern.sufficient && weeklyPattern.quietest && weeklyPattern.busiest) {
    out.push(
      `From the readings we've gathered, this ${dept} is usually calmest ${slotLabel(
        weeklyPattern.quietest.day,
        weeklyPattern.quietest.hour
      )} and under most pressure ${slotLabel(
        weeklyPattern.busiest.day,
        weeklyPattern.busiest.hour
      )} — worth knowing if your visit can wait for a quieter window.`
    );
  }

  return out;
}

function buildLocalFaqs(hospital: {
  name: string;
  city: string | null;
  wait_minutes: number | null;
  wait_label: string | null;
  wait_metric: string | null;
  opening_hours: string | null;
  type: string;
  postcode: string | null;
}) {
  const faqs: { q: string; a: string }[] = [];
  const dept = deptLabel(hospital.type);

  faqs.push({
    q: `What's the current wait at ${hospital.name}?`,
    a:
      hospital.wait_minutes !== null
        ? `The trust's latest published figure is ${withArticle(METRICS[metricOf(hospital.wait_metric)].phrase)} of ${hospital.wait_label ? hospital.wait_label.toLowerCase() : hospital.wait_minutes === 0 ? "zero (no queue)" : `about ${formatWaitTime(hospital.wait_minutes)}`}. That comes straight from the trust's own feed and shifts through the day — and remember triage decides the order patients are seen, so a genuinely urgent case never waits for the whole queue.`
        : `No live figure is being published for ${hospital.name} at the moment. It's worth refreshing later, or phoning the hospital before travelling if timing matters to you.`,
  });

  faqs.push({
    q: `Is the ${dept} at ${hospital.name} open right now?`,
    a: hospital.opening_hours?.includes("24")
      ? `Yes — this ${dept} never closes. It runs 24 hours a day every day of the year, with no appointment needed; arrivals are triaged and treated in order of clinical urgency.`
      : `Opening hours here are: ${hospital.opening_hours || "not confirmed — ring ahead"}. Outside those times, calling 111 will point you to the nearest open alternative.`,
  });

  if (hospital.type === "AE") {
    faqs.push({
      q: `Would somewhere other than ${hospital.name} treat me faster?`,
      a: `Quite possibly, if your problem isn't life-threatening. Urgent treatment centres and minor injuries units around ${hospital.city || "the area"} handle sprains, cuts, minor burns and simple fractures with far shorter queues. The nearby-departments panel on this page shows live figures for the closest options, and 111 can book timed slots at some of them.`,
    });
  }

  faqs.push({
    q: `Where exactly is ${hospital.name}?`,
    a: `It's in ${hospital.city || "the local area"}${hospital.postcode ? ` (${hospital.postcode})` : ""}. Pop your own postcode into our distance search to see how far it is from you compared with the other departments nearby.`,
  });

  faqs.push({
    q: `When does this ${dept} tend to be calmest?`,
    a: `Across the UK the pattern is consistent: the lightest traffic is between roughly 6am and 9am, and the heaviest crunch lands on Monday mornings, weekday evenings, and Friday and Saturday nights. If your condition can safely wait for a quieter window, an early start usually pays off.`,
  });

  return faqs;
}
