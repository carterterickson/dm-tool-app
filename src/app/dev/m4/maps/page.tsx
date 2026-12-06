import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MapGallery } from "@/features/maps/map-gallery";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { C, index, W, worlds } from "../../m1/sample";

export const metadata: Metadata = { title: pageTitle("Maps preview") };

const WM = "/dev/sample-worldmap.svg";
const BM = "/dev/sample-battlemap.svg";
const maps = [
  { id: "world", name: "Aldmere, the known world", kind: "world", tags: ["continent"], thumbUrl: WM, parentId: null },
  { id: "coast", name: "The Shattered Coast", kind: "world", tags: ["coast", "region"], thumbUrl: WM, parentId: "world" },
  { id: "greywood", name: "Greywood", kind: "world", tags: ["forest"], thumbUrl: null, parentId: "world" },
  { id: "saltmere", name: "Saltmere town", kind: "world", tags: ["town"], thumbUrl: WM, parentId: "coast" },
  { id: "duskport", name: "Duskport", kind: "world", tags: ["port"], thumbUrl: WM, parentId: "coast" },
  { id: "eel", name: "Drowned Eel taproom", kind: "battle", tags: ["tavern"], thumbUrl: BM, parentId: "saltmere" },
  { id: "mill", name: "Mill cellars", kind: "battle", tags: ["dungeon", "cellar"], thumbUrl: BM, parentId: "saltmere" },
  { id: "ambush", name: "Salt road ambush", kind: "battle", tags: ["forest", "road"], thumbUrl: null, parentId: null },
];

export default function Page({ searchParams }: PageProps<"/dev/m4/maps">) {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="maps" paletteIndex={index}>
      <Suspense>
        <Gallery searchParams={searchParams} />
      </Suspense>
    </ShellFrame>
  );
}

async function Gallery({ searchParams }: Pick<PageProps<"/dev/m4/maps">, "searchParams">) {
  const sp = await searchParams;
  return (
    <MapGallery
      maps={maps}
      focus={typeof sp.in === "string" ? sp.in : undefined}
      basePath="/dev/m4"
      galleryPath="/dev/m4/maps"
      assetsHref="/dev/m4/assets"
    />
  );
}
