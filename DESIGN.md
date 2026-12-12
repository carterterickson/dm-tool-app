# DM Tool design system

The look is the **Codex** (vellum page, Verdigris green, Literata titles) with the **Cadence layer** on top
(corner scale, pill buttons, dot labels, long soft shadows, fluid space, one motion curve).
Carter picked every value below on the picks pages of Dec 2 to Dec 11, 2026.

**How to use this file.** Every rule is a number. Build from the numbers, not from adjectives.
If a value you need is not here, it does not exist yet: add it here first, then use it.
The tokens live in `src/app/globals.css`; shared class strings live in `src/components/ui/styles.ts`.
Check a page with `node scripts/design-check.mjs` (see the end of this file).

## 1. Color

Light is the default. Dark follows the system, or `<html data-theme="light|dark">`.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--bg` | `#f1eadb` | `#15110c` | Page |
| `--surface` | `#fffef9` | `#221c15` | Cards, panels, fields |
| `--surface-2` | `#efe8d9` | `#2a231a` | Sunken areas, tracks |
| `--text` | `#241a12` | `#f0e6d2` | Text |
| `--text-muted` | `#66563f` | `#b5a58b` | Secondary text |
| `--border` | `--text` at 14% over `--surface` | same rule | Every hairline, 1px |
| `--accent` | `#2a6858` | `#7cc1a9` | Filled buttons, links, focus ring |
| `--accent-text` | `#ffffff` | `#0e1f19` | Text on `--accent` |
| `--accent-soft` | `#dcebe4` | `#1c312a` | Selected rows, soft panels |
| `--spark` | `#00a870` | `#34c796` | Label dots and progress fills only |
| `--step-done` | `#15875f` | `#58c4a0` | Finished parts in the Prep stepper |
| `--gold` | `#a87412` | `#e6bd5c` | 2px ink rule under page titles; decoration only |
| `--lifeline` | `#8e2f24` | `#c04a3b` | The Off-script / Twist button only |
| `--dm-only` | `#8a5a12` | `#e2b75f` | Anything players must not see |

Measured contrast (light): white on `--accent` 6.52:1. `--accent` on `--bg` 5.45:1. `--spark` on `--bg` 2.57:1.

Rules:
- `--spark` never carries text and never draws a focus ring. It is under 3:1 on the page.
- White text never sits on `#00a870` (3.07:1).
- The sidebar (`.rail`) re-points the same tokens: surface `#1f4d42`, text `#f4efe2`, accent `#ecc96f`.
- Status colors: `--good #2f6f3a`, `--warn #875409`, `--bad #b3332a`. Heat ramp: `#b98a1c`, `#c8641e`, `#8e2f24`.
- Lore type colors (`--type-people`, `-place`, `-group`, `-thing`, `-monster`, `-divine`, `-story`) mark a card's top edge and its badge. Nothing else.

## 2. Type

Three families: **Figtree** (reading and controls), **Literata** (titles and story text), **Geist Mono** (labels, numbers, keys).

| Role | Size | Line | Weight | Tracking | Family | Class |
| --- | --- | --- | --- | --- | --- | --- |
| Page title (h1) | 36 to 52px, `clamp(2.25rem, 3.4vw, 3.25rem)` | 1.05 | 650 | -0.03em | Literata | `h1.text-2xl` |
| Section title (h2) | 22px | 1.27 | 650 | -0.025em | Literata | `text-xl` |
| Card title (h3) | 19px | 1.56 | 600 | -0.015em | Literata | `text-lg` |
| Story text | 17px | 1.55 | 500 | 0 | Literata | `.story`, `.prose-lite`, `.ra-box` |
| Body, large | 17px | 1.5 | 400 | 0 | Figtree | `text-base` |
| Body and controls | 15px | 1.43 | 400 to 600 | 0 | Figtree | `text-sm` |
| Small text | 13px | 1.33 | 400 to 500 | 0 | Figtree | `text-xs` |
| Label | 11px | 1.2 | 450 | 0.08em, uppercase | Geist Mono | `.eyebrow` |
| Numbers, keys | inherits | inherits | 400 | 0, tabular | Geist Mono | `font-mono` |

Rules:
- Seven text sizes: 11, 13, 15, 17, 19, 22, and the fluid page title. No `text-[..px]` one-offs.
- A label inside a page gets a 0.45rem `--spark` dot, 0.5rem before the text (automatic on `.eyebrow`).
- Typed text in a field on a phone is at least 16px (use `text-base sm:text-sm`), so iOS does not zoom.
- Body copy runs 65 to 75 characters wide at most.

