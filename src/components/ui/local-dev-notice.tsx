import { LOCAL_MODE } from "@/lib/local-mode";

/**
 * Local app only: marks live-table features (player phones, TV on another device, pitches)
 * as still in development. They stay visible so DMs can see and set them up.
 */
export function LocalDevNotice({ what = "This feature" }: { what?: string }) {
  if (!LOCAL_MODE) return null;
  return (
    <p role="note" className="rounded-lg border border-border bg-surface-2 px-4 py-3 text-sm">
      <span className="font-semibold">Still in development in the local app.</span>{" "}
      {what} needs player phones or a second device to connect, which the local app can&apos;t do yet. You can set it up now; it
      will start working in a later update.
    </p>
  );
}
