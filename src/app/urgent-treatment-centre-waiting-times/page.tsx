import type { Metadata } from "next";
import { QuickestNow } from "@/components/QuickestNow";

export const metadata: Metadata = {
  title: "Quickest Urgent Treatment Centre Right Now — UTC Waiting Times Ranked",
  description:
    "Every NHS urgent treatment centre with a live queue, ranked shortest wait first and refreshed every 30 minutes. Plus opening hours for UTCs that don't publish a live figure.",
  alternates: { canonical: "/urgent-treatment-centre-waiting-times/" },
};

export default function Page() {
  return (
    <QuickestNow
      type="UTC"
      title="Urgent treatment centre waits, ranked"
      lede="Which UTC can see you soonest? Every urgent treatment centre that publishes a live queue, shortest first — useful when your problem is urgent but not an emergency."
      guideLinks={[
        { href: "/guides/ae-vs-urgent-care/", label: "A&E or urgent care?" },
        { href: "/guides/using-nhs-111/", label: "Using NHS 111" },
        { href: "/guides/overnight-and-weekend-care/", label: "Overnight and weekend care" },
      ]}
      faqs={[
        {
          q: "Why is the UTC queue usually shorter than A&E's?",
          a: "A&E has to treat the sickest patients first, so anyone with a minor problem keeps getting pushed back. A UTC only takes urgent but non-life-threatening cases, so the queue moves more evenly.",
        },
        {
          q: "Can a UTC X-ray a suspected broken bone?",
          a: "Many can, but not all, and X-ray rooms often close before the UTC does. If you think something is broken, check the unit's page or call 111 before you set off.",
        },
        {
          q: "What does the wait figure mean?",
          a: "It is whatever the trust publishes — usually the expected time to be seen, sometimes a band such as \"under 1 hour\". Each trust measures it slightly differently, so treat it as a guide to how busy the unit is.",
        },
        {
          q: "What if the nearest UTC has no live figure?",
          a: "It's listed in the table with its opening hours. Not publishing a figure doesn't mean it's busy — the trust simply doesn't share one.",
        },
      ]}
    />
  );
}
