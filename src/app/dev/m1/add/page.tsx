import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GuidedCreate } from "@/features/create/guided-create";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { C, index, W, worlds } from "../sample";

export const metadata: Metadata = { title: pageTitle("Add preview") };

/** Guided add flow with sample lore. Create and Suggest answer locally. */
export default function Page(props: PageProps<"/dev/m1/add">) {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} area="lore" paletteIndex={index}>
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-6">
        <Suspense>
          <Flow {...props} />
        </Suspense>
      </main>
    </ShellFrame>
  );
}

const cultures = [{ id: "00000000-0000-4000-8000-0000000000c1", name: "Duskport", given: ["Ysolde", "Brann", "Maren", "Tobin", "Isolt", "Corwen", "Elsbet", "Garrow"], family: ["Varn", "Saltwick", "Hale", "Morrow"] }];

async function Flow({ searchParams }: PageProps<"/dev/m1/add">) {
  const sp = await searchParams;
  const type = typeof sp.type === "string" ? sp.type : undefined;
  return <GuidedCreate worldId={W} type={type} campaigns={[{ id: C, name: "Salt and Ash" }]} defaultCampaignId={C} index={index} aiReady preview cultures={cultures} known={{ "npc.role": ["Commoner"] }} />;
}
