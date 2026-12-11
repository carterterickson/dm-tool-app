// The brief Claude reads in Blender (pick 6 C: spec sheet + build plan + checks + data block).
// Built from the answers alone, no AI, so it is free and the same every time. Pure and tested.
import { lookSentencesFor } from "./tripo-prompt";
import { kindLabel, LEVEL_OPTIONS, refPictures, type Answers, type ModelKind } from "./catalog";

export type BriefInput = {
  name: string;
  kind: ModelKind;
  answers: Answers;
  worldName?: string;
  requestedBy?: string;
  approved?: boolean;
  /** DM-only. Left out of anything a player sees. */
  hidden?: string;
  /** Public facts from the entry's page, label → text. */
  context?: { label: string; text: string }[];
  /** Storage path of the page's picture, for the Mac session to download. */
  picture?: string | null;
  /** Link back to the entry in the app. */
  entryUrl?: string;
};

export const MAC_FOLDER = "Documents/D&D/3D requests";

/** File-safe name: "Captain Orrin Galt" → "captain-orrin-galt". */
export function slug(name: string): string {
  return (
    name
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "model"
  );
}

const lines = (s?: string) =>
  (s ?? "")
    .split("\n")
    .map((l) => l.replace(/^\s*[-*•\d.)]+\s*/, "").trim())
    .filter(Boolean);

/** By hand for hard objects; image-to-3D for living things, gear rebuilt by hand (pick 5 C). */
export function buildPath(kind: ModelKind): { label: string; body: string; gear: string } {
  return kind === "character" || kind === "creature"
    ? { label: "image-to-3D for the body, by hand for gear and props", body: "image-to-3d", gear: "by-hand" }
    : { label: "modelled by hand in Blender with free Poly Haven textures", body: "by-hand", gear: "by-hand" };
}

const LEVELS = {
  table: { label: "Table", mb: 5, tris: 50_000 },
  high: { label: "High", mb: 10, tris: 150_000 },
  hero: { label: "Hero", mb: 15, tris: 300_000 },
} as const;
type Level = keyof typeof LEVELS;
const levelOf = (a: Answers): Level => (LEVEL_OPTIONS.some((o) => o.value === a.level) ? (a.level as Level) : "high");

/** Surface hints from material words, so the builder starts close. Roughness 0-1, metal 0 or 1. */
const SURFACES: [RegExp, string, number, number][] = [
  [/\b(gold|gilded)\b/i, "polished gold", 0.25, 1],
  [/\b(silver|mithral)\b/i, "silver", 0.3, 1],
  [/\b(brass|bronze|copper)\b/i, "brass", 0.35, 1],
  [/\b(steel|iron|metal|chain|blade|plate)\b/i, "steel", 0.45, 1],
  [/\b(glass|crystal|gem|jewel)\b/i, "glass", 0.05, 0],
  [/\b(leather|hide)\b/i, "leather", 0.6, 0],
  [/\b(wool|cloth|linen|cotton|silk|velvet|fabric|robe)\b/i, "cloth", 0.9, 0],
  [/\b(wood|oak|timber|plank|bark)\b/i, "wood", 0.7, 0],
  [/\b(stone|rock|granite|marble|brick|slate)\b/i, "stone", 0.85, 0],
  [/\b(bone|ivory|horn|tooth|teeth)\b/i, "bone", 0.55, 0],
  [/\b(skin|flesh|scales?)\b/i, "skin", 0.5, 0],
];

export function surfaceFor(text: string): { surface: string; rough: number; metal: number } | null {
  for (const [re, surface, rough, metal] of SURFACES) if (re.test(text)) return { surface, rough, metal };
  return null;
}

/** "Coat: wool, salt-crusted" → part "Coat", material "wool, salt-crusted". */
export function materialRows(a: Answers) {
  return lines(a.materials).map((l) => {
    const m = l.match(/^([^:–-]{1,40})\s*[:–-]\s*(.+)$/);
    const part = m ? m[1].trim() : "";
    const material = m ? m[2].trim() : l;
    return { part, material, hint: surfaceFor(material) };
  });
}

