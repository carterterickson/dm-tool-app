/**
 * Tags as dropdown groups: the most used first, then the rest A to Z. Each tag shows once.
 * `tags` is [tag, count] pairs in any order.
 */
export function tagGroups(tags: [string, number][], top = 5): { label: string; tags: [string, number][] }[] {
  const byUse = [...tags].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (byUse.length <= top + 3) return [{ label: "Tags A–Z", tags: [...tags].sort((a, b) => a[0].localeCompare(b[0])) }];
  const most = byUse.slice(0, top);
  const rest = byUse.slice(top).sort((a, b) => a[0].localeCompare(b[0]));
  return [
    { label: "Most used", tags: most },
    { label: "More tags A–Z", tags: rest },
  ];
}
