// "Which one is quickest right now?" ranking for one department type (urgent
// treatment centres or minor injuries units). Ranked leaderboard of units with
// a live queue, a table of the rest with hours, and a side-by-side comparison
// of UTC / MIU / A&E so people can pick the right door.
import Link from "next/link";
import { TrustBlock } from "@/components/TrustBlock";
import { getAllHospitalsWithWaits, type HospitalWithWait } from "@/lib/data/hospitals";
import { METRICS, comparableWait, metricOf } from "@/lib/wait-metric";
import { formatWaitTime, waitSeverity, severityLabel, severityPill } from "@/lib/utils";

export interface QuickestFaq {
  q: string;
  a: string;
}

const COMPARE_ROWS: { label: string; utc: string; miu: string; ae: string }[] = [
  {
    label: "Best for",
    utc: "Injuries and sudden illness that need same-day care",
    miu: "Injuries only: sprains, cuts, minor burns, simple fractures",
    ae: "Serious or life-threatening problems",
  },
  {
    label: "Usually staffed by",
    utc: "GPs, nurses and other clinicians",
    miu: "Emergency nurse practitioners",
    ae: "Emergency doctors and nurses",
  },
  {
    label: "Opening hours",
    utc: "At least 12 hours a day",
    miu: "Varies — many close in the evening",
    ae: "24 hours, every day",
  },
  {
    label: "Can I just turn up?",
    utc: "Usually, though some ask you to call 111 first",
    miu: "Usually yes",
    ae: "Yes",
  },
];

// A published 0 means nobody is queueing; "0 min" reads like a broken feed.
function waitText(m: number, label?: string | null): string {
  return label ? label : m === 0 ? "No queue" : formatWaitTime(m);
}

// Fair basis: units publish different measures (longest vs typical wait).
function rankLive(a: HospitalWithWait, b: HospitalWithWait): number {
  return comparableWait(a.wait_minutes as number, a.wait_metric) - comparableWait(b.wait_minutes as number, b.wait_metric);
}

