import Link from "next/link";

/**
 * The world page's "Start a campaign" tile. It opens Start a campaign (Stage 9): housekeeping,
 * then Just me or With my players. The same choice sits in the campaign switcher at the top.
 */
export function AddCampaignTile({ worldId }: { worldId: string }) {
  return (
    <Link
      href={`/w/${worldId}/start`}
      className="flex h-full min-h-24 w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border p-4 font-semibold text-muted transition-colors hover:border-accent hover:bg-surface-2 hover:text-accent"
    >
      <span aria-hidden className="text-xl leading-none">
        +
      </span>{" "}
      Start a campaign
    </Link>
  );
}
