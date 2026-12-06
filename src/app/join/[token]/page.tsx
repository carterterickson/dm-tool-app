import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { button } from "@/components/ui/styles";
import { joinCampaign } from "@/features/players/actions";
import { GuestJoin } from "@/features/players/guest-join";
import { JoinForm } from "@/features/players/join-form";
import { googleSignInEnabled, guestJoinEnabled } from "@/lib/auth-options";
import { createClient } from "@/lib/supabase/server";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Join a campaign") };

type Props = PageProps<"/join/[token]">;

export default function JoinPage(props: Props) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-16">
      <Suspense fallback={<p className="text-muted">Checking your invite…</p>}>
        <Join {...props} />
      </Suspense>
    </main>
  );
}

async function Join({ params }: Props) {
  const { token } = await params;
  const supabase = await createClient();
  const [{ data: preview }, { data: auth }] = await Promise.all([
    supabase.rpc("invite_preview", { p_token: token.slice(0, 80) }),
    supabase.auth.getUser(),
  ]);
  const invite = preview?.[0];
  if (!invite?.valid) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">This invite doesn&apos;t work</h1>
        <p className="text-muted">It may have expired or been revoked. Ask your DM for a new link.</p>
      </div>
    );
  }
  const heading = (
    <div className="flex flex-col gap-1">
      <p className="text-sm text-muted">You&apos;re invited to</p>
      <h1 className="text-3xl font-semibold tracking-tight">{invite.campaign_name}</h1>
      <p className="text-muted">in the world of {invite.world_name}</p>
    </div>
  );
  if (!auth.user) {
    return (
      <>
        {heading}
        <p>
          {googleSignInEnabled()
            ? "Sign in with your Google account first. It takes a minute and needs no new password."
            : "Sign in first. It takes a minute and needs no password."}
        </p>
        <Link href={`/login?next=${encodeURIComponent(`/join/${token}`)}`} className={button}>
          Sign in to join
        </Link>
        {guestJoinEnabled() && (
          <>
            <div className="flex items-center gap-3 text-xs text-muted" aria-hidden>
              <span className="h-px flex-1 bg-border" />
              or
              <span className="h-px flex-1 bg-border" />
            </div>
            <GuestJoin token={token} join={joinCampaign} />
          </>
        )}
      </>
    );
  }
  const { data: profile } = await supabase.from("profiles").select("display_name").eq("id", auth.user.id).maybeSingle();
  return (
    <>
      {heading}
      <JoinForm token={token} defaultName={profile?.display_name ?? ""} join={joinCampaign} />
    </>
  );
}
