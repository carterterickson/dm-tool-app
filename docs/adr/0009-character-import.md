# ADR 0009 · Character import

- Status: Accepted (2026-12-02)
- Closes: T-12.07.02 (D&D Beyond import spike)

## Decision
No automatic D&D Beyond import. PC numbers come in three ways:

1. **Party stats form** (Worldbuilding → Game system): one row per PC with AC, max HP, initiative, passive Perception, Insight and Investigation, speed and saves. Save all at once.
2. **Paste**: one line per PC, e.g. `Rook: AC 18, HP 31, Init +1, PP 13, Speed 30, Saves Str +5 Con +4`. The form fills itself and you check before saving.
3. **Players' own sheets** (M5): a player's sheet already syncs AC, max HP, initiative and passive Perception to the PC entry. The D&D Beyond link field on that sheet stays a plain link.

## Why not D&D Beyond
- D&D Beyond has no public API for character data. Earlier tools read undocumented JSON endpoints, and D&D Beyond has removed or locked down those endpoints before. Users on its own forums ask for them back. ([forum thread](https://www.dndbeyond.com/forums/d-d-beyond-general/d-d-beyond-feedback/71065-removed-undocumented-api-endpoints-regarding))
- Its [Terms & Conditions](https://www.dndbeyond.com/terms-conditions) govern automated access. We did not confirm a clause that allows it, so this is UNVERIFIED and the safe reading is "not allowed".
- A server fetching a share link would also run on Vercel's IPs against a site that blocks bots. That makes it fragile even where it's allowed.
- A character's AC and HP in its JSON are computed values (items, feats, modifiers). Rebuilding them is a large, moving target for a few numbers that are faster to type.

## Revisit
If D&D Beyond publishes an official character API or export format.
