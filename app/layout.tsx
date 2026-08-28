import type { Metadata } from "next";
import { IBM_Plex_Sans, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

/**
 * IBM Plex, both roles. It was drawn for technical and operational interfaces,
 * which is what this is — the sans stays humanist and calm at 13-14px, and the
 * mono supplies true tabular figures so percentages don't jitter as they update.
 * One family across text and data keeps the page quiet.
 */
const plexSans = IBM_Plex_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Misconnect — will you make your connection?",
  description:
    "Enter your itinerary and see how often the first flight arrives late enough to miss the next one, from 24 million real US flights.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${plexSans.variable} ${plexMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
