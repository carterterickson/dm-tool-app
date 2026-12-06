// The SRD prints some entries under a generic name ("Arcane Hand" for "Bigby's Hand",
// "Handy Haversack" for "Heward's Handy Haversack"). These are the names to look an
// entry up by in the SRD, best first. Pure.

const RENAMED: Record<string, string> = {
  bigbyshand: "Arcane Hand",
  mordenkainenssword: "Arcane Sword",
  nystulsmagicaura: "Arcanist's Magic Aura",
};

const key = (n: string) => n.toLowerCase().replace(/[^a-z]/g, "");

export function srdNames(name: string): string[] {
  const n = name.replace(/\s+/g, " ").trim();
  const out = [n];
  const renamed = RENAMED[key(n)];
  if (renamed) out.push(renamed);
  // "Tasha's Hideous Laughter", read as "Tasha' S Hideous Laughter" too.
  const stripped = n.replace(/^[A-Za-z-]+\s*['’]+\s*s\s+/i, "");
  if (stripped !== n) out.push(stripped);
  return [...new Set(out)];
}

/** Whether a reference's name is one of this entry's SRD names. */
export function sameEntry(readName: string, referenceName: string): boolean {
  const k = key(referenceName);
  return srdNames(readName).some((n) => key(n) === k);
}
