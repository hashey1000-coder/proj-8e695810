/**
 * What a trust's live figure actually measures. Trusts don't publish the
 * same thing: some give the longest wait any patient currently faces, some a
 * typical (average or median) wait, one an average time in the department.
 * Showing them all as one "wait" and scoring them on one scale made
 * hospitals that publish their worst case look busier than ones that publish
 * an average, so every figure carries its measure and is scored against
 * thresholds that suit it.
 */
export type WaitMetric = "longest" | "typical" | "time-in-dept" | "published";

interface MetricInfo {
  /** Label shown next to the figure. */
  label: string;
  /** Lower-case form for use mid-sentence. */
  phrase: string;
  /** Compact form for tight rows and tables. */
  short: string;
  /** Minutes at which the figure counts as Steady / Busy. */
  steadyAt: number;
  busyAt: number;
}

export const METRICS: Record<WaitMetric, MetricInfo> = {
  // Worst case right now: judged against the 4-hour standard.
  longest: { label: "Longest wait to be seen", phrase: "longest wait to be seen", short: "longest wait", steadyAt: 120, busyAt: 240 },
  // Average/median wait to be seen: judged against the NHS 1-hour
  // time-to-treatment indicator — Steady past 1 hour, Busy past 2.
  typical: { label: "Typical wait to be seen", phrase: "typical wait to be seen", short: "typical wait", steadyAt: 60, busyAt: 120 },
  // Whole stay, arrival to leaving: the 4-hour standard measures exactly this.
  "time-in-dept": { label: "Average time in department", phrase: "average time in the department", short: "time in dept", steadyAt: 120, busyAt: 240 },
  // The trust publishes a wait without saying which kind.
  published: { label: "Current wait", phrase: "current wait", short: "current wait", steadyAt: 120, busyAt: 240 },
};

/** The phrase with its article: "a longest wait to be seen", "an average time in the department". */
export function withArticle(phrase: string): string {
  return `${/^[aeiou]/i.test(phrase) ? "an" : "a"} ${phrase}`;
}

/**
 * Which peers a department is fairly compared with: same measure and same
 * kind of department (an A&E against A&Es, not against minor injury units,
 * whose waits are naturally far shorter).
 */
export function peerKey(metric: string | null | undefined, type: string): string {
  return `${metricOf(metric)}:${type === "AE" ? "ae" : "minor"}`;
}

export function metricOf(value: string | null | undefined): WaitMetric {
  return value && value in METRICS ? (value as WaitMetric) : "published";
}

/**
 * A figure rescaled onto the longest-wait scale (Busy at 240), so hospitals
 * publishing different measures can be ranked against each other fairly:
 * a 100-minute typical wait ranks alongside a 200-minute longest wait.
 */
export function comparableWait(minutes: number, metric: string | null | undefined): number {
  return Math.round((minutes * 240) / METRICS[metricOf(metric)].busyAt);
}
