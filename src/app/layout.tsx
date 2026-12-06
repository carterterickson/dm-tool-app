import type { Metadata, Viewport } from "next";
import { Figtree, IBM_Plex_Mono, Literata } from "next/font/google";
import { Suspense } from "react";
import { NoteGate } from "@/features/review/note-gate";
import "./globals.css";

/* Codex look (Carter, Dec 3): Figtree for reading, Literata for titles, Plex Mono only for numbers and keys. */
const figtree = Figtree({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-figtree",
  display: "swap",
});

const literata = Literata({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-literata",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "DM Tool",
  description: "Prep, run and remember your campaigns in one place.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f1e6" },
    { media: "(prefers-color-scheme: dark)", color: "#17130e" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${figtree.variable} ${literata.variable} ${plexMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-sans">
        {children}
        {/* Carter's note box and Review link; renders nothing for anyone else. */}
        <Suspense fallback={null}>
          <NoteGate />
        </Suspense>
      </body>
    </html>
  );
}
