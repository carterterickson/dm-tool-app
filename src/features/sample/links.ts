// Short links into the DM's own sample world, for review steps: /sample/c/scenes,
// /sample/s/4/run, /sample/e/old-pell, /sample/play/recaps. The sample world's ids change on
// every reset, so the link names the place and the server finds today's ids. Pure, unit-tested.

export type SampleIds = {
  worldId: string;
  campaignId: string;
  sessions: { id: string; number: number }[];
  entities: { id: string; name: string }[];
  maps: { id: string; name: string }[];
};

export const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** The app path a /sample link points to, or null when the thing isn't in the sample world. */
export function samplePath(parts: string[], ids: SampleIds): string | null {
  const [head, ...rest] = parts.map((p) => decodeURIComponent(p));
  const w = `/w/${ids.worldId}`;
  const c = `${w}/c/${ids.campaignId}`;
  const tail = (r: string[]) => (r.length ? `/${r.join("/")}` : "");
  switch (head) {
    case undefined:
      return c;
    case "w":
      return w + tail(rest);
    case "c":
      return c + tail(rest);
    case "play":
      return `/play/${ids.campaignId}${tail(rest)}`;
    case "s": {
      const s = ids.sessions.find((x) => String(x.number) === rest[0]);
      return s ? `${c}/s/${s.id}${tail(rest.slice(1))}` : null;
    }
    case "e": {
      const e = ids.entities.find((x) => slug(x.name) === slug(rest[0] ?? ""));
      return e ? `${w}/lore/${e.id}${tail(rest.slice(1))}` : null;
    }
    case "map": {
      const m = ids.maps.find((x) => slug(x.name) === slug(rest[0] ?? ""));
      return m ? `${w}/maps/${m.id}` : null;
    }
    default:
      return null;
  }
}

/** "Sample: session 4 / run" for /sample/s/4/run, for review buttons. */
export function sampleLabel(path: string): string {
  const parts = path.split(/[?#]/)[0].split("/").filter(Boolean).slice(1).map((p) => decodeURIComponent(p));
  const words: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p === "w" || p === "c") continue;
    if (p === "s" || p === "map" || p === "e") {
      const next = (parts[++i] ?? "").replace(/-/g, " ");
      words.push(p === "s" ? `session ${next}` : next);
    } else words.push(p === "play" ? "player" : p.replace(/-/g, " "));
  }
  return `Sample: ${words.join(" / ") || (parts[0] === "w" ? "world" : "campaign")}`;
}
