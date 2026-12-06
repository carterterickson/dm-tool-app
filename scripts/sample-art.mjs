// Draws the sample world's pictures (portraits, places, maps) as SVG and saves them as WebP
// in src/features/sample/art. Run once after changing a picture: node scripts/sample-art.mjs
// The art is made here so the repo holds no third-party images.
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const require = createRequire(createRequire(import.meta.url).resolve("next"));
const sharp = require("sharp");
const OUT = join(import.meta.dirname, "../src/features/sample/art");
mkdirSync(OUT, { recursive: true });

// Small seeded random so every run draws the same pictures.
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

const grain = `<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.08 0"/></filter>`;

/** A bust in silhouette with a rim light. */
function portrait({ bg1, bg2, skin, cloth, rim, head = "bare", extra = "" }) {
  const w = 512, h = 640;
  const heads = {
    bare: `<ellipse cx="256" cy="250" rx="82" ry="100" fill="${skin}"/>`,
    hood: `<ellipse cx="256" cy="258" rx="74" ry="92" fill="${skin}"/><path d="M150 330 Q140 150 256 128 Q372 150 362 330 Q330 230 256 220 Q182 230 150 330Z" fill="${cloth}"/>`,
    hat: `<ellipse cx="256" cy="255" rx="80" ry="98" fill="${skin}"/><ellipse cx="256" cy="178" rx="160" ry="30" fill="${cloth}"/><path d="M186 180 Q190 96 256 92 Q322 96 326 180Z" fill="${cloth}"/>`,
    long: `<path d="M168 260 Q160 140 256 138 Q352 140 344 260 L360 420 L152 420Z" fill="${cloth}" opacity="0.85"/><ellipse cx="256" cy="250" rx="78" ry="98" fill="${skin}"/>`,
    horns: `<ellipse cx="256" cy="252" rx="80" ry="98" fill="${skin}"/><path d="M200 175 Q160 120 190 70 Q196 130 226 160Z M312 175 Q352 120 322 70 Q316 130 286 160Z" fill="${rim}"/>`,
    crown: `<ellipse cx="256" cy="255" rx="80" ry="98" fill="${skin}"/><path d="M190 170 L200 120 L228 150 L256 108 L284 150 L312 120 L322 170Z" fill="#d9b44a"/>`,
    ears: `<ellipse cx="256" cy="255" rx="78" ry="98" fill="${skin}"/><path d="M180 250 L130 190 L190 228Z M332 250 L382 190 L322 228Z" fill="${skin}"/>`,
    beard: `<ellipse cx="256" cy="245" rx="82" ry="98" fill="${skin}"/><path d="M178 270 Q256 420 334 270 Q300 300 256 300 Q212 300 178 270Z" fill="${cloth}" opacity="0.9"/>`,
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs><radialGradient id="bg" cx="50%" cy="35%" r="75%"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></radialGradient>
  <radialGradient id="vig" cx="50%" cy="45%" r="70%"><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.55"/></radialGradient>${grain}</defs>
  <rect width="${w}" height="${h}" fill="url(#bg)"/>
  <path d="M60 ${h} Q70 450 256 430 Q442 450 452 ${h}Z" fill="${cloth}"/>
  <rect x="226" y="320" width="60" height="120" fill="${skin}"/>
  ${heads[head]}
  <path d="M60 ${h} Q70 450 256 430 Q442 450 452 ${h}" fill="none" stroke="${rim}" stroke-width="5" opacity="0.6"/>
  ${extra}
  <rect width="${w}" height="${h}" fill="url(#vig)"/><rect width="${w}" height="${h}" filter="url(#grain)"/>
</svg>`;
}

/** Layered landscape: sky, far hills, sea, a landmark. */
function place({ sky1, sky2, far, near, sea, landmark, seed }) {
  const w = 960, h = 600, r = rng(seed);
  const ridge = (y, amp) => {
    let d = `M0 ${h} L0 ${y}`;
    for (let x = 0; x <= w; x += 40) d += ` L${x} ${y + (r() - 0.5) * amp}`;
    return d + ` L${w} ${h}Z`;
  };
  const stars = Array.from({ length: 40 }, () => `<circle cx="${r() * w}" cy="${r() * 220}" r="${r() * 1.6}" fill="#fff" opacity="${0.3 + r() * 0.6}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky1}"/><stop offset="1" stop-color="${sky2}"/></linearGradient>${grain}</defs>
  <rect width="${w}" height="${h}" fill="url(#sky)"/>${stars}
  <path d="${ridge(300, 60)}" fill="${far}"/>
  ${sea ? `<rect y="380" width="${w}" height="${h - 380}" fill="${sea}"/>${Array.from({ length: 18 }, () => `<rect x="${r() * w}" y="${390 + r() * 200}" width="${30 + r() * 80}" height="2" fill="#fff" opacity="0.15"/>`).join("")}` : ""}
  ${landmark}
  <path d="${ridge(470, 50)}" fill="${near}"/>
  <rect width="${w}" height="${h}" filter="url(#grain)"/>
</svg>`;
}

function icon({ bg1, bg2, body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs><radialGradient id="bg" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></radialGradient>${grain}</defs>
  <rect width="512" height="512" fill="url(#bg)"/>${body}<rect width="512" height="512" filter="url(#grain)"/></svg>`;
}

/** Parchment world map: an island coast from noise, forests, hills, rivers. No labels: pins name places. */
function worldMap() {
  const w = 1600, h = 1100, r = rng(7);
  const blob = (cx, cy, rad, n, jag) => {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rr = rad * (1 + (r() - 0.5) * jag);
      pts.push([cx + Math.cos(a) * rr * 1.35, cy + Math.sin(a) * rr]);
    }
    return "M" + pts.map((p) => p.map((v) => v.toFixed(1)).join(" ")).join(" L") + "Z";
  };
  const trees = Array.from({ length: 90 }, () => {
    const x = 380 + r() * 380, y = 330 + r() * 260;
    return `<path d="M${x} ${y} l8 18 h-16z" fill="#4f6b43" opacity="0.8"/>`;
  }).join("");
  const hills = Array.from({ length: 22 }, () => {
    const x = 900 + r() * 330, y = 300 + r() * 220;
    return `<path d="M${x} ${y} q14 -22 28 0" fill="none" stroke="#7a5d3a" stroke-width="3"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs><radialGradient id="p" cx="50%" cy="50%" r="75%"><stop offset="0" stop-color="#efe0bd"/><stop offset="1" stop-color="#c9b083"/></radialGradient>
  <filter id="rough"><feTurbulence baseFrequency="0.02" numOctaves="3" seed="3"/><feDisplacementMap in="SourceGraphic" scale="28"/></filter>${grain}</defs>
  <rect width="${w}" height="${h}" fill="#9fb8b9"/>
  ${Array.from({ length: 30 }, (_, i) => `<path d="M0 ${40 + i * 36} q400 ${(r() - 0.5) * 30} 800 0 t800 0" fill="none" stroke="#fff" opacity="0.08"/>`).join("")}
  <g filter="url(#rough)">
    <path d="${blob(800, 520, 380, 48, 0.35)}" fill="url(#p)" stroke="#5b4630" stroke-width="4"/>
    <path d="${blob(1330, 230, 90, 20, 0.4)}" fill="url(#p)" stroke="#5b4630" stroke-width="4"/>
    <path d="${blob(300, 880, 70, 18, 0.4)}" fill="url(#p)" stroke="#5b4630" stroke-width="4"/>
    <path d="${blob(560, 700, 120, 24, 0.3)}" fill="#a9b28a" opacity="0.55"/>
  </g>
  ${trees}${hills}
  <path d="M1050 380 C980 470 900 520 860 640 S760 820 700 860" fill="none" stroke="#6f9db0" stroke-width="6"/>
  <path d="M760 300 C720 360 700 420 640 470" fill="none" stroke="#6f9db0" stroke-width="4"/>
  <g transform="translate(1440 960)" fill="none" stroke="#5b4630" stroke-width="3"><circle r="60"/><path d="M0 -80 L10 0 L0 80 L-10 0Z M-80 0 L0 10 L80 0 L0 -10Z" fill="#5b4630" opacity="0.6"/></g>
  <rect x="12" y="12" width="${w - 24}" height="${h - 24}" fill="none" stroke="#5b4630" stroke-width="6"/>
  <rect width="${w}" height="${h}" filter="url(#grain)"/>
</svg>`;
}

/** Battle map: the Sunken Chapel, 20 × 15 squares of 70 px. Walls, water, pews, altar. */
function battleMap() {
  const c = 70, w = 20 * c, h = 15 * c, r = rng(11);
  const floor = Array.from({ length: 300 }, (_, i) => {
    const x = (i % 20) * c, y = Math.floor(i / 20) * c, t = 0.82 + r() * 0.18;
    return `<rect x="${x}" y="${y}" width="${c}" height="${c}" fill="rgb(${Math.round(120 * t)},${Math.round(116 * t)},${Math.round(104 * t)})"/>`;
  }).join("");
  const pews = Array.from({ length: 5 }, (_, i) => `<rect x="${4 * c + 10}" y="${(4 + i * 2) * c + 15}" width="${4 * c - 20}" height="40" rx="6" fill="#5a3b22"/><rect x="${12 * c + 10}" y="${(4 + i * 2) * c + 15}" width="${4 * c - 20}" height="40" rx="6" fill="#5a3b22"/>`).join("");
  const grid = Array.from({ length: 21 }, (_, i) => `<line x1="${i * c}" y1="0" x2="${i * c}" y2="${h}"/>`).join("") + Array.from({ length: 16 }, (_, i) => `<line x1="0" y1="${i * c}" x2="${w}" y2="${i * c}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs><filter id="wet"><feTurbulence baseFrequency="0.015" numOctaves="2" seed="5"/><feDisplacementMap in="SourceGraphic" scale="40"/></filter>${grain}</defs>
  <rect width="${w}" height="${h}" fill="#2b2a28"/>${floor}
  <path d="M${0} ${10 * c} Q ${5 * c} ${8.5 * c} ${9 * c} ${11 * c} T ${20 * c} ${12 * c} V ${h} H 0Z" fill="#2f5f6b" opacity="0.75" filter="url(#wet)"/>
  ${pews}
  <rect x="${8 * c}" y="${c}" width="${4 * c}" height="${2 * c}" fill="#8b8a84" stroke="#3a3936" stroke-width="6"/>
  <circle cx="${10 * c}" cy="${2 * c}" r="22" fill="#e8c35a"/><circle cx="${10 * c}" cy="${2 * c}" r="60" fill="#e8c35a" opacity="0.15"/>
  <g fill="#1d1c1a"><rect width="${w}" height="${c * 0.5}"/><rect width="${c * 0.5}" height="${h}"/><rect x="${w - c * 0.5}" width="${c * 0.5}" height="${h}"/><rect y="${h - c * 0.5}" width="${w}" height="${c * 0.5}"/>
  <rect x="${3 * c}" y="${c * 0.5}" width="${c * 0.5}" height="${3 * c}"/><rect x="${16.5 * c}" y="${c * 0.5}" width="${c * 0.5}" height="${3 * c}"/>
  <rect x="${c * 0.5}" y="${3.5 * c}" width="${2.5 * c}" height="${c * 0.5}"/><rect x="${17 * c}" y="${3.5 * c}" width="${2.5 * c}" height="${c * 0.5}"/></g>
  <rect x="${9 * c}" y="${h - c * 0.5}" width="${2 * c}" height="${c * 0.5}" fill="#6b4a2a"/>
  <g stroke="#000" stroke-opacity="0.35" stroke-width="2">${grid}</g>
  <rect width="${w}" height="${h}" filter="url(#grain)"/>
</svg>`;
}

/** Town map of Brinehold: harbor, streets, blocks. */
function townMap() {
  const w = 1400, h = 1000, r = rng(23);
  const blocks = Array.from({ length: 70 }, () => {
    const x = 200 + r() * 1000, y = 120 + r() * 520;
    return `<rect x="${x}" y="${y}" width="${30 + r() * 50}" height="${24 + r() * 40}" fill="#b58f63" stroke="#5b4630" stroke-width="2" transform="rotate(${(r() - 0.5) * 20} ${x} ${y})"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>${grain}</defs>
  <rect width="${w}" height="${h}" fill="#e6d6b0"/>
  <path d="M0 720 Q350 640 700 700 T1400 680 V${h} H0Z" fill="#8fb0b3"/>
  <path d="M600 700 h40 v160 h-40z M800 690 h40 v180 h-40z" fill="#7a5d3a"/>
  <path d="M0 400 C300 380 600 420 1400 360" stroke="#d8c59c" stroke-width="26" fill="none"/>
  <path d="M700 80 C690 300 720 500 700 700" stroke="#d8c59c" stroke-width="22" fill="none"/>
  ${blocks}
  <circle cx="1240" cy="770" r="26" fill="#f2f0e6" stroke="#5b4630" stroke-width="4"/>
  <rect width="${w}" height="${h}" filter="url(#grain)"/>
</svg>`;
}

const lighthouse = `<path d="M600 380 L620 170 L660 170 L680 380Z" fill="#d9d2c3"/><rect x="612" y="140" width="56" height="34" fill="#2a2520"/><circle cx="640" cy="157" r="12" fill="#ffd86b"/><path d="M640 157 L960 80 L960 230Z" fill="#ffd86b" opacity="0.18"/><path d="M560 400 L600 360 L700 360 L760 400Z" fill="#2a2a2e"/>`;
const town = Array.from({ length: 14 }, (_, i) => `<rect x="${120 + i * 50}" y="${330 + (i % 3) * 12}" width="40" height="${60 - (i % 3) * 12}" fill="#2c2a33"/><rect x="${132 + i * 50}" y="${345 + (i % 3) * 12}" width="8" height="10" fill="#f6c96b"/>`).join("") + `<path d="M480 300 L500 240 L520 300Z" fill="#2c2a33"/>`;
const chapel = `<path d="M380 470 L380 300 L480 220 L580 300 L580 470Z" fill="#33393a"/><path d="M450 470 v-80 a30 30 0 0 1 60 0 v80Z" fill="#11181a"/><circle cx="480" cy="290" r="18" fill="#7fd6c8" opacity="0.6"/>`;
const manor = `<rect x="330" y="250" width="300" height="160" fill="#2a2530"/><path d="M310 255 L480 170 L650 255Z" fill="#1f1b24"/>${Array.from({ length: 6 }, (_, i) => `<rect x="${355 + i * 45}" y="290" width="18" height="28" fill="${i === 2 ? "#f6c96b" : "#3b3545"}"/>`).join("")}`;
const tavern = `<rect x="260" y="280" width="420" height="200" fill="#4a2f1e"/><path d="M240 285 L470 190 L700 285Z" fill="#2e1d12"/>${Array.from({ length: 5 }, (_, i) => `<rect x="${290 + i * 80}" y="330" width="40" height="40" fill="#f6b35b"/>`).join("")}<rect x="440" y="400" width="60" height="80" fill="#24160d"/>`;

const ART = {
  // NPC portraits
  "npc-mara": portrait({ bg1: "#3f6f73", bg2: "#132628", skin: "#c99a78", cloth: "#1f3b46", rim: "#9ad8d0", head: "long" }),
  "npc-orrin": portrait({ bg1: "#6b4a2e", bg2: "#1d130c", skin: "#a87a5a", cloth: "#2b221c", rim: "#f0b872", head: "hat" }),
  "npc-ilse": portrait({ bg1: "#4c5a7a", bg2: "#141826", skin: "#e2c3a8", cloth: "#d8d4c8", rim: "#c7e3ff", head: "hood" }),
  "npc-pell": portrait({ bg1: "#5c6a4c", bg2: "#171c12", skin: "#b58a6b", cloth: "#6b6b6b", rim: "#d8e6b4", head: "beard" }),
  "npc-aldric": portrait({ bg1: "#5a2a3a", bg2: "#18090e", skin: "#d6b49a", cloth: "#241018", rim: "#e6a0b4", head: "crown" }),
  "npc-nix": portrait({ bg1: "#7a5a2a", bg2: "#20160a", skin: "#c9a07f", cloth: "#3b5a3b", rim: "#ffd27a", head: "ears" }),
  // PC portraits
  "pc-brannoc": portrait({ bg1: "#6a3b2a", bg2: "#1c0f0a", skin: "#c18f6d", cloth: "#5a5f66", rim: "#ffb38a", head: "beard" }),
  "pc-wren": portrait({ bg1: "#3a5a3a", bg2: "#0f1a0f", skin: "#e0b08e", cloth: "#2a3b2a", rim: "#b8f0a0", head: "hood" }),
  "pc-seraphine": portrait({ bg1: "#4a2a6a", bg2: "#12081c", skin: "#b5566a", cloth: "#1b1026", rim: "#e0a0ff", head: "horns" }),
  "pc-tamsin": portrait({ bg1: "#6a6a3a", bg2: "#1c1c0a", skin: "#f0d6bc", cloth: "#e8e0c8", rim: "#fff2b0", head: "ears" }),
  // Places
  "place-brinehold": place({ sky1: "#141a33", sky2: "#5a4a6a", far: "#2a2f45", near: "#16161d", sea: "#1d2b3d", landmark: town, seed: 1 }),
  "place-lanternrock": place({ sky1: "#0d1324", sky2: "#3d4f6b", far: "#22293a", near: "#121419", sea: "#18263a", landmark: lighthouse, seed: 2 }),
  "place-chapel": place({ sky1: "#10221f", sky2: "#3a5a52", far: "#1d2e2a", near: "#0e1513", sea: "#173a3a", landmark: chapel, seed: 3 }),
  "place-manor": place({ sky1: "#1d1020", sky2: "#5a3040", far: "#2a1e2c", near: "#120c14", sea: null, landmark: manor, seed: 4 }),
  "place-tavern": place({ sky1: "#1a1424", sky2: "#4a3240", far: "#261e2a", near: "#130f14", sea: null, landmark: tavern, seed: 5 }),
  // Items, creatures, gods
  "item-lantern": icon({ bg1: "#2f4a5a", bg2: "#0b1218", body: `<rect x="196" y="150" width="120" height="200" rx="16" fill="none" stroke="#c9a24a" stroke-width="14"/><path d="M226 150 Q256 90 286 150" fill="none" stroke="#c9a24a" stroke-width="12"/><circle cx="256" cy="250" r="44" fill="#7fe0d0"/><circle cx="256" cy="250" r="110" fill="#7fe0d0" opacity="0.15"/><rect x="186" y="350" width="140" height="22" fill="#c9a24a"/>` }),
  "item-compass": icon({ bg1: "#5a4a2a", bg2: "#140f08", body: `<circle cx="256" cy="256" r="150" fill="#d9c08a" stroke="#6b4a1f" stroke-width="18"/><path d="M256 130 L280 256 L256 382 L232 256Z" fill="#7a1f1f"/><circle cx="256" cy="256" r="16" fill="#3a2a10"/>` }),
  "creature-ghoul": icon({ bg1: "#24443e", bg2: "#060d0c", body: `<ellipse cx="256" cy="230" rx="90" ry="110" fill="#7f9c8e"/><circle cx="222" cy="215" r="16" fill="#e6f7a0"/><circle cx="290" cy="215" r="16" fill="#e6f7a0"/><path d="M200 300 Q256 270 312 300" stroke="#1b2a24" stroke-width="10" fill="none"/><path d="M120 512 Q140 360 256 350 Q372 360 392 512Z" fill="#4c6458"/><path d="M170 140 Q150 100 180 80 M342 140 Q362 100 332 80" stroke="#3f5a4f" stroke-width="10" fill="none"/>` }),
  "deity-velura": icon({ bg1: "#203a5a", bg2: "#050a14", body: `<circle cx="256" cy="256" r="160" fill="none" stroke="#7fe0d0" stroke-width="6" opacity="0.6"/><path d="M256 110 Q330 250 256 400 Q182 250 256 110Z" fill="#7fe0d0" opacity="0.85"/><circle cx="256" cy="250" r="30" fill="#fff6cc"/>` }),
  "handout-sigil": icon({ bg1: "#e8dcc0", bg2: "#b8a27a", body: `<g stroke="#3a2a1a" stroke-width="10" fill="none"><circle cx="256" cy="256" r="140"/><path d="M256 116 V396 M146 330 Q256 200 366 330"/><path d="M200 180 L256 230 L312 180"/></g>` }),
  // Maps
  "map-world": worldMap(),
  "map-town": townMap(),
  "map-chapel": battleMap(),
};

for (const [name, svg] of Object.entries(ART)) {
  const big = name.startsWith("map-");
  const buf = await sharp(Buffer.from(svg)).webp({ quality: big ? 78 : 82 }).toBuffer();
  writeFileSync(join(OUT, `${name}.webp`), buf);
  console.log(name, Math.round(buf.length / 1024) + " KB");
}
