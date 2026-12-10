// Where an AI option is kept (review #500): one "spot" per thing asked about one subject, so a
// later identical ask (another obstacle for Wren's seeking arc) finds the earlier options. Pure.

export type BankAsk = { kind: string; name?: string; bank?: string; ask: { key: string }[] };

const clean = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** The spot for one field of an ask. A caller's `bank` key wins over kind + name. */
export function bankSpot(input: BankAsk, key: string): string {
  const base = input.bank?.trim() ? clean(input.bank) : `${clean(input.kind)}::${clean(input.name ?? "")}`;
  return `${base}::${clean(key)}`.slice(0, 400);
}

/** Same text, give or take spacing and case: one saved copy is enough. */
export const sameOption = (a: string, b: string) => clean(a) === clean(b);