## 3. Space

The base unit is 4px. Inside pages, padding and gaps are fluid: they grow with the window.

| Token | Value | Range | Use | Old class it replaces |
| --- | --- | --- | --- | --- |
| `--pad-panel` | `clamp(1.25rem, 1.9vw, 1.75rem)` | 20 to 28px | Page panels | `p-5` |
| `--pad-card` | `clamp(1.25rem, 1.8vw, 1.75rem)` | 20 to 28px | Cards | `p-4` |
| `--pad-tight` | `1rem` | 16px | Rows, small boxes | `p-3` |
| `--gap-section` | `clamp(1.5rem, 2.6vw, 2.5rem)` | 24 to 40px | Between sections | `gap-6` |
| `--gap-group` | `clamp(1.25rem, 2vw, 2rem)` | 20 to 32px | Between groups in a section | `gap-5` |
| `--gap-item` | `clamp(0.75rem, 1.5vw, 1.5rem)` | 12 to 24px | Between cards or fields | `gap-4` |
| `--gap-tight` | `1rem` | 16px | Inside a card | `gap-3` |

Small fixed steps stay for inside controls: 4, 8, 12px (`gap-1`, `gap-2`, `gap-3` outside pages).

Page widths (three, no others): reading pages 768px (`max-w-3xl`), lists and forms 1152px (`max-w-6xl`), work surfaces (Run, maps) the full window.

## 4. Shape

| Token | Value | Use | Class |
| --- | --- | --- | --- |
| `--radius-sm` | 4px | Key hints, tokens, code | `rounded-sm` |
| `--radius` | 10px | Fields, selects, text areas, small boxes | `rounded-md` |
| `--radius-lg` | 16px | Cards | `rounded-lg` |
| `--radius-xl` | 22px | Page panels, banners | `rounded-xl` |
| `--radius-pill` | 999px | Buttons, chips, toggles, avatars | `rounded-full` |

Lines: 1px `--border`. A dashed line means "drop or add something here".

Shadow, one only (`--shadow-card`), on page panels and cards that sit on the page:
- Light: `0 1px 0 rgb(60 40 10 / 0.05), 0 30px 60px -30px rgb(60 40 10 / 0.3)`
- Dark: `0 1px 0 rgb(0 0 0 / 0.3), 0 30px 60px -30px rgb(0 0 0 / 0.7)`

Fields and buttons have no shadow. Never a glow, never a shadow on all four sides.

## 5. Motion

| Token | Value | Use |
| --- | --- | --- |
| `--ease-out` | `cubic-bezier(0.16, 1, 0.3, 1)` | Every transition |
| `--dur-arrive` | 280ms | Things arriving on a page |
| `--dur-hover` | 200ms | Hover and press feedback |
| `--rise` | 6px | Distance an arriving item travels up |
| stagger | 35ms per item, capped at 280ms | Lists (`.stagger`) |

Rules:
- Arriving items move, they do not fade, so text contrast never dips.
- A button rises 1px on hover. A filled button also darkens: `--accent` mixed 86% with `--text`.
- Calm mode (`html[data-calm]`) and the system's reduced-motion setting turn all of it off.
- Animate `transform` and `opacity` only. Never width, height, top or left.

## 6. Focus and touch

- Focus ring: 2px solid `--accent`, 3px offset, on every focusable thing (`:focus-visible`).
- Touch targets: 44px tall on phones (`min-h-11`), 36px on laptops (`sm:min-h-9`).
- Laptop is the first target (1440px). Phones (390px) must work with no sideways scroll.

## 7. Parts

Use the shared strings in `src/components/ui/styles.ts`. Do not write these classes by hand.

