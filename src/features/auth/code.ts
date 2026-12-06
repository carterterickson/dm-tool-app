/** Digits from a pasted or typed email code ("123 456" -> "123456"), or null. */
export function cleanCode(raw: string | null | undefined): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  return digits.length >= 6 && digits.length <= 10 ? digits : null;
}
