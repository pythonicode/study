import type { Metadata } from "next";
import { Source_Sans_3, Source_Serif_4 } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const serif = Source_Serif_4({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-source-serif",
});

const sans = Source_Sans_3({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-source-sans",
});

export const metadata: Metadata = {
  title: {
    default: "Running Economy Beyond the Treadmill",
    template: "%s — Running Economy Beyond the Treadmill",
  },
  description:
    "A two-condition lactate study in orienteers. Anthony Riley, University of Gothenburg, and João Magalhães, Örebro University.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable}`}>
      <body>
        <header className="masthead">
          <div className="page">
            <Link href="/" className="masthead-title">
              Running Economy Beyond the Treadmill
            </Link>
            <p className="masthead-sub">
              A two-condition lactate study in orienteers
            </p>
            <nav className="masthead-actions" aria-label="Site">
              <Link href="/">Home</Link>
              <button type="button" disabled>
                Read the Paper
                <span className="badge">Coming soon</span>
              </button>
              <Link href="/playground">Playground</Link>
            </nav>
          </div>
        </header>
        {children}
        <footer className="site-footer">
          <div className="page site-footer-inner">
            <p>Anthony Riley, University of Gothenburg</p>
            <p>João Magalhães, Örebro University</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
