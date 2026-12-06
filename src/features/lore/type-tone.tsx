import type { CSSProperties } from "react";

/** Which colour family a lore type belongs to. Tokens live in globals.css (--type-*). */
export function typeTone(type: string): "people" | "place" | "group" | "thing" | "monster" | "divine" | "story" {
  if (type === "npc" || type === "pc") return "people";
  if (type === "faction" || type === "church") return "group";
  if (type === "item") return "thing";
  if (type === "creature") return "monster";
  if (type === "deity") return "divine";
  if (["location", "dungeon", "room", "region", "plane", "site", "shop"].includes(type)) return "place";
  return "story";
}

export function toneStyle(type: string): CSSProperties {
  const t = typeTone(type);
  return { color: `var(--type-${t})`, backgroundColor: `var(--type-${t}-soft)` };
}

/** Up to two capitals from the name, skipping a leading "The": "The Tide Guild" → "TG". */
export function initials(name: string) {
  const words = name.replace(/^the\s+/i, "").split(/\s+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

type Tone = ReturnType<typeof typeTone>;

/** A line glyph per colour family, so a page with no picture still shows what it is. */
const toneGlyph: Record<Tone, string> = {
  // Hooded figure
  people: "M12 3c-3.5 0-6 2.8-6 6.5V13c0 1 .5 2 1.5 2.5L6 21h12l-1.5-5.5c1-.5 1.5-1.5 1.5-2.5V9.5C18 5.8 15.5 3 12 3zM9.5 11.5c.8.7 1.6 1 2.5 1s1.7-.3 2.5-1",
  // Tower
  place: "M7 21V9L6 8V4h2v2h2V4h4v2h2V4h2v4l-1 1v12zM10.5 21v-4a1.5 1.5 0 0 1 3 0v4M11 12h2",
  // Banner on a pole
  group: "M6 21V3M6 4h12l-3 4 3 4H6",
  // Cut gem
  thing: "M7 4h10l4 5-9 11L3 9zM3 9h18M9 4l3 5 3-5M12 9v11",
  // Claw marks
  monster: "M7 3c1 6 0 12-3 18M12.5 3c1 6 0 12-3 18M18 3c1 6 0 12-3 18",
  // Sun
  divine: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1",
  // Scroll
  story: "M7 4h11a2 2 0 0 1 0 4h-1v10a2 2 0 0 1-2 2H5a2 2 0 0 1 0-4h1V6a2 2 0 0 1 1-2zM6 16h9M9 9h5M9 12h5",
};

/** A faint background pattern per family: dots, map contours, stripes, lattice, claw rakes, rays, ruled lines. */
function tonePattern(t: Tone): CSSProperties {
  const c = `color-mix(in srgb, var(--type-${t}) 16%, transparent)`;
  switch (t) {
    case "people":
      return { backgroundImage: `radial-gradient(${c} 1.3px, transparent 1.7px)`, backgroundSize: "12px 12px" };
    case "place":
      return { backgroundImage: `repeating-radial-gradient(circle at 75% 115%, transparent 0 9px, ${c} 9px 10.5px)` };
    case "group":
      return { backgroundImage: `repeating-linear-gradient(135deg, ${c} 0 2px, transparent 2px 11px)` };
    case "thing":
      return { backgroundImage: `repeating-linear-gradient(45deg, ${c} 0 1px, transparent 1px 12px), repeating-linear-gradient(-45deg, ${c} 0 1px, transparent 1px 12px)` };
    case "monster":
      return { backgroundImage: `repeating-linear-gradient(70deg, ${c} 0 2px, transparent 2px 14px)` };
    case "divine":
      return { backgroundImage: `repeating-conic-gradient(from 0deg at 50% 115%, ${c} 0 5deg, transparent 5deg 15deg)` };
    default:
      return { backgroundImage: `repeating-linear-gradient(0deg, ${c} 0 1px, transparent 1px 11px)` };
  }
}

/** Colour plus family pattern: the background for any stand-in art (tiles, banners). */
export function toneArtStyle(type: string): CSSProperties {
  return { ...toneStyle(type), ...tonePattern(typeTone(type)) };
}

export function ToneGlyph({ tone, className }: { tone: Tone; className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={toneGlyph[tone]} />
    </svg>
  );
}

/**
 * Stand-in art for an entry with no picture: its type colour, a faint family pattern and,
 * where there is room, the family glyph. Small sizes keep the initials so lists stay scannable.
 */
export function EntityTile({ type, name, size = "md", className = "" }: { type: string; name: string; size?: "sm" | "md" | "lg" | "card"; className?: string }) {
  const tone = typeTone(type);
  const style = toneArtStyle(type);
  if (size === "lg") {
    return (
      <span aria-hidden style={style} data-tone={tone} className={`flex size-full shrink-0 flex-col items-center justify-center gap-2 rounded-lg ${className}`}>
        <ToneGlyph tone={tone} className="size-1/3 max-h-28 min-h-12 opacity-80" />
        <span className="font-display text-2xl font-semibold tracking-tight">{initials(name)}</span>
      </span>
    );
  }
  if (size === "card") {
    return (
      <span aria-hidden style={style} data-tone={tone} className={`grid size-11 shrink-0 place-items-center rounded-lg text-base font-semibold tracking-tight sm:h-24 sm:w-full sm:rounded-none ${className}`}>
        <span className="sm:hidden">{initials(name)}</span>
        <ToneGlyph tone={tone} className="hidden size-11 opacity-75 sm:block" />
      </span>
    );
  }
  const box = size === "md" ? "size-11 text-base" : "size-8 text-xs";
  return (
    <span aria-hidden style={style} data-tone={tone} className={`grid shrink-0 place-items-center rounded-lg font-semibold tracking-tight ${box} ${className}`}>
      {initials(name)}
    </span>
  );
}
