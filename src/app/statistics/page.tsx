import Link from "next/link";
import { TrustBlock } from "@/components/TrustBlock";
import { AdSlot, AdRepeater } from "@/components/Ads";
import {
  getNationalStats,
  getLongestWaits,
  getShortestWaits,
} from "@/lib/data/hospitals";
import { getNationalTrendSummary, getRecords } from "@/lib/data/history";
import { formatWaitDisplay, formatWaitTime } from "@/lib/utils";
import { METRICS, metricOf } from "@/lib/wait-metric";
import { WaitRow } from "@/components/WaitRow";
import { TrendChart } from "@/components/TrendChart";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "National A&E Dashboard — Averages, Extremes and Distribution",
  description:
    "A live national picture of NHS A&E queues: average and median waits, how departments are distributed across wait bands, and the ten best and worst right now.",
  alternates: { canonical: "/statistics/" },
};

export default function StatisticsPage() {
  const stats = getNationalStats();
  const longest = getLongestWaits(10);
  const shortest = getShortestWaits(10);
  const trend = getNationalTrendSummary(30);
  const records = getRecords();

  const fmtWhen = (ts: string) =>
    new Date(ts.replace(" ", "T") + "Z").toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      timeZone: "Europe/London",
    });

  const pct = (n: number) => (stats.reporting > 0 ? Math.round((n / stats.reporting) * 100) : 0);
  const pctQuiet = pct(stats.quiet);
  const pctSteady = pct(stats.steady);
  const pctBusy = pct(stats.busy);

  return (
    <div>
      {/* Dark stat band */}
      <section className="bg-slate-900">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10">
          <nav className="text-xs font-semibold text-slate-500 mb-5 uppercase tracking-wide">
            <Link href="/" className="hover:text-teal-400">Home</Link>
            <span className="mx-1.5">/</span>
            Statistics
          </nav>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">
            The National Dashboard
          </h1>
          <p className="mt-2 text-slate-400 max-w-2xl">
            {stats.reporting} of {stats.totalTracked} tracked departments are
            publishing live figures at the moment. Everything below is computed
            from those readings.
          </p>

          <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl bg-slate-800/70 border border-slate-700 p-5">
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                Quiet now
              </p>
              <p className="text-3xl font-extrabold text-white mt-1">{stats.quiet}</p>
              <p className="text-[10px] text-slate-500 mt-1">
                {pctQuiet}% of live departments
              </p>
            </div>
            <div className="rounded-xl bg-slate-800/70 border border-slate-700 p-5">
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                Busy now
              </p>
              <p className="text-3xl font-extrabold text-white mt-1">{stats.busy}</p>
              <p className="text-[10px] text-slate-500 mt-1">
                {pctBusy}% of live departments
              </p>
            </div>
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-5">
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-400">
                Fastest
              </p>
              {stats.shortestWait ? (
                <>
                  <p className="text-3xl font-extrabold text-emerald-400 mt-1">
                    {formatWaitDisplay(stats.shortestWait.minutes, stats.shortestWait.label)}
                  </p>
                  <p className="text-[10px] text-slate-500">{METRICS[stats.shortestWait.metric].phrase}</p>
                  <Link
                    href={`/hospitals/${stats.shortestWait.slug}`}
                    className="text-[11px] text-slate-300 hover:text-white underline underline-offset-2 mt-1 block truncate"
                  >
                    {stats.shortestWait.name}
                  </Link>
                </>
              ) : (
                <p className="text-sm text-slate-400 mt-2">
                  awaiting the next data run
                </p>
              )}
            </div>
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-5">
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-rose-400">
                Slowest
              </p>
              {stats.longestWait ? (
                <>
                  <p className="text-3xl font-extrabold text-rose-400 mt-1">
                    {formatWaitDisplay(stats.longestWait.minutes, stats.longestWait.label)}
                  </p>
                  <p className="text-[10px] text-slate-500">{METRICS[stats.longestWait.metric].phrase}</p>
                  <Link
                    href={`/hospitals/${stats.longestWait.slug}`}
                    className="text-[11px] text-slate-300 hover:text-white underline underline-offset-2 mt-1 block truncate"
                  >
                    {stats.longestWait.name}
                  </Link>
                </>
              ) : (
                <p className="text-sm text-slate-400 mt-2">
                  awaiting the next data run
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 space-y-10">
        <AdSlot unit="Leaderboard" />

        {/* Distribution */}
        <div className="rounded-xl border border-stone-200 bg-white p-6 md:p-8">
          <h2 className="text-xl font-extrabold text-stone-900 tracking-tight mb-1">
            How the country splits right now
          </h2>
          <p className="text-sm text-stone-500 mb-6">
            Share of live-reporting departments that are quiet, steady or busy.
            Trusts publish different measures, so each figure is judged on the
            scale that suits it: a longest wait or time in department is busy
            past 4 hours, a typical wait to be seen past 2 hours.{" "}
            <Link href="/methodology/" className="font-bold text-teal-700 hover:underline">
              How we judge it
            </Link>
          </p>

          <div className="flex rounded-lg overflow-hidden h-12 mb-5">
            {stats.quiet > 0 && (
              <div
                className="bg-emerald-500 flex items-center justify-center text-white text-xs font-extrabold"
                style={{ width: `${pctQuiet}%` }}
              >
                {pctQuiet}%
              </div>
            )}
            {stats.steady > 0 && (
              <div
                className="bg-amber-400 flex items-center justify-center text-white text-xs font-extrabold"
                style={{ width: `${pctSteady}%` }}
              >
                {pctSteady}%
              </div>
            )}
            {stats.busy > 0 && (
              <div
                className="bg-rose-500 flex items-center justify-center text-white text-xs font-extrabold"
                style={{ width: `${pctBusy}%` }}
              >
                {pctBusy}%
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <div className="rounded-lg bg-emerald-50 border border-emerald-100 px-4 py-3">
              <span className="font-extrabold text-emerald-800">
                {stats.quiet} departments
              </span>
              <span className="text-emerald-700"> quiet</span>
            </div>
            <div className="rounded-lg bg-amber-50 border border-amber-100 px-4 py-3">
              <span className="font-extrabold text-amber-800">
                {stats.steady} departments
              </span>
              <span className="text-amber-700"> steady</span>
            </div>
            <div className="rounded-lg bg-rose-50 border border-rose-100 px-4 py-3">
              <span className="font-extrabold text-rose-800">
                {stats.busy} departments
              </span>
              <span className="text-rose-700"> busy</span>
            </div>
          </div>
        </div>

        {/* National trend */}
        {trend.points.length >= 2 && (
          <div className="rounded-xl border border-stone-200 bg-white p-6 md:p-8">
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-1">
              <h2 className="text-xl font-extrabold text-stone-900 tracking-tight">
                The national wait, day by day
              </h2>
              {trend.deltaPct !== null && (
                <span
                  className={`text-sm font-bold ${
                    trend.deltaPct > 0
                      ? "text-rose-600"
                      : trend.deltaPct < 0
                        ? "text-emerald-600"
                        : "text-stone-500"
                  }`}
                >
                  {trend.deltaPct > 0 ? "▲" : trend.deltaPct < 0 ? "▼" : "→"}{" "}
                  {Math.abs(trend.deltaPct)}% vs the week before
                </span>
              )}
            </div>
            <p className="text-sm text-stone-500 mb-6">
              The average of every department&apos;s published figure, by day,
              over the last {trend.points.length} days. Trusts publish different
              measures (some their longest wait, some a typical one), so read
              this for which way pressure is heading rather than as anyone&apos;s
              actual wait.
              {trend.current !== null && (
                <> This week the blended figure is {formatWaitTime(trend.current)}.</>
              )}
            </p>
            <TrendChart points={trend.points} height={200} />
          </div>
        )}

        {/* Patients waiting */}
        {stats.totalPatientsWaiting > 0 && (
          <div className="rounded-xl border border-stone-200 bg-white p-6 md:p-8 flex flex-col sm:flex-row sm:items-center gap-5 border-l-4 border-l-teal-600">
            <p className="text-5xl font-extrabold text-stone-900">
              {stats.totalPatientsWaiting.toLocaleString()}
            </p>
            <div>
              <h2 className="text-base font-extrabold text-stone-900">
                people queueing across the UK right now
              </h2>
              <p className="text-sm text-stone-500 mt-0.5">
                Counted across the {stats.hospitalsReportingPatients} departments
                whose feeds include patient numbers, not just wait estimates.
              </p>
            </div>
          </div>
        )}

        <AdSlot unit="In_Content" />

        {/* Top/bottom ten */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-xl border border-stone-200 overflow-hidden">
            <div className="px-4 py-3 bg-emerald-50 border-b border-emerald-100">
              <h2 className="text-sm font-extrabold text-emerald-900">
                Ten calmest departments
              </h2>
            </div>
            {shortest.map((h, i) => (
              <WaitRow key={h.id} hospital={h} rank={i + 1} />
            ))}
          </div>

          <div className="rounded-xl border border-stone-200 overflow-hidden">
            <div className="px-4 py-3 bg-rose-50 border-b border-rose-100">
              <h2 className="text-sm font-extrabold text-rose-900">
                Ten most stretched departments
              </h2>
            </div>
            {longest.map((h, i) => (
              <WaitRow key={h.id} hospital={h} rank={i + 1} />
            ))}
          </div>
        </div>

        <AdRepeater />

        {/* All-time records */}
        {(records.longestEver || records.busiestEver) && records.coverageDays >= 3 && (
          <div className="rounded-xl border border-stone-200 bg-white p-6 md:p-8">
            <h2 className="text-xl font-extrabold text-stone-900 tracking-tight mb-1">
              On the record
            </h2>
            <p className="text-sm text-stone-500 mb-6">
              The extremes we&apos;ve logged across {records.coverageDays} days and{" "}
              {records.totalReadings.toLocaleString()} readings
              {records.firstReading && <> since {fmtWhen(records.firstReading)}</>}.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {records.longestEver && (
                <div className="rounded-xl border-l-4 border-l-rose-500 bg-rose-50/50 p-5">
                  <p className="text-[10px] font-extrabold uppercase tracking-widest text-rose-700">
                    Longest wait recorded
                  </p>
                  <p className="text-3xl font-extrabold text-stone-900 mt-1">
                    {formatWaitDisplay(records.longestEver.minutes, records.longestEver.label)}
                  </p>
                  <p className="text-[11px] text-stone-500">{METRICS[metricOf(records.longestEver.metric)].phrase}</p>
                  <Link
                    href={`/hospitals/${records.longestEver.slug}`}
                    className="text-xs text-stone-600 hover:text-teal-700 underline underline-offset-2 mt-1 block truncate"
                  >
                    {records.longestEver.name}
                  </Link>
                  <p className="text-[11px] text-stone-400 mt-0.5">
                    {fmtWhen(records.longestEver.when)}
                  </p>
                </div>
              )}
              {records.busiestEver && (
                <div className="rounded-xl border-l-4 border-l-teal-600 bg-teal-50/50 p-5">
                  <p className="text-[10px] font-extrabold uppercase tracking-widest text-teal-700">
                    Most people queueing at once
                  </p>
                  <p className="text-3xl font-extrabold text-stone-900 mt-1">
                    {records.busiestEver.patients.toLocaleString()}
                  </p>
                  <Link
                    href={`/hospitals/${records.busiestEver.slug}`}
                    className="text-xs text-stone-600 hover:text-teal-700 underline underline-offset-2 mt-1 block truncate"
                  >
                    {records.busiestEver.name}
                  </Link>
                  <p className="text-[11px] text-stone-400 mt-0.5">
                    {fmtWhen(records.busiestEver.when)}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        <p className="text-center text-xs text-stone-400 max-w-xl mx-auto">
          Every figure is recomputed from trust-published data each time the
          site&apos;s data refreshes. aewaittimes.co.uk is an independent
          project with no NHS affiliation.
        </p>
      </div>

      <TrustBlock />
    </div>
  );
}
