import Link from "next/link";
import type { Metadata } from "next";
import { InfoPageShell } from "@/components/InfoPageShell";
import { AdSlot } from "@/components/Ads";

export const metadata: Metadata = {
  title: "Methodology — How We Collect and Check Our Data",
  description:
    "Exactly how we gather A&E waiting figures: which feeds we read, how often we refresh, how live readings differ from statistical estimates, the checks every reading passes, and the limits you should know about.",
  alternates: { canonical: "/methodology/" },
};

export default function MethodologyPage() {
  return (
    <InfoPageShell
      breadcrumb="Methodology"
      title="Our methodology"
      intro="How the numbers on this site are gathered, refreshed and checked — and, just as importantly, what they can't tell you."
    >
      <h2>Where the figures come from</h2>
      <p>
        Every number is published by someone else first. We read the waiting-time
        pages, dashboards and open-data releases that NHS trusts and the four
        nations&apos; health bodies make public, and bring them together. We never
        invent a figure, and we never adjust a trust&apos;s own reading up or down.
        The full list is on our <Link href="/data-sources">data sources</Link> page.
      </p>

      <h2>Live readings vs estimates</h2>
      <p>
        There are two kinds of figure on the site, and we keep them clearly apart:
      </p>
      <ul>
        <li>
          <strong>Live readings</strong> come from a trust that publishes a current
          or near-current waiting time. We show the figure as published and stamp it
          with how long ago we collected it.
        </li>
        <li>
          <strong>Estimates</strong> are shown only where no live feed exists. They
          are derived from official monthly or weekly statistics — the typical wait
          for that hospital or trust — and are always labelled as an estimate, never
          presented as a live number.
        </li>
      </ul>

      <h2>What each trust&apos;s figure measures</h2>
      <p>
        Trusts don&apos;t all publish the same thing, so every live figure on the
        site is labelled with what its trust actually measures:
      </p>
      <ul>
        <li>
          <strong>Longest wait to be seen</strong>: how long the patient who has
          waited longest so far has been waiting. A worst case, not what a typical
          patient experiences.
        </li>
        <li>
          <strong>Typical wait to be seen</strong>: an average or median wait from
          arrival to being seen by a clinician (Northern Ireland, for example,
          publishes the median).
        </li>
        <li>
          <strong>Average time in department</strong>: the whole stay, from arrival
          to leaving, which is what the NHS four-hour standard measures.
        </li>
        <li>
          <strong>Current wait</strong>: the trust publishes a wait without saying
          which of these it is.
        </li>
      </ul>
      <p>
        Some trusts publish only a band (&quot;more than 6 hours&quot;) or a range
        (&quot;2 hours 30 minutes to 3 hours&quot;). We show it exactly as given
        rather than inventing a precise-looking number.
      </p>

      <h2>How we decide quiet, steady or busy</h2>
      <p>
        Because the measures differ, each figure is judged against thresholds that
        suit it. A longest wait, a time in department or an unspecified wait is{" "}
        <strong>quiet</strong> under 2 hours, <strong>steady</strong> from 2 to 4
        hours and <strong>busy</strong> beyond 4 hours, in line with the four-hour
        standard. A typical wait to be seen is quiet under 1 hour, steady from 1 to
        2 hours and busy beyond 2 hours, in line with the NHS indicator that
        patients should usually start treatment within an hour of arriving.
      </p>
      <p>
        When we rank departments against each other (calmest nearby, the busiest
        in a region), we put every figure on the same footing first, so a trust
        that publishes its worst case isn&apos;t made to look busier than one that
        publishes an average. A&amp;Es are only compared with other A&amp;Es, never
        with minor injury units, whose waits are naturally much shorter.
      </p>

      <h2>How often we refresh</h2>
      <p>
        An automated job collects the live feeds on a repeating cycle through the
        day, rebuilds the site, and publishes the update — so a reading you see is
        usually no more than half an hour old, and each one carries its own
        &quot;collected&quot; timestamp. Statistical estimates change far less often:
        they refresh when the underlying official release does, which is monthly for
        England and Wales and weekly for Scotland.
      </p>

      <AdSlot unit="In_Content" />

      <h2>The checks every reading passes</h2>
      <p>
        Before any figure is published it has to pass validation. A reading outside
        a plausible range — a wait that can&apos;t be real, or a patient count that
        doesn&apos;t make sense — is rejected rather than shown, so a change to a
        source page that breaks our reader can&apos;t quietly push a nonsense number
        live.
      </p>
      <p>
        Many trust pages also say when their figures were last updated. If that
        time is more than three hours old, the page has stopped refreshing even
        though it still loads, and we don&apos;t republish its figures as live. If
        a source can&apos;t be reached or has gone stale, the department shows no
        live figure: we never show a reading more than two hours old as current,
        and never borrow one site&apos;s figure for another.
      </p>

      <h2>How we turn a percentage into an estimated wait</h2>
      <p>
        Some official releases report the share of patients seen within four hours
        rather than an average wait. Where that&apos;s all that exists, we convert it
        into an approximate average so it can sit alongside the live figures — and we
        flag it as an estimate derived that way. It is a rough indicator of pressure,
        not a measured median.
      </p>

      <h2>What the numbers don&apos;t tell you</h2>
      <ul>
        <li>
          They&apos;re a snapshot. Real queues move minute to minute; a figure can be
          out of date by the time you arrive.
        </li>
        <li>
          Even after allowing for what each trust measures, comparisons between two
          hospitals are a guide, not a precise ranking.
        </li>
        <li>
          Published waits don&apos;t reflect <strong>triage</strong>: patients are
          seen in order of clinical urgency, not arrival, so a serious case is never
          held behind the whole queue.
        </li>
      </ul>

      <h2>Corrections</h2>
      <p>
        If you believe a figure is wrong, tell us and we&apos;ll investigate against
        the source. How we handle mistakes is set out in our{" "}
        <Link href="/editorial-policy">editorial policy</Link>.
      </p>
    </InfoPageShell>
  );
}
