import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import type { Database } from "@/lib/supabase/types";

/** Daily Vercel cron: one tiny query so free Supabase never pauses the project. */
export async function GET() {
  const supabase = createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false } },
  );
  const { data, error } = await supabase.rpc("keepalive");
  if (error)
    return NextResponse.json(
      { ok: false, error: error.message },
      { status: 502 },
    );
  return NextResponse.json({ ok: data === 1, at: new Date().toISOString() });
}
