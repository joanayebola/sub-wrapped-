import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Newsreader } from "next/font/google";
import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { appUrl } from "@/lib/site";
import "./globals.css";

// Bricolage Grotesque carries display and UI; Newsreader is the reading face
// for quoted post titles. Both chosen for character (see DESIGN_SYSTEM.md).
const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--nf-display", display: "swap", weight: ["400", "500", "700", "800"] });
const text = Bricolage_Grotesque({ subsets: ["latin"], variable: "--nf-text", display: "swap", weight: ["400", "500", "700"] });
const serif = Newsreader({ subsets: ["latin"], variable: "--nf-serif", display: "swap", weight: ["400"], style: ["normal", "italic"] });

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: { default: "Subwrapped: your Substack year in review", template: "%s | Subwrapped" },
  description: "Turn your public Substack archive into a short, honest year-in-review you can share. Free, no account, no password.",
  openGraph: { siteName: "Subwrapped", type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#f3f5f8",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className={`${display.variable} ${text.variable} ${serif.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
