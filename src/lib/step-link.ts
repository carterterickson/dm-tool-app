// Links can open one step of a page: ...#step=blocks, or ?step=blocks after a /sample redirect
// (an in-app click on a /sample link follows the redirect client-side and drops the # part).

/** "blocks" for ...?step=blocks or ...#step=blocks, else null. */
export function linkStep(url: { search: string; hash: string }): string | null {
  return new URLSearchParams(url.search).get("step") ?? url.hash.match(/step=([\w-]+)/)?.[1] ?? null;
}

/** /sample/s/4#step=blocks -> /sample/s/4?step=blocks, so the step survives the redirect. */
export function keepStep(href: string): string {
  const [path, hash] = href.split("#");
  if (!hash || !path.startsWith("/sample")) return href;
  return `${path}${path.includes("?") ? "&" : "?"}${hash}`;
}
