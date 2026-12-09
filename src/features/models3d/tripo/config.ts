// Where Tripo lives. The defaults are Tripo's real hosts; tests point these at a stand-in.
export const tripoHosts = () => ({
  /** Tripo Studio's MCP server: spends the DM's Studio plan credits (no API key). */
  mcp: process.env.TRIPO_MCP_URL || "https://msapi.tripo3d.ai/mcp",
  /** Tripo's sign-in server (OAuth 2, dynamic client registration, PKCE). */
  oauth: process.env.TRIPO_OAUTH_BASE || "https://oauth.tripo3d.ai",
});

export const TRIPO_SCOPES = ["openid", "offline_access", "asset:read", "asset:download", "asset:upload", "asset:create", "asset:edit", "task:read", "task:cancel"];

/** The button shows only when the server can keep a Tripo sign-in safe. */
export const tripoReady = () => (process.env.TRIPO_SECRET ?? "").length >= 16;

/** Downloads must be https, except from a local stand-in during tests. */
export const allowInsecureTripo = () => !!process.env.TRIPO_MCP_URL?.startsWith("http://127.0.0.1");

/** Only a path inside this app, so the sign-in can't bounce the DM to another site. */
export const safeNext = (n: string | null) => (n && /^\/[a-zA-Z0-9/_-]*$/.test(n) && !n.startsWith("//") ? n : "/worlds");

/** A sign-in server the app connects to for the DM (Tripo or Rapid Assets). */
export type OAuthService = {
  key: "tripo" | "rapid";
  label: string;
  table: "tripo_connections" | "rapid_connections";
  register: string;
  authorize: string;
  token: string;
  revoke: string;
  /** The MCP server the tokens are for (OAuth "resource"). */
  mcp: string;
  scopes: string[];
};

export const tripoService = (): OAuthService => {
  const h = tripoHosts();
  return { key: "tripo", label: "Tripo", table: "tripo_connections", register: `${h.oauth}/oauth2/register`, authorize: `${h.oauth}/oauth2/auth`, token: `${h.oauth}/oauth2/token`, revoke: `${h.oauth}/oauth2/revoke`, mcp: h.mcp, scopes: TRIPO_SCOPES };
};

/**
 * Rapid Assets (rapidassets.ai): hosted MCP with OAuth (dynamic client registration, PKCE).
 * Endpoints from https://rapidassets.ai/.well-known/oauth-authorization-server (Dec 8 2026).
 * Tests point RAPID_BASE at a stand-in.
 */
export const rapidService = (): OAuthService => {
  const b = (process.env.RAPID_BASE || "https://rapidassets.ai").replace(/\/$/, "");
  return {
    key: "rapid",
    label: "Rapid Assets",
    table: "rapid_connections",
    register: `${b}/backend/oauth/register`,
    authorize: `${b}/connect/authorize`,
    token: `${b}/backend/oauth/token`,
    revoke: `${b}/backend/oauth/revoke`,
    mcp: `${b}/mcp`,
    scopes: ["assets:generate", "assets:read", "projects:write", "account:read"],
  };
};

export const serviceFor = (key: string): OAuthService => (key === "rapid" ? rapidService() : tripoService());
