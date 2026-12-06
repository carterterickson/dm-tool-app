import { notFound } from "next/navigation";
import type { ReactNode } from "react";

/**
 * The /dev mock pages are for building, previews and the e2e tests, not the live site
 * (navigation audit, Dec 4, fix 14). Most pages already checked this one by one;
 * 16 didn't, so the check lives here for all of them.
 */
export default function DevLayout({ children }: { children: ReactNode }) {
  if (process.env.VERCEL_ENV === "production") notFound();
  return children;
}
