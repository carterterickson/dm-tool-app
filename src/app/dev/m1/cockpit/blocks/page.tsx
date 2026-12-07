import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { C, index, W, worlds } from "../../sample";
import { CockpitPreview } from "../preview";

export const metadata: Metadata = { title: pageTitle("Run around blocks preview") };

type Props = { searchParams: Promise<{ look?: string }> };

/** Run with tonight's blocks from Prep (Stage 4). ?look=a|b|c switches the block card layout. */
export default function Page(props: Props) {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="run" paletteIndex={index}>
      <Suspense>
        <Preview {...props} />
      </Suspense>
    </ShellFrame>
  );
}

async function Preview({ searchParams }: Props) {
  const { look } = await searchParams;
  return <CockpitPreview withBlocks look={look === "b" || look === "c" ? look : "a"} empty />;
}
