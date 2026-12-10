/**
 * Start a database read now and await it later, so it runs alongside the world check
 * instead of after it (each wait is a round trip, and the live database is slow often enough
 * that every extra round shows). If the page bails out first (not found), the read's own
 * failure is ignored here; awaiting the returned promise still throws as usual.
 */
export function early<T>(p: Promise<T>): Promise<T> {
  p.catch(() => {});
  return p;
}
