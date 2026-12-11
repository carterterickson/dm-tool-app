import type { Metadata, Viewport } from "next";
import { Figtree, Geist_Mono, Literata } from "next/font/google";
import { Suspense } from "react";
import { NoteGate } from "@/features/review/note-gate";
import "./globals.css";

/* Codex look (Carter, Dec 3): Figtree for reading, Literata for titles, Geist Mono for labels, numbers and keys (Cadence, Dec 11). */
const figtree = Figtree({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-figtree",
  display: "swap",
});

const literata = Literata({
  subsets: ["latin"], // variable font: titles use weight 650 (DESIGN.md)
  variable: "--font-literata",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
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
      className={`${figtree.variable} ${literata.variable} ${geistMono.variable} h-full antialiased`}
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
