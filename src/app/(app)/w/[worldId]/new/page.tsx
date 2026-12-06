import { redirect } from "next/navigation";
import { Suspense } from "react";

/** Short link for the guided add flow; other features link here with type, name and so on. */
export default function AddRedirect(props: PageProps<"/w/[worldId]/new">) {
  return (
    <Suspense>
      <Go {...props} />
    </Suspense>
  );
}

async function Go({ params, searchParams }: PageProps<"/w/[worldId]/new">): Promise<null> {
  const { worldId } = await params;
  const sp = await searchParams;
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string") q.set(k, v);
  redirect(`/w/${worldId}/lore/new${q.size ? `?${q}` : ""}`);
}
