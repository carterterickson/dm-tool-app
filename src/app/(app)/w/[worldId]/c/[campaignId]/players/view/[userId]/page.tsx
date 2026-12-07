import { redirect } from "next/navigation";

type Props = PageProps<"/w/[worldId]/c/[campaignId]/players/view/[userId]">;

/** Old "View as player" links (home + wiki only) now open the full read-only preview of the portal. */
export default async function Page({ params }: Props) {
  const { campaignId, userId } = await params;
  redirect(`/play/${campaignId}/preview?as=${userId}`);
}
