// Scene audio links and mood presets (F-09.04). Pure, so it is unit-tested.
// Links play through each service's own embed player. Nothing is downloaded or rehosted.

export type AudioSource =
  | { kind: "youtube"; url: string; embed: string; id: string }
  | { kind: "spotify"; url: string; embed: string }
  | { kind: "tabletopaudio"; url: string; embed?: string; file?: string }
  | { kind: "file"; url: string; file: string }
  | { kind: "link"; url: string };

const safeUrl = (raw: string): URL | null => {
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u : null;
  } catch {
    return null;
  }
};

/** Reads a pasted link and says how to play it. null for anything that isn't a web link. */
export function audioSource(raw: string | undefined): AudioSource | null {
  if (!raw) return null;
  const u = safeUrl(raw);
  if (!u) return null;
  const url = u.toString();
  const host = u.hostname.replace(/^www\.|^m\.|^music\./, "");

  if (host === "youtube.com" || host === "youtu.be" || host === "youtube-nocookie.com") {
    const list = u.searchParams.get("list");
    let id = host === "youtu.be" ? u.pathname.slice(1) : u.searchParams.get("v") ?? "";
    const path = u.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{6,})/);
    if (path) id = path[1];
    id = id.replace(/[^\w-]/g, "");
    if (!id && list) {
      return { kind: "youtube", url, id: list, embed: `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(list)}&autoplay=1&loop=1` };
    }
    if (!id) return { kind: "link", url };
    const loop = list ? `&list=${encodeURIComponent(list)}` : `&playlist=${id}`;
    return { kind: "youtube", url, id, embed: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&loop=1${loop}` };
  }

  if (host === "open.spotify.com") {
    const m = u.pathname.match(/^\/(?:intl-[\w-]+\/)?(playlist|album|track|episode|show|artist)\/([A-Za-z0-9]+)/);
    if (m) return { kind: "spotify", url, embed: `https://open.spotify.com/embed/${m[1]}/${m[2]}` };
    return { kind: "link", url };
  }

  if (host === "tabletopaudio.com") {
    if (/\.mp3$/i.test(u.pathname)) return { kind: "tabletopaudio", url, file: url };
    return { kind: "tabletopaudio", url };
  }

  if (/\.(mp3|ogg|oga|wav|m4a|aac|flac|opus|webm)$/i.test(u.pathname)) return { kind: "file", url, file: url };
  return { kind: "link", url };
}

export const SOURCE_LABEL: Record<AudioSource["kind"], string> = {
  youtube: "YouTube",
  spotify: "Spotify",
  tabletopaudio: "Tabletop Audio",
  file: "Audio file",
  link: "Link",
};

export type MoodRow = { id: string; name: string; fields: Record<string, string> };

export type MoodPreset = { mood: string; sounds: MoodRow[] };

/** Groups saved sounds under their mood (T-09.04.03). Moods with nothing linked still show. */
export function moodPresets(rows: MoodRow[], moods: string[]): MoodPreset[] {
  const out = moods.map((mood) => ({ mood, sounds: rows.filter((r) => (r.fields.mood ?? "") === mood && audioSource(r.fields.url)) }));
  const other = rows.filter((r) => !moods.includes(r.fields.mood ?? "") && audioSource(r.fields.url));
  if (other.length) out.push({ mood: "other", sounds: other });
  return out;
}

const MOOD_WORDS: [string, RegExp][] = [
  ["combat", /\b(fight|battle|ambush|combat|attack|initiative)\b/i],
  ["boss", /\b(boss|lich|dragon|showdown|final)\b/i],
  ["tavern", /\b(tavern|inn|pub|feast|bar)\b/i],
  ["dungeon", /\b(dungeon|crypt|tomb|cave|sewer|ruin)\b/i],
  ["tense", /\b(chase|sneak|stealth|heist|tense|trap)\b/i],
  ["sad", /\b(funeral|grief|death|mourn|farewell)\b/i],
  ["travel", /\b(road|travel|journey|ship|sail|wilderness|forest)\b/i],
  ["town", /\b(market|town|city|village|street)\b/i],
];

/** Picks a mood for a scene: an explicit #mood tag wins, else keywords in its text. */
export function moodForScene(text: string, moods: string[]): string | null {
  const tag = text.match(/#([a-z]+)/i)?.[1]?.toLowerCase();
  if (tag && moods.includes(tag)) return tag;
  for (const [mood, re] of MOOD_WORDS) if (moods.includes(mood) && re.test(text)) return mood;
  return null;
}

/** Event name the cockpit can fire to switch music, e.g. when initiative starts (T-09.04.04). */
export const MOOD_EVENT = "dmtool:mood";

export function requestMood(mood: string) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(MOOD_EVENT, { detail: { mood } }));
}
