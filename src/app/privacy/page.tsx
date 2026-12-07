import type { Metadata } from "next";
import Link from "next/link";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Privacy") };

// Plain-language privacy policy. Google sign-in asks for a link to one.
export default function PrivacyPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 px-4 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Privacy</h1>
      <p className="text-muted">Last updated December 6, 2026.</p>
      <p>
        DM Tool is a private app for one tabletop group. It is not sold and has
        no ads.
      </p>
      <h2 className="text-xl font-semibold">What we keep</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          Your email address, and your name and picture if you sign in with
          Google. They identify you in your group.
        </li>
        <li>What you write or upload in the app: campaigns, notes, characters and images.</li>
      </ul>
      <h2 className="text-xl font-semibold">How we use it</h2>
      <p>
        Only to sign you in and run the app. We don&apos;t share or sell it, and
        we don&apos;t track you across other sites.
      </p>
      <h2 className="text-xl font-semibold">Where it lives</h2>
      <p>
        The app runs on Vercel. Data is stored with Supabase. Both keep it on
        their servers on our behalf.
      </p>
      <h2 id="ai" className="text-xl font-semibold">AI features</h2>
      <p>
        If the DM turns AI on, a request sends only what it needs to Anthropic&apos;s
        Claude API: the question or prompt and the matching campaign notes. AI
        features are for the DM only. Anthropic doesn&apos;t train its models on
        API data by default and keeps it only for a limited time for safety
        checks. AI drafts never change the campaign until the DM approves them.
      </p>
      <p>
        For AI pictures, Anthropic first reads the DM&apos;s request, the entry and nearby notes the players could see (never
        DM-only notes) and writes a short description. Only that description goes to Cloudflare Workers AI, which paints it.
      </p>
      <h2 id="local" className="text-xl font-semibold">The app on your own computer</h2>
      <p>
        If you run DM Tool on your own computer, everything you write stays in its data folder on that computer. There is
        no account. AI stays off until you paste your own Anthropic key, and then requests go straight from your computer
        to Anthropic.
      </p>
      <p>
        The Feedback button sends only what you type, the contact you give (if any), the page you were on with its ids
        removed, your screen size, light or dark mode, and the app version. It becomes an issue in a private GitHub repo
        that only the developer reads.
      </p>
      <h2 className="text-xl font-semibold">Deleting your data</h2>
      <p>Ask your DM and your account and everything you added will be deleted.</p>
      <p>
        <Link href="/credits" className="text-accent underline">Credits and license</Link>
      </p>
      <Link href="/" className="text-accent underline">
        Back to DM Tool
      </Link>
    </main>
  );
}
