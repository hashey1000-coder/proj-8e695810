import type { Metadata } from "next";
import { QuickestNow } from "@/components/QuickestNow";

export const metadata: Metadata = {
  title: "Minor Injuries Unit Waiting Times — Shortest MIU Queue Right Now",
  description:
    "Live minor injuries unit queues ranked shortest first, refreshed every 30 minutes, with opening hours for MIUs that don't publish a live figure. Sprain, cut or burn? Skip the A&E queue.",
  alternates: { canonical: "/minor-injuries-unit-waiting-times/" },
};

export default function Page() {
  return (
    <QuickestNow
      type="MIU"
      title="Minor injuries unit waits, ranked"
      lede="Sprained ankle, deep cut or a minor burn? A minor injuries unit is often the fastest way to be treated. Here is every MIU that publishes a live queue, shortest first."
      guideLinks={[
        { href: "/guides/broken-bones-and-sprains/", label: "Broken bones and sprains" },
        { href: "/guides/burns-and-scalds/", label: "Burns and scalds" },
        { href: "/guides/ae-vs-urgent-care/", label: "A&E or urgent care?" },
      ]}
      faqs={[
        {
          q: "Will a minor injuries unit see me for an illness?",
          a: "Generally not — MIUs are set up for injuries. For a sudden illness, an urgent treatment centre or NHS 111 is the better route.",
        },
        {
          q: "Do minor injuries units close at night?",
          a: "Most do, and some close at weekends. Hours are listed for every unit on this page; outside them, NHS 111 will point you to whatever is open.",
        },
        {
          q: "Can I take a child to a minor injuries unit?",
          a: "Most MIUs treat children, though some have a lower age limit. Check the unit's page or call ahead, especially for babies and toddlers.",
        },
        {
          q: "Where do these queue figures come from?",
          a: "From each NHS trust's own published feed, collected every 30 minutes. We don't estimate or adjust them.",
        },
      ]}
    />
  );
}
