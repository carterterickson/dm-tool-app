# Design: look and feel

**Decided (2026-12-02, Carter):** Field Kit layout, type and density, with the **Verdigris** palette.

- Layout: dense, calm, square-ish (6px radius), hairline borders, no textures or ornaments.
- Type: IBM Plex Sans for UI, IBM Plex Mono for numbers (HP, initiative, AC, dice) so columns line up.
- Color: verdigris accent, warm neutrals, oxblood only on the Off-script button, gold for DM-only content. Party blue, foes red.
- Light by default, dark follows the device. The TV player view is always dark.

## Files

| File | What it is |
| --- | --- |
| `tokens.css` | The tokens. Same names as `src/app/globals.css` on the M0 branch, plus new ones. Drop-in replacement for its token block. |
| `palettes.html` | Mockups of the three palette options (Verdigris is #1). Reference for layout of cockpit, lore page, TV. |
| `directions.html` | The first round: Field Kit, Grimoire, Battlemat. Kept for history. |

## How to wire it in (for the M0 / app thread)

1. Replace the token block in `src/app/globals.css` with `tokens.css` (keep `@import "tailwindcss";` at the top).
2. Load IBM Plex Sans (400, 500, 600) and IBM Plex Mono (400, 500) with `next/font/google`, exposing `--font-plex-sans` and `--font-plex-mono` on `<html>`.
3. Use `font-variant-numeric: tabular-nums` (Tailwind `tabular-nums`) wherever numbers stack.
4. Proof: the `/dev/ui` page (F-00.07) shows every base component in light and dark at phone and laptop width.

## Still open

- Table mode (dimmer, larger text): a toggle on top of these tokens, task T-05.01.06.
- Condition icons and map styling: later milestones.
- Static mockups don't show hover cards, keyboard focus or the HP math input; build those from the plan's task text.

## Contrast check (WCAG ratio, 4.5 = AA for body text)

| Pair | Light | Dark |
| --- | --- | --- |
| text on bg | 15.2 | 15.2 |
| text on surface | 16.9 | 14.1 |
| text-muted on surface | 6.5 | 6.7 |
| text-muted on bg | 5.9 | 7.2 |
| accent-text on accent | 6.5 | 8.2 |
| accent on surface | 6.5 | 8.4 |
| lifeline-text on lifeline | 8.1 | 4.6 |
| dm-only on dm-only-soft | 5.1 | 8.1 |
| text on accent-soft | 13.7 | 11.1 |
| pc on surface | 6.8 | 8.0 |
| foe on surface | 7.2 | 7.1 |
| warn on surface | 4.5 | 8.8 |
| tv-text on tv-bg | 15.5 | 15.5 |
| tv-muted on tv-bg | 7.8 | 7.8 |
| tv-foe on tv-bg | 7.7 | 7.7 |

All pairs pass AA (4.5 or higher).
