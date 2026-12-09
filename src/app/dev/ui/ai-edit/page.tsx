import type { Metadata } from "next";
import { pageTitle } from "@/lib/site";
import { AiEditDemo } from "./demo";

export const metadata: Metadata = { title: pageTitle("AI edit preview") };

/** Preview of editable AI suggestions (card #426) with canned AI. */
export default function Page() {
  return <AiEditDemo />;
}