/** "#1f2a44 coat" lines → colour + where. */
export function colorRows(a: Answers) {
  return lines(a.colors).flatMap((l) => {
    const m = l.match(/^(#[0-9a-f]{6})\b\s*(.*)$/i);
    return m ? [{ hex: m[1].toLowerCase(), where: m[2].trim() }] : [];
  });
}

function renders(kind: ModelKind, a: Answers): string[] {
  const must = lines(a.must)[0];
  const close = must ? `close-up: ${must}` : "close-up of the most important detail";
  if (kind === "character" || kind === "creature") return ["front", "three-quarter", "side", close];
  if (kind === "building") return ["front", "three-quarter", "from above at 45°", close];
  if (kind === "place") {
    if (a.camera === "top") return ["top-down, whole area", "top-down, closer on the main landmark"];
    if (a.camera === "eye") return ["eye level, wide", "eye level, toward the main landmark", close];
    return ["top-down, whole area", "eye level, wide", close];
  }
  return ["front", "side", "three-quarter", close];
}

const printing = (a: Answers) => a.use === "print" || a.use === "both";
const screening = (a: Answers) => a.use !== "print";

function baseFor(scale: string, kind: ModelKind) {
  if (kind === "building" || kind === "place") return "a flat base that fits the footprint";
  return scale === "54-mm" ? "a 50 mm round base" : "a 25 mm round base";
}

const scaleLabel = (s?: string) => (s ? s.replace("-", " ") : "32 mm");

/** The full brief in Markdown. With `forPlayer`, hidden details and DM notes are left out. */
export function buildBrief(input: BriefInput, opts: { forPlayer?: boolean } = {}): string {
  const { name, kind, answers: a } = input;
  const path = buildPath(kind);
  const lvl = LEVELS[levelOf(a)];
  const out: string[] = [];
  const sec = (title: string, body: string | string[] | undefined) => {
    const text = Array.isArray(body) ? body.filter(Boolean).join("\n") : (body ?? "").trim();
    if (text) out.push(`## ${title}\n${text}`);
  };
  const list = (s?: string) => lines(s).map((l) => `- ${l}`);
  const numbered = (s?: string) => lines(s).map((l, i) => `${i + 1}. ${l}`);

  const use = a.use === "both" ? `screen renders + ${scaleLabel(a.print_scale)} print` : a.use === "print" ? `${scaleLabel(a.print_scale)} print` : "screen renders";
  out.push(
    [
      `# 3D brief: ${name}`,
      [`Kind: ${kindLabel(kind)}`, input.worldName && `World: ${input.worldName}`, input.requestedBy && `Requested by ${input.requestedBy}`, input.approved && "Approved by the DM"].filter(Boolean).join(" · "),
      `For: ${use} · Detail level: ${lvl.label}`,
      `Build path: ${path.label}`,
    ].join("\n"),
  );
  sec("In one line", a.oneline);
  sec("Must be right", list(a.must));
  if (input.context?.length) sec("From the entry's page", input.context.map((c) => `- ${c.label}: ${c.text}`));

  sec("Size and scale", [a.size, a.compare && `Compared to a person: ${a.compare}`, printing(a) && `Print: ${scaleLabel(a.print_scale)} scale on ${baseFor(a.print_scale ?? "", kind)}.`].filter(Boolean) as string[]);
  sec("Shape and silhouette", a.shape);

  if (kind === "character") {
    sec("Body and face", [a.ancestry, a.face].filter(Boolean) as string[]);
    sec("Usual look for what it is (unless the brief says otherwise)", lookSentencesFor(kind, a));
    sec("Hair", a.hair);
    sec("Outfit, inside to outside", numbered(a.outfit));
    sec("Armour", a.armour);
    sec("Weapons and gear", list(a.weapons));
    sec("Signature item", a.signature);
  } else if (kind === "creature") {
    sec("Anatomy", [a.like && `Like: ${a.like}`, a.size_cat && `Size category: ${a.size_cat}`, a.limbs].filter(Boolean) as string[]);
    sec("Usual look for what it is (unless the brief says otherwise)", lookSentencesFor(kind, a));
    sec("Skin", a.skin);
    sec("Head, mouth and eyes", a.head);
    sec("What makes it scary", a.scary);
  } else if (kind === "building") {
    sec("Structure", [a.footprint && `Footprint and floors: ${a.footprint}`, a.style && `Style: ${a.style}`, a.roof && `Roof: ${a.roof}`, a.walls && `Walls: ${a.walls}`, a.openings && `Doors and windows: ${a.openings}`].filter(Boolean) as string[]);
    sec("Inside", a.inside === "all" ? "Model every floor inside, roof lifts off." : a.inside === "ground" ? "Model the ground floor inside; upper floors are shells." : a.inside === "none" ? "Outside only." : "");
    sec("Surroundings", a.surroundings);
  } else if (kind === "place") {
    sec("Layout", [a.area && `Area: ${a.area}`, a.ground && `Ground: ${a.ground}`, a.plants && `Plants and water: ${a.plants}`, a.weather && `Weather: ${a.weather}`].filter(Boolean) as string[]);
    sec("Landmarks", numbered(a.landmarks).slice(0, 5));
  } else {
    sec("The object", [a.hand_size && `Size in the hand: ${a.hand_size}`, a.held && `Held or worn: ${a.held}`].filter(Boolean) as string[]);
    sec("Parts", list(a.parts));
    sec("Engravings (exact words)", a.engraving);
    sec("Magic effect", a.magic);
  }

  const mats = materialRows(a);
  if (mats.length) {
    const rows = mats.map((m) => `| ${m.part || "-"} | ${m.material} | ${m.hint ? `${m.hint.surface}, roughness ${m.hint.rough}, metal ${m.hint.metal}` : "-"} |`);
    sec("Materials", ["| Part | Material | Starting surface |", "|---|---|---|", ...rows]);
  }
  const colors = colorRows(a);
  if (colors.length) sec("Colours", colors.map((c) => `- ${c.hex} ${c.where}`.trim()));
  sec("Wear and story", a.wear);
  sec("Pose or state", a.pose);
  sec("Light and effects", a.mood);
  sec("Must not", list(a.avoid));
  sec("References", [input.picture ? `- The entry's picture (Storage: assets/${input.picture})` : "- No picture on the entry yet", ...refPictures(a).map((p, i) => `- Reference picture ${i + 1} (Storage: assets/${p})`), ...list(a.refs)]);
  if (!opts.forPlayer && input.hidden?.trim()) sec("Hidden details (DM only, never in players' copy)", input.hidden.trim());

  // Build plan, checks and files: what Claude does in Blender.
  const steps: string[] = [];
  if (path.body === "image-to-3d") {
    steps.push("Make a front + side concept sheet from the references: neutral pose, plain grey background.");
    steps.push(`Generate the body with image-to-3D from the concept sheet.${kind === "character" ? " A-pose." : ""}`);
    steps.push(`Scale to real size${a.size ? ` (${a.size})` : ""}, origin at the feet, facing -Y.`);
    steps.push("Rebuild weapons, jewellery and other hard props by hand as separate parts; attach them.");
  } else {
    steps.push("Block out the main shapes at real size from the brief, origin at the base, facing -Y.");
    steps.push("Add the detail: bevels, trim, panels and the must-have details.");
    steps.push("Pull matching free textures from Poly Haven (CC0) for each material.");
  }
  steps.push("Apply the materials and colours above; add the wear with masks, not paint-over.");
  if (a.pose) steps.push("Set the pose or state above.");
  steps.push("Check every “Must be right” line against the renders, then every “Must not”.");
  sec("Build plan", steps.map((s, i) => `${i + 1}. ${s}`));

  const checks: string[] = [];
  if (screening(a)) {
    checks.push(`- Renders on neutral grey: ${renders(kind, a).join(", ")}.`);
    checks.push("- A 6-second turntable.");
  }
  checks.push(`- Web copy (.glb) under ${lvl.mb} MB, about ${lvl.tris.toLocaleString("en-US")} triangles or fewer.`);
  if (printing(a)) {
    checks.push(`- Print copy: one solid watertight mesh at ${scaleLabel(a.print_scale)} scale on ${baseFor(a.print_scale ?? "", kind)}.`);
    checks.push("- Nothing thinner than 0.8 mm; no floating parts.");
  }
  sec("Checks before it's done", checks);

  const s = slug(name);
  sec("Files to save", [
    `Folder: ${MAC_FOLDER}/${s}/`,
    [`${s}.blend`, `${s}-web.glb`, printing(a) && `${s}-print.stl`, "renders/*.png"].filter(Boolean).join(" · "),
    "Then add the .glb and one render to the request in the app (Assets → 3D models).",
  ]);
  if (input.entryUrl) sec("Entry in the app", input.entryUrl);

  const data = {
    kind,
    name,
    use: a.use === "both" ? ["screen", "print"] : [a.use || "screen"],
    ...(printing(a) ? { print_scale_mm: Number((a.print_scale ?? "32").replace(/\D/g, "")) || 32 } : {}),
    detail: levelOf(a),
    path: { body: path.body, gear: path.gear },
    must: lines(a.must),
    avoid: lines(a.avoid),
    renders: screening(a) ? renders(kind, a) : [],
    web_glb_max_mb: lvl.mb,
    folder: `${MAC_FOLDER}/${s}`,
  };
  out.push("```json\n" + JSON.stringify(data) + "\n```");
  return out.join("\n\n") + "\n";
}
