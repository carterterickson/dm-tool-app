"use client";


import { Card, CardBody, CardHeader, CardPart } from "@/components/ui/card-parts";
import { AiAdd } from "@/features/story/ai-add";
import { splitOption } from "@/features/ai/setup-suggest-kinds";
import { Badge } from "@/features/story/ui";
import { PuzzleAi } from "@/features/story/ai-spots";
import { EncounterAi } from "@/features/encounters/encounter-ai";

const OPTIONS = [
  "Lamp-oil on Ysolde's gloves — the laundress at the Gull & Anchor, who was paid to burn them",
  "A guild seal pressed into the mill's wax — Harbormaster Venn's strongbox, when the party searches it",
  "Ysolde's courier buys more lamp oil — the market on Tallow Street, the night after the fire",
];

async function fake(input: { ask: { key: string }[] }) {
  await new Promise((r) => setTimeout(r, 150));
  return { ok: true as const, options: { [input.ask[0].key]: OPTIONS } };
}

async function fakeParts(input: { ask: { key: string }[] }) {
  await new Promise((r) => setTimeout(r, 150));
  const text: Record<string, string> = {
    solution: "Ring the three bells low, high, low.",
    hint1: "The dust on the middle bell is thinner.",
    hint2: "The rhyme on the door counts down, then up.",
    hint3: "Old Pell hums it under his breath: dong, ding, dong.",
    fail_forward: "The gate opens, but the bells wake the Salt Choir.",
    why: "Guarding the guild's cargo.",
    terrain: "Rotten pier: boards give way under heavy steps\nTar barrels: burn for 1 minute when lit",
    opening: "The guards hold the far end of the pier and throw tar.",
    twist: "Round 2: the tide comes in and the pier sways.",
    breaks: "When two guards fall, the rest jump into the water.",
    win: "Cut the cargo loose and they stop caring.",
  };
  return { ok: true as const, options: Object.fromEntries(input.ask.map((a) => [a.key, [text[a.key] ?? "Hold the line."]])) };
}

export function AiEditDemo() {
  return (
    <>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight">Mysteries</h1>
        <Card label="Who set the mill fire?" warn>
          <CardHeader title="Who set the mill fire?" type={<Badge>conclusion</Badge>} badges={<Badge tone="warn">2 reachable · 1 found</Badge>} />
          <CardBody>
            <p className="text-xs text-warn">Add 1 more clue, or have a villain act and drop one (proactive clue).</p>
            <CardPart label="Clues">
              <ul className="flex flex-col gap-1 text-sm">
                <li>Lamp-oil boots <span className="text-xs text-muted">· Ysolde&rsquo;s office</span></li>
                <li className="text-muted line-through">Scorched ledger page</li>
              </ul>
            </CardPart>
            <AiAdd
              worldId="w"
              campaignId="c"
              type="clue"
              label="Clue"
              cta="Suggest clues with AI"
              hint=""
              preview
              call={fake as never}
              context={() => ({ kind: "Clue", name: "Who set the mill fire?", summary: "", known: {} })}
              parse={(o) => ({ name: splitOption(o)[0] })}
            />
          </CardBody>
        </Card>
        <Card label="The three bells">
          <CardHeader title="The three bells" type={<Badge>puzzle</Badge>} />
          <CardBody>
            <PuzzleAi worldId="w" campaignId="c" preview call={fakeParts as never} puzzle={{ id: "00000000-0000-4000-8000-000000000001", name: "The three bells", summary: "", fields: { setup: "Three bells over a sealed gate." } }} />
          </CardBody>
        </Card>
        <Card label="Ambush at the pier">
          <CardHeader title="Ambush at the pier" type={<Badge>encounter</Badge>} />
          <CardBody>
            <EncounterAi worldId="w" campaignId="c" preview call={fakeParts as never} encounter={{ id: "e1", name: "Ambush at the pier" }} groups={[{ name: "Bandit", count: 4, libId: null, cr: 0.125, hp: null, ac: null, round: 1, tactics: "" } as never]} partyText="4 level 3" onTactics={() => {}} />
          </CardBody>
        </Card>
      </main>
    </>
  );
}
