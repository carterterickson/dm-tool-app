import { createHash, randomBytes } from "node:crypto";

/** PKCE (S256) pair and a state value for the Tripo sign-in. */
export function pkce() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge, state: randomBytes(16).toString("base64url") };
}
