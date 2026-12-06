# DM Tool

A free, all-in-one tool for running tabletop RPG campaigns: worldbuilding, session prep, running the table, maps, handouts and remembering what happened.

Made by a DM, not a software engineer. It was built with AI coding tools, so ideas, bug reports and code suggestions are all welcome.

## Screenshots
All from the built-in sample world, *The Saltmarch*. They follow your GitHub light or dark theme.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/1-run-dark.jpg">
  <img src="docs/screenshots/1-run-light.jpg" alt="Run a session: the current scene, read-aloud text, quick notes and the clock" width="720">
</picture>

*Run a session: the current scene, read-aloud text, quick notes and the clock.*

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/3-home-dark.jpg">
  <img src="docs/screenshots/3-home-light.jpg" alt="Campaign home: next session, last recap, open threads and the world turn" width="720">
</picture>

*Campaign home: next session, last recap, open threads and the world turn.*

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/2-prep-dark.jpg">
  <img src="docs/screenshots/2-prep-light.jpg" alt="Prep in 75 minutes: 12 timed steps, from looking back to NPC cards" width="720">
</picture>

*Prep in 75 minutes: 12 timed steps, from looking back to NPC cards.*

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/4-npc-dark.jpg">
  <img src="docs/screenshots/4-npc-light.jpg" alt="NPC pages: lines they'll say, mood and wants, with DM-only notes kept from players" width="720">
</picture>

*NPC pages: lines they'll say, mood and wants, with DM-only notes kept from players.*

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/5-map-dark.jpg">
  <img src="docs/screenshots/5-map-light.jpg" alt="Maps from the whole region down to a single room" width="720">
</picture>

*Maps from the whole region down to a single room.*

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/7-remember-dark.jpg">
  <img src="docs/screenshots/7-remember-light.jpg" alt="Remember: last session, a read-aloud recap for next time and consequences coming due" width="720">
</picture>

*Remember: last session, a read-aloud recap for next time and consequences coming due.*

## Download the desktop app
No account, nothing to set up. Your campaigns are saved on your computer.

1. Open the [latest release](https://github.com/carterterickson/dm-tool-app/releases/latest) and download the file for your computer:
   - **Mac with an Apple chip (M1 or newer):** the file ending in `mac-arm64.dmg`
   - **Mac with an Intel chip:** the file ending in `mac-x64.dmg` (not sure? Apple menu > About This Mac)
   - **Windows 10 or 11:** the file ending in `windows-setup.exe`
2. Install it: on a Mac, open the `.dmg` and drag DM Tool into Applications. On Windows, run the setup file.
3. Open it. The first start takes about a minute and needs the internet once, to load the free SRD rules. Player phones and a TV on another device are still in development, as in the version below.

### Opening it the first time
These downloads aren't signed by Apple or Microsoft. Signing costs money every year, and DM Tool is free. So your computer warns you the first time you open it. That's expected; after the first time it opens normally.

**Mac:** you'll see *"DM Tool" Not Opened* (or *can't be opened because Apple cannot check it*). Click **Done**, then:
1. Open **System Settings > Privacy & Security**.
2. Scroll down to the message about DM Tool and click **Open Anyway**.
3. Enter your Mac password, then click **Open Anyway** again.

If you're comfortable with Terminal, this does the same thing: `xattr -dr com.apple.quarantine "/Applications/DM Tool.app"`

**Windows:** you'll see *Windows protected your PC*. Click **More info**, then **Run anyway**. Your browser may also ask you to keep the download; choose **Keep**.

**Where your data is:** Mac `~/Library/Application Support/DM Tool/data`, Windows `%APPDATA%\DM Tool\data`. Back that folder up to keep your campaigns safe. To update, download the new version and install it over the old one; your data stays.

## Run it from the code (no account needed)
For people who'd rather run the source. Needs [Node.js 20+](https://nodejs.org) and [pnpm](https://pnpm.io/installation).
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
Checks: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:e2e`.

Desktop app: `pnpm install --config.node-linker=hoisted`, then `node scripts/desktop/assemble.mjs`, then `cd desktop && npm ci && npm run dist` (builds for the computer you're on; `npm start` runs it unpackaged). Releases are built by the **Desktop app** workflow in Actions. The hosted version uses Supabase and Vercel; see `.env.example` and `supabase/README.md`. Decisions are in `docs/adr/`.

## License and credits
DM Tool is free software under the [GNU Affero General Public License v3.0](LICENSE). If you run a changed copy for other people, share your changes the same way.

This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode. DM Tool is not made, approved or endorsed by Wizards of the Coast.

- SRD data loaded from the [5e-bits database](https://github.com/5e-bits/5e-database).
- Homebrew icons by Lorc, Delapouite and other artists at [game-icons.net](https://game-icons.net), under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
- Figtree, Literata and IBM Plex Mono fonts under the SIL Open Font License 1.1.
- Scan reading by Tesseract.js and PDF.js (Apache 2.0).

The full list is on the app's **Credits** page (`/credits`).
