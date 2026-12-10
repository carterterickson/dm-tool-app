/** A session's own title, or "" when it only repeats "Session N" (new sessions start with that title). */
export function ownTitle(number: number, title: string | null | undefined) {
  const t = (title ?? "").trim();
  return t && t.toLowerCase() !== `session ${number}` ? t : "";
}
