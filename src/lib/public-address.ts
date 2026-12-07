import { isIP } from "node:net";

/** True for an IP address on the open internet; false for loopback, private, link-local and other reserved ranges. */
export function isPublicAddress(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return isPublicV4(ip);
  if (kind !== 6) return false;
  const v6 = ip.toLowerCase();
  const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPublicV4(mapped[1]);
  if (v6 === "::" || v6 === "::1") return false;
  // fc00::/7 unique local, fe80::/10 link-local, ff00::/8 multicast, 64:ff9b:: NAT64, 2001:db8:: docs.
  return !/^(f[cd]|fe[89ab]|ff|64:ff9b:|2001:db8:|::ffff:)/.test(v6);
}

function isPublicV4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false; // carrier-grade NAT
  if (a === 169 && b === 254) return false; // link-local, cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && (b === 168 || (b === 0 && ip.startsWith("192.0.0.")))) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  return true;
}
