import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ShellFrame } from "@/features/shell/app-shell";
import { SECTION_TYPES } from "@/features/worldbuilding/data-types";
import { isSection, WorldbuildingSection } from "@/features/worldbuilding/views/section";
import { pageTitle } from "@/lib/site";
import { RULE_TYPE, worldGaps } from "@/features/worldbuilding/buddy";
import { C, index, W, worlds } from "../../m1/sample";
import { m6Links, m6Rows, m6Sessions, m6Upcoming } from "../sample";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Worldbuilding preview") };

type Props = PageProps<"/dev/m6/[[...section]]">;

export default function Page(props: Props) {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Preview {...props} />
    </Suspense>
  );
}

async function Preview({ params, searchParams }: Props) {
  const { section: parts } = await params;
  const sp = await searchParams;
  const section = parts?.[0] ?? "";
  if (!isSection(section)) notFound();
  const types = SECTION_TYPES[section];
  const gaps = section === "" ? worldGaps({ rows: m6Rows, links: m6Links, upcoming: new Set(m6Upcoming), rules: m6Rows.filter((r) => r.type === RULE_TYPE), dupCount: 1, inboxCount: 3, base: "/dev/m6", worldBase: `/w/${W}` }) : [];
  return (
    <ShellFrame worlds={worlds} worldId={W} area={section === "" || section === "rules" ? "workshop" : "lore"} paletteIndex={index}>
      <WorldbuildingSection
        worldId={W}
        section={section}
        rows={types.length ? m6Rows.filter((r) => types.includes(r.type)) : m6Rows}
        sessions={m6Sessions}
        links={m6Links}
        upcoming={m6Upcoming}
        month={typeof sp.m === "string" ? sp.m : undefined}
        zoom={typeof sp.zoom === "string" ? sp.zoom : undefined}
        about={typeof sp.about === "string" ? sp.about : undefined}
        campaigns={worlds[0].campaigns}
        campaignId={C}
        domain={typeof sp.domain === "string" ? sp.domain : undefined}
        preview
        base="/dev/m6"
        gaps={gaps}
        ai={{ ready: false, why: "AI is off in this preview." }}
      />
    </ShellFrame>
  );
}