| Part | Numbers |
| --- | --- |
| Button (filled) | Pill. 44px tall on phones, 36px on laptops. 16px side padding (14px on laptops). 15px text, weight 600. `--accent` fill, `--accent-text` text. |
| Button (quiet) | Same shape. `--surface` fill, 1px `--border`, `--text`. Hover fill `--surface-2`. |
| AI button | Quiet button tinted with `--accent-soft`, quill icon first. |
| Field, select | 10px corners. 44px / 36px tall. 12px side padding. 1px `--border` on `--surface`. |
| Card | 16px corners, 1px `--border`, `--surface`, `--pad-card`. |
| Page panel | 22px corners, `--surface`, `--pad-panel`, `--shadow-card`. |
| Label | `.eyebrow`: Geist Mono 11px, 450, 0.08em, uppercase, `--text-muted`, spark dot. |
| Page title | h1 with a 44px by 2px `--gold` rule under it. One per page. |
| Tabs | Underline tabs switch pages. A segmented control switches views of the same page. |
| Chips | Only for 2 or 3 options. More than that is a dropdown. No sideways-scrolling rows. |
| Progress bar | 4 to 8px tall track in `--surface-2`, fill in `--spark`. |
| Prep stepper | Bars 7px tall, 3px corners, 2px apart. Finished parts `--step-done`, open parts `--border`. One outline (`.step-outline`: 2px `--accent`, 2px offset, 6px corners) marks the current step and slides to the next in 420ms with `cubic-bezier(0.34, 1.56, 0.64, 1)`; no motion in Calm mode or with reduced motion. |
| Read-aloud box | `.ra-box`: `--accent-soft` fill, 2px corners, padding 14px 26px, Literata 17px / 1.55. A 4px `--accent` bar down each side with a 9px round knob at each end, like the boxed text of a published adventure. The closing box uses `--text-muted` bars. |
| Run tool buttons | Soft pills in the centre of the top row: `--surface-2` fill, no outline, hover `--border`. The gear sits right of the session title; Record and Start session sit at the far right. |
| Run, Up next parts | `.next-tray`: a `--surface-2` tray with 22px corners and no outline; the cards inside are `--surface` with no outline and shadow `0 1px 2px rgb(60 40 10 / 0.08)`. |
| Pop-up panel | Centred card (`.ui-dialog`, `.ui-pop`). 22px corners, no border, shadow `--shadow-pop` = `0 40px 80px -30px rgb(0 0 0 / 0.55)`. Width: confirms 448px, forms 512 to 576px, search 640px, Add 736px (the most). Backdrop black at 40%. |
| Top bar | Frosted glass (`.top-glass`): `--surface` at 78%, `blur(14px) saturate(1.3)`, bottom line `--text` at 8%. Solid `--surface` in the Run screen's table modes. |
| Sidebar, current page | No fill (`.rail-current`). 3px accent bar on the left edge (gold inside the rail), accent text, weight 650, corners 0 10px 10px 0. Current sub-page: accent text, weight 600, no fill. |
| Phone tab bar | Floating pill (`.tab-float`): 12px in from each side, 10px + safe area above the bottom, 4px padding, 48px cells that are pills, `--surface` at 80% with `blur(14px)`, cell text in `--text` (muted text fails 4.5:1 on glass), 1px line `--text` at 10%, shadow `0 18px 40px -16px rgb(40 25 5 / 0.45)`. Pages leave 80px + safe area under their content (`.tab-float-room`). |

Wording: **New** makes a new thing, **Add** attaches an existing one.

## 8. What stays out

From the Cadence prompt we did not take: its fonts for body and titles (Plus Jakarta Sans), its violet-black
dark theme, the light sidebar, `#00a870` as the main button color, the 3D glass hero, the scroll story,
pricing and footer.

Also out, always: gradient text, glass blur as decoration, a colored stripe down one side of a card,
cards inside cards, and a number-with-a-gradient "hero metric".

## 9. The bridge (temporary)

`globals.css` ends with a block marked **BRIDGE**. It restyles old utility classes (`rounded-md` buttons,
`p-3/4/5`, `gap-3/4/5/6` inside `#main-content`) so every page moved to these numbers at once.
Each area step of the redesign replaces those classes with the shared parts and tokens.
When the last area is done, delete the block.

Not on the scale yet (Dec 11, 2026, 94 sample pages): text at 14px and 16px (text with no size class
inherits the browser's 16px), a few 18, 24 and 30px headings, and card paddings of 4, 8, 10, 12 and 14px.
The checker lists them per page as "off scale". Each area step brings its pages to zero.

## 10. The checker

```
PORT=3300 pnpm local --no-open          # then click "Load sample world" once
node scripts/design-check.mjs           # 14 main pages, laptop and phone
node scripts/design-check.mjs --strict  # also fail on values that are not in this file
```

It prints, per page: how many text sizes, corner sizes and card paddings are in use, which are not in this
file, and how many pixels the page scrolls sideways. The scale at the top of the script must match this file.
