const PUBLIC_PATHS = ["/", "/login", "/auth", "/dev", "/api/keepalive", "/api/feedback", "/manifest.webmanifest", "/join", "/tv", "/privacy", "/guide", "/credits"];

/** Paths a signed-out visitor may open. */
export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (p) => pathname === p || (p !== "/" && pathname.startsWith(p + "/")),
  );
}
