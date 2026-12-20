import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { ScrollToTop } from "@/components/ScrollToTop";
import { Analytics } from "@/components/Analytics";
import { CookieConsent } from "@/components/CookieConsent";
import { AdNetwork } from "@/components/AdNetwork";
import { AdSlot } from "@/components/Ads";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "A&E Wait Times UK — Live NHS Emergency Queue Tracker",
    template: "%s | AEWaitTimes",
  },
  description:
    "Check the latest A&E waiting times at NHS hospitals across England, Scotland, Wales and Northern Ireland before you set off. Live queue figures where trusts publish them, distance search and 24-hour trends, all in one place.",
  metadataBase: new URL("https://aewaittimes.co.uk"),
  // NOTE: do NOT hardcode title/description here. When set, they pin og/twitter
  // titles to the homepage value on every sub-page. Left unset, Next derives
  // og:title / twitter:title from each page's own `title`, and the descriptions
  // from each page's `description` — so every page gets a page-specific card.
  openGraph: {
    type: "website",
    locale: "en_GB",
    siteName: "AEWaitTimes",
  },
  twitter: {
    card: "summary_large_image",
  },
  verification: {
    google: "6z8eo9e6eVk_ZLaaUlTjX_aIhi5gNgBfCquKWTcKLv4",
  },
  robots: {
    index: true,
    follow: true,
  },
  // NOTE: no `alternates.canonical` here — a canonical set in the root layout
  // is inherited by every page, pointing them all at "/" and telling search
  // engines the whole site is a duplicate of the homepage. Each page sets its
  // own canonical instead.
};

export const viewport: Viewport = {
  themeColor: "#0f172a",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" data-scroll-behavior="smooth" className={`${manrope.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans bg-stone-50 text-stone-900">
        <Header />
        <main className="flex-1">{children}</main>
        <AdSlot unit="Bottom_BTF" contained />
        <Footer />
        <ScrollToTop />
        <CookieConsent />
        <Analytics />
        <AdNetwork />
      </body>
    </html>
  );
}
