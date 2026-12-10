// Wounds and conditions drawn on a token, centred at 0,0. The TV and the DM's map draw the same
// marks, so the DM sees exactly what the players see (Dec 10 pick: blood instead of HP numbers).

/** Small seeded random so a token's splatter stays put between frames. */
function seeded(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++)
    h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

const DROPS = [0, 3, 6, 10, 14, 16];
const SPLASH = [0, 2, 5, 8, 12, 14];
const TINT = [0, 0.08, 0.2, 0.34, 0.5, 0.62];

/**
 * Graded blood: 1 a few drops, 2 a spatter and a dark wash, 3 a slash, 4 two slashes and a pool
 * starting, 5 (down) dark and lying in a pool. Blood also lands on the floor around the token, so
 * it reads on red foe tokens too. `clip` is the token's circle clip path id.
 */
export function TokenBlood({
  id,
  r,
  level,
  clip,
  layer = "over",
}: {
  id: string;
  r: number;
  level: number;
  clip: string;
  layer?: "under" | "over";
}) {
  if (!level) return null;
  const rnd = seeded(id);
  const spot = (min: number, max: number, size: number) => {
    const a = rnd() * Math.PI * 2;
    const d = r * (min + rnd() * (max - min));
    return {
      x: Math.cos(a) * d,
      y: Math.sin(a) * d,
      s: r * (0.05 + rnd() * size),
    };
  };
  const drops = Array.from({ length: DROPS[level] }, () =>
    spot(0.3, 0.95, 0.06 + level * 0.025),
  );
  const splash = Array.from({ length: SPLASH[level] }, () =>
    spot(1.05, 1.25 + level * 0.06, 0.04 + level * 0.02),
  );
  const slash = (k: number) => {
    const a = rnd() * Math.PI;
    const dx = Math.cos(a) * r * 0.85;
    const dy = Math.sin(a) * r * 0.85;
    const bend = r * (0.2 + rnd() * 0.2) * (k ? -1 : 1);
    return `M ${-dx} ${-dy} Q ${-dy / 3 + bend} ${dx / 3} ${dx} ${dy}`;
  };
  if (layer === "under")
    return (
      <g pointerEvents="none" data-blood-floor={level}>
        {level >= 4 && (
          <ellipse
            cx={0}
            cy={r * 0.5}
            rx={r * (level >= 5 ? 1.35 : 1.1)}
            ry={r * (level >= 5 ? 0.7 : 0.5)}
            fill="#6b0a0a"
            opacity={0.75}
          />
        )}
        {splash.map((p, i) => (
          <circle
            key={`s${i}`}
            cx={p.x}
            cy={p.y}
            r={p.s}
            fill="#7a0a0a"
            stroke="#2b0000"
            strokeWidth={p.s * 0.25}
            opacity={0.9}
          />
        ))}
      </g>
    );
  return (
    <g data-blood={level} pointerEvents="none">
      <g clipPath={`url(#${clip})`}>
        <circle r={r} fill="#200000" opacity={TINT[level]} />
        {drops.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={p.s}
            fill="#4a0000"
            stroke="#c81e1e"
            strokeWidth={p.s * 0.2}
            opacity={0.9}
          />
        ))}
        {level >= 3 && (
          <path
            d={slash(0)}
            fill="none"
            stroke="#2b0000"
            strokeWidth={r * 0.13}
            strokeLinecap="round"
            opacity={0.9}
          />
        )}
        {level >= 4 && (
          <path
            d={slash(1)}
            fill="none"
            stroke="#2b0000"
            strokeWidth={r * 0.11}
            strokeLinecap="round"
            opacity={0.85}
          />
        )}
      </g>
      <circle
        r={r}
        fill="none"
        stroke="#7f1d1d"
        strokeWidth={Math.max(2, r * 0.035 * level)}
        opacity={0.4 + level * 0.1}
      />
    </g>
  );
}

/** Two-letter badge per condition (Exhaustion keeps its level). */
export const conditionTag = (name: string) =>
  name === "Invisible"
    ? "Iv"
    : name === "Incapacitated"
      ? "In"
      : name.slice(0, 2);

/** Condition badges along the top-right of the token, like D&D Beyond Maps' token icons. */
export function TokenConditions({ r, names }: { r: number; names: string[] }) {
  if (!names.length) return null;
  const s = Math.max(10, r * 0.34);
  return (
    <g data-conditions={names.join(",")} pointerEvents="none">
      {names.slice(0, 5).map((n, i) => {
        const a = -Math.PI / 2 + 0.55 * (i + 0.6);
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        return (
          <g key={n} transform={`translate(${x} ${y})`}>
            <title>{n}</title>
            <circle
              r={s}
              fill="#3b2a5c"
              stroke="#fff"
              strokeWidth={Math.max(1.5, s * 0.12)}
            />
            <text
              dy="0.36em"
              textAnchor="middle"
              fontSize={s * 1.05}
              fontWeight={700}
              fill="#fff"
            >
              {conditionTag(n)}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/** The A/B letter of a lettered creature ("Ghoul B" → "B"), so look-alike tokens can be told apart. */
export const tokenLetter = (name: string) => / ([A-Z]{1,2})$/.exec(name)?.[1];

/** Letter badge at the bottom of a token, like D&D Beyond's lettered duplicates. */
export function TokenLetter({ r, name }: { r: number; name: string }) {
  const l = tokenLetter(name);
  if (!l) return null;
  const s = Math.max(10, r * 0.38);
  return (
    <g
      transform={`translate(0 ${r * 0.78})`}
      pointerEvents="none"
      data-letter={l}
    >
      <circle
        r={s}
        fill="#111"
        stroke="#fff"
        strokeWidth={Math.max(1.5, s * 0.12)}
      />
      <text
        dy="0.36em"
        textAnchor="middle"
        fontSize={s * 1.2}
        fontWeight={700}
        fill="#fff"
      >
        {l}
      </text>
    </g>
  );
}
