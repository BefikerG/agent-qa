import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import { Fraunces, IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import "./globals.css";

const display = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["500", "600", "700"]
});

const sans = IBM_Plex_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["400", "500", "600"]
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  weight: ["400", "500"]
});

export const metadata: Metadata = {
  title: "Agent QA",
  description:
    "Evidence-first evaluation cockpit comparing Browser and WebMCP agents on commerce tasks."
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const bodyStyle = {
    ["--display" as string]: "var(--font-display), Georgia, serif",
    ["--sans" as string]: "var(--font-sans), 'Segoe UI', sans-serif",
    ["--mono" as string]: "var(--font-mono), ui-monospace, monospace"
  } as CSSProperties;

  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <body style={bodyStyle}>{children}</body>
    </html>
  );
}
