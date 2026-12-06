import type { Metadata } from "next";
import { Tv } from "@/features/display/tv";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Player display") };

/** The TV (F-08.05). Open from the cockpit or a map, then cast this tab or drag it to the TV. */
export default function TvPage() {
  return <Tv />;
}
