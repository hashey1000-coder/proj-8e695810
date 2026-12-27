import { METRICS, metricOf } from "./wait-metric";
export function generateId(): string {
  return crypto.randomUUID();
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/['']/g, "")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function haversineDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function formatWaitTime(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (mins === 0) return `${hrs} hr`;
  return `${hrs} hr ${mins} min`;
}

export function waitSeverity(
  minutes: number | null,
  metric?: string | null
): "short" | "moderate" | "long" | "unknown" {
  if (minutes === null) return "unknown";
  // Thresholds depend on what the figure measures (see wait-metric.ts): a
  // longest wait or time in department is Quiet under 2h and Busy over 4h,
  // a typical wait to be seen is Quiet under 1h and Busy over 2h. The upper
  // threshold itself counts as Steady so labels match the published legend.
  const { steadyAt, busyAt } = METRICS[metricOf(metric)];
  if (minutes < steadyAt) return "short";
  if (minutes <= busyAt) return "moderate";
  return "long";
}

/**
 * The figure as the trust published it: a band ("Over 6 hr") or range
 * ("2 hr 30 min – 3 hr") when that's all the trust gives, so we never show
 * false precision, otherwise the exact time.
 */
export function formatWaitDisplay(minutes: number, label?: string | null): string {
  // A published 0 means nobody is waiting; "0 min" reads like a broken feed.
  return label || (minutes === 0 ? "No queue" : formatWaitTime(minutes));
}

/** Human label shown in status pills across the site. */
export function severityLabel(severity: string): string {
  switch (severity) {
    case "short":
      return "Quiet";
    case "moderate":
      return "Steady";
    case "long":
      return "Busy";
    default:
      return "No data";
  }
}

/** Full pill styling: label chip with tinted background. */
export function severityPill(severity: string): string {
  switch (severity) {
    case "short":
      return "text-emerald-800 bg-emerald-100";
    case "moderate":
      return "text-amber-800 bg-amber-100";
    case "long":
      return "text-rose-800 bg-rose-100";
    default:
      return "text-stone-500 bg-stone-100";
  }
}

export function severityColor(severity: string): string {
  switch (severity) {
    case "short":
      return "text-emerald-700 bg-emerald-50 border-emerald-200";
    case "moderate":
      return "text-amber-700 bg-amber-50 border-amber-200";
    case "long":
      return "text-rose-700 bg-rose-50 border-rose-200";
    default:
      return "text-stone-500 bg-stone-50 border-stone-200";
  }
}

export function severityDotColor(severity: string): string {
  switch (severity) {
    case "short":
      return "bg-emerald-500";
    case "moderate":
      return "bg-amber-500";
    case "long":
      return "bg-rose-500";
    default:
      return "bg-stone-400";
  }
}
