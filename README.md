# DM Tool

A free, all-in-one tool for running tabletop RPG campaigns: worldbuilding, session prep, running the table, maps, handouts and remembering what happened.

Made by a DM, not a software engineer. It was built with AI coding tools, so ideas, bug reports and code suggestions are all welcome.

## Run it on your own computer (no account needed)
Needs [Node.js 20+](https://nodejs.org) and [pnpm](https://pnpm.io/installation).
```
git clone https://github.com/carterterickson/dm-tool-app.git
cd dm-tool-app
pnpm install
pnpm local
```
The first start builds the app (a few minutes) and downloads the free SRD 5.2.1 rules once. Then DM Tool opens at http://localhost:3000.

- **No sign-in.** Everything is saved on your computer in `.dm-tool-data/` (set `DM_TOOL_DATA` to keep it somewhere else). Back that folder up to keep your campaigns safe.
- **Almost every feature works.** Player phones, a TV on another device and player pitches need devices to connect, so they're marked "still in development" for now. A TV on a screen plugged into the same computer works.
- **To update:** `git pull`, then `pnpm install` and `pnpm local` again. It rebuilds by itself.

## AI is optional
DM Tool works fully with AI off, and AI is off until you turn it on. To use the AI helpers (ask your campaign, brainstorm, recaps from a transcript, monster ideas), paste your own [Anthropic API key](https://console.anthropic.com) in **Settings → AI assistant**. Requests go straight from your computer to Anthropic and are billed to your key. You can set a monthly spending limit. AI drafts never change your campaign until you approve them.

## Feedback
Use the **Feedback** button at the top of the app. It sends only what you type, the page you were on (with ids removed), your screen size and theme. Nothing from your campaign is sent. You can also [open an issue](https://github.com/carterterickson/dm-tool-app/issues).

## Rules content
DM Tool includes the System Reference Document 5.2.1 only. No other books are included. You can add rules from books you own to your own copy with the importer; they stay on your computer.

## Develop
```
pnpm install
pnpm dev
```
Checks: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:e2e`. The hosted version uses Supabase and Vercel; see `.env.example` and `supabase/README.md`. Decisions are in `docs/adr/`.

## License and credits
DM Tool is free software under the [GNU Affero General Public License v3.0](LICENSE). If you run a changed copy for other people, share your changes the same way.

This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode. DM Tool is not made, approved or endorsed by Wizards of the Coast.

- SRD data loaded from the [5e-bits database](https://github.com/5e-bits/5e-database).
- Homebrew icons by Lorc, Delapouite and other artists at [game-icons.net](https://game-icons.net), under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
- Figtree, Literata and IBM Plex Mono fonts under the SIL Open Font License 1.1.
- Scan reading by Tesseract.js and PDF.js (Apache 2.0).

The full list is on the app's **Credits** page (`/credits`).