export function QuickestNow({
  type,
  title,
  lede,
  guideLinks,
  faqs,
}: {
  type: "UTC" | "MIU";
  title: string;
  lede: string;
  guideLinks: { href: string; label: string }[];
  faqs: QuickestFaq[];
}) {
  const units = getAllHospitalsWithWaits().filter((h) => h.type === type);
  const live = units.filter((h) => h.wait_minutes !== null).sort(rankLive);
  const noFeed = units
    .filter((h) => h.wait_minutes === null)
    .sort((a, b) => (a.region ?? "").localeCompare(b.region ?? "") || a.name.localeCompare(b.name));
  const top = live[0];
  const unitWord = type === "UTC" ? "urgent treatment centre" : "minor injuries unit";

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };

  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      <section className="bg-slate-900">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 md:py-10">
          <nav className="text-xs font-semibold text-slate-500 mb-5 uppercase tracking-wide">
            <Link href="/" className="hover:text-teal-400">Home</Link>
            <span className="mx-1.5">/</span>
            {title}
          </nav>
          <h1 className="text-3xl md:text-4xl font-extrabold text-white tracking-tight">{title}</h1>
          <p className="mt-2 text-slate-400 max-w-2xl">{lede}</p>

          {top && (
            <Link
              href={`/hospitals/${top.slug}`}
              className="mt-6 block max-w-xl rounded-xl bg-slate-800/80 border border-slate-700 px-4 py-3 hover:border-teal-500 transition-colors"
            >
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                Shortest queue we can see right now
              </p>
              <p className="mt-1 font-bold text-white">
                {top.name}
                <span className="font-normal text-slate-400"> · {top.city}</span>
              </p>
              <p className="text-2xl font-extrabold text-teal-400 tabular-nums">
                {waitText(top.wait_minutes as number, top.wait_label)}
              </p>
              <p className="text-[11px] text-slate-400">{METRICS[metricOf(top.wait_metric)].phrase}</p>
            </Link>
          )}
          <p className="mt-4 text-xs text-slate-500">
            {live.length} of {units.length} {unitWord}s we track publish a live queue. Figures refresh every 30 minutes.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {live.length > 0 && (
          <section>
            <h2 className="text-lg font-extrabold text-stone-900 mb-3">Ranked by current wait</h2>
            <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
              {live.map((h, i) => {
                const sev = waitSeverity(h.wait_minutes, h.wait_metric);
                return (
                  <Link
                    key={h.id}
                    href={`/hospitals/${h.slug}`}
                    className="flex items-center gap-3 px-4 py-3.5 border-b border-stone-100 last:border-b-0 hover:bg-stone-50"
                  >
                    <span className="w-6 text-sm font-extrabold text-stone-400 tabular-nums">{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-stone-900 truncate">{h.name}</p>
                      <p className="text-xs text-stone-500 truncate">
                        {[h.city, h.region !== h.city ? h.region : null].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <span className="text-right shrink-0">
                      <span className="block font-extrabold text-stone-900 tabular-nums">
                        {waitText(h.wait_minutes as number, h.wait_label)}
                      </span>
                      <span className="block text-[10px] text-stone-400 whitespace-nowrap">
                        {METRICS[metricOf(h.wait_metric)].short}
                        {h.patients_waiting !== null && ` · ${h.patients_waiting} waiting`}
                      </span>
                    </span>
                    <span className={`px-2 py-1 rounded-md text-[10px] font-extrabold uppercase tracking-wide ${severityPill(sev)}`}>
                      {severityLabel(sev)}
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {noFeed.length > 0 && (
          <section>
            <h2 className="text-lg font-extrabold text-stone-900 mb-1">No live queue published</h2>
            <p className="text-sm text-stone-500 mb-3">
              These trusts don&apos;t publish a live figure. Check the hours before you travel.
            </p>
            <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
              <table className="w-full text-sm">
                <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
                  <tr>
                    <th scope="col" className="px-4 py-2.5">Unit</th>
                    <th scope="col" className="px-4 py-2.5">Area</th>
                    <th scope="col" className="px-4 py-2.5">Hours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {noFeed.map((h) => (
                    <tr key={h.id}>
                      <td className="px-4 py-2.5">
                        <Link href={`/hospitals/${h.slug}`} className="font-semibold text-stone-900 hover:text-teal-700">
                          {h.name}
                        </Link>
                        {h.avg_wait !== null && (
                          <span className="block text-xs text-stone-400">recent average ~{formatWaitTime(h.avg_wait)}</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-stone-600">{h.city ?? h.region}</td>
                      <td className="px-4 py-2.5 text-stone-600">
                        {h.opening_hours?.replace(/^Open:\s*/, "") || "Not confirmed — ring ahead"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section>
          <h2 className="text-lg font-extrabold text-stone-900 mb-3">UTC, minor injuries unit or A&amp;E?</h2>
          <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
                <tr>
                  <th scope="col" className="px-4 py-2.5"></th>
                  <th scope="col" className="px-4 py-2.5">Urgent treatment centre</th>
                  <th scope="col" className="px-4 py-2.5">Minor injuries unit</th>
                  <th scope="col" className="px-4 py-2.5">A&amp;E</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {COMPARE_ROWS.map((r) => (
                  <tr key={r.label}>
                    <th scope="row" className="px-4 py-2.5 text-left font-semibold text-stone-700">{r.label}</th>
                    <td className="px-4 py-2.5 text-stone-600">{r.utc}</td>
                    <td className="px-4 py-2.5 text-stone-600">{r.miu}</td>
                    <td className="px-4 py-2.5 text-stone-600">{r.ae}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-sm text-stone-600">
            Chest pain, breathing trouble, stroke signs, heavy bleeding or a serious head injury: call{" "}
            <strong>999</strong> or go straight to A&amp;E. Unsure? Use{" "}
            <a href="https://111.nhs.uk/" className="text-teal-700 underline">NHS 111 online</a>.
          </p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {guideLinks.map((g) => (
              <li key={g.href}>
                <Link
                  href={g.href}
                  className="inline-block rounded-full border border-stone-200 bg-white px-3 py-1 text-sm text-stone-700 hover:border-teal-500 hover:text-teal-700"
                >
                  {g.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-extrabold text-stone-900 mb-3">Common questions</h2>
          <dl className="space-y-4">
            {faqs.map((f) => (
              <div key={f.q}>
                <dt className="font-bold text-stone-900">{f.q}</dt>
                <dd className="mt-1 text-sm text-stone-600">{f.a}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
      <TrustBlock />
    </div>
  );
}
