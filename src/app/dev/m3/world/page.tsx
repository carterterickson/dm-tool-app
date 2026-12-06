import type { Metadata } from "next";
import { pageTitle } from "@/lib/site";
import { M3Preview } from "../preview";

export const metadata: Metadata = { title: pageTitle("M3 preview: world") };

export default function Page() {
  return <M3Preview view="world" />;
}
