import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { aiOverview } from "@/features/ai/client";
import { AI_FEATURES, budgetState, type AiFeature } from "@/features/ai/config";
import { AiSettingsForm } from "@/features/ai/settings-form";
import { keyHint, readLocalKey } from "@/features/ai/local-key";
import { LocalAiKeyForm } from "@/features/ai/local-key-form";
import { LOCAL_MODE } from "@/lib/local-mode";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("AI") };

export default function AiPage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Ai />
    </Suspense>
  );
}

const money = (n: number) => `$${n.toFixed(2)}`;

async function Ai() {
  const o = await aiOverview();
  const state = budgetState(o.spent, o.limit);
  const pct = Math.min(100, Math.round((o.spent / o.limit) * 100));
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6">
      <div>
        <p className="eyebrow">Settings</p>
        <h1 className="text-2xl font-semibold tracking-tight">AI assistant</h1>
        <p className="text-sm text-muted">
          AI answers questions from your notes, drafts options and recaps. It never changes your lore: every draft waits in Approvals for you.
        </p>
      </div>

      <section aria-labelledby="ai-status" className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
        <h2 id="ai-status" className="eyebrow">Status</h2>
        {o.status.on ? (
          <p className="text-lg font-semibold" data-testid="ai-status">On · {o.status.model}</p>
        ) : (
          <>
            <p className="text-lg font-semibold" data-testid="ai-status">{o.status.reason === "no-key" ? "Off · not set up" : "Off · switched off on the server"}</p>
            {o.status.reason === "no-key" && LOCAL_MODE && <p className="text-sm">Paste your Anthropic API key below to turn AI on.</p>}
            {o.status.reason === "no-key" && !LOCAL_MODE && (
              <ol className="list-decimal space-y-1 pl-5 text-sm">
                <li>Make an API key at console.anthropic.com (Settings, API keys) and add a few dollars of credit.</li>
                <li>In Vercel, open the dm-tool project, then Settings, Environment Variables.</li>
                <li>Add <code className="font-mono">ANTHROPIC_API_KEY</code> with the key, for Production. Then redeploy.</li>
              </ol>
            )}
          </>
        )}
      </section>

      {LOCAL_MODE && (
        <section aria-labelledby="ai-key" className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
          <h2 id="ai-key" className="eyebrow">Your API key</h2>
          <LocalAiKeyForm hint={keyHint(readLocalKey())} />
        </section>
      )}

      <section aria-labelledby="ai-meter" className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
        <h2 id="ai-meter" className="eyebrow">This month</h2>
        {o.meter ? (
          <>
            <p className="text-2xl font-semibold tabular-nums" data-testid="ai-spent">
              {money(o.spent)} <span className="text-base font-normal text-muted">of {money(o.limit)} · {o.calls} requests</span>
            </p>
            <div className="h-2 overflow-hidden rounded bg-surface-2" role="meter" aria-valuemin={0} aria-valuemax={o.limit} aria-valuenow={o.spent} aria-label="AI spending this month">
              <div className={`h-full ${state === "ok" ? "bg-accent" : state === "warn" ? "bg-warn" : "bg-bad"}`} style={{ width: `${pct}%` }} />
            </div>
            {state === "warn" && <p className="text-sm text-warn">Over 80% of this month&apos;s limit.</p>}
            {state === "stop" && <p className="text-sm text-bad">Limit reached. AI is paused until next month, or raise the limit below.</p>}
            {Object.keys(o.byFeature).length > 0 && (
              <ul className="grid gap-1 text-sm sm:grid-cols-2">
                {Object.entries(o.byFeature).map(([k, v]) => (
                  <li key={k} className="flex justify-between gap-2 border-b border-border py-1">
                    <span>{AI_FEATURES[k as AiFeature] ?? k}</span>
                    <span className="tabular-nums text-muted">{v.calls} · {money(v.cost)}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <p className="text-sm text-muted">The meter needs the AI database update. Until then AI still works, capped at {money(o.status.cap)} a month by the server.</p>
        )}
      </section>

      <section aria-labelledby="ai-switches" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
        <h2 id="ai-switches" className="eyebrow">Switches</h2>
        <AiSettingsForm off={o.off} myLimit={o.myLimit} cap={o.status.cap} />
      </section>

      <section aria-labelledby="ai-privacy" className="flex flex-col gap-2 text-sm">
        <h2 id="ai-privacy" className="eyebrow">What gets sent</h2>
        <p>
          Only what a request needs: your question plus the matching notes from this campaign, or the entry you are brainstorming on.
          Nothing from your rulebooks. Anthropic doesn&apos;t train its models on API data by default, and keeps it only for a limited time for safety checks.
        </p>
        <p>
          AI pictures: Claude first reads the entry and nearby notes (never DM-only notes) and writes a short description of what to
          paint. Only that description goes to Cloudflare, which paints it with the FLUX.2 model.
        </p>
        <Link href="/privacy#ai" className="text-accent underline">Privacy details</Link>
      </section>
    </main>
  );
}
