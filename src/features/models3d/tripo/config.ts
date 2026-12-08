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
