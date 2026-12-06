import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/features/worlds/data";

/** Home-screen shortcut target: jumps to the last world's inbox (T-01.08.05). */
export default function CapturePage() {
  return (
    <Suspense fallback={null}>
      <Capture />
    </Suspense>
  );
}

async function Capture(): Promise<null> {
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from("profiles").select("default_world_id").eq("id", user.id).maybeSingle();
  redirect(data?.default_world_id ? `/w/${data.default_world_id}/inbox` : "/worlds");
}
