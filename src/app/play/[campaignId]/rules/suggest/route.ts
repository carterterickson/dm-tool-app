import { NextResponse, type NextRequest } from "next/server";
import { KIND_LABEL } from "@/features/compendium/entry";
import { playerCampaign } from "@/features/players/data";
import { readRuleKind, searchRules } from "@/features/players/rules";
import type { CompendiumKind } from "@/lib/supabase/types";

/** Suggestions under the rules search box, as the player types (Carter's note #480). */
export async function GET(
  req: NextRequest,
  ctx: RouteContext<"/play/[campaignId]/rules/suggest">,
) {
  const { campaignId } = await ctx.params;
  const campaign = await playerCampaign(campaignId).catch(() => null);
  if (!campaign) return NextResponse.json({ hits: [] }, { status: 404 });
  const sp = req.nextUrl.searchParams;
  const q = (sp.get("q") ?? "").slice(0, 60);
  const hits = await searchRules(q, readRuleKind(sp.get("kind")), 8);
  return NextResponse.json(
    {
      hits: hits.map((h) => ({
        id: h.id,
        name: h.name,
        kind: KIND_LABEL[h.kind as CompendiumKind] ?? h.kind,
        summary: h.summary,
      })),
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}
