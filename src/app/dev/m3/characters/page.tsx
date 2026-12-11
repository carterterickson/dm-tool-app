import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitle } from "@/lib/site";
import { M3Preview } from "../preview";

export const metadata: Metadata = { title: pageTitle("M3 preview: characters") };

export default function Page(props: PageProps<"/dev/m3/characters">) {
  return (
    <Suspense>
      <Body {...props} />
    </Suspense>
  );
}

async function Body({ searchParams }: PageProps<"/dev/m3/characters">) {
  const sp = await searchParams;
  return <M3Preview view="characters" pick={typeof sp.pc === "string" ? sp.pc : undefined} />;
}
