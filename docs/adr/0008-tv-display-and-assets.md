# ADR 0008 · TV display, battle maps and asset storage

- Status: Proposed (2026-12-02, Claude; for Carter's review in the M4 PR)
- Closes: T-00.01.04 (decision P4) for battle maps; shapes F-08.03–F-08.05, F-09.01

## Decisions
1. **The TV is a second window of the DM's own browser.** The cockpit or map page opens `/tv`; Carter casts that tab (Chromecast/AirPlay) or drags it to an HDMI screen. Messages travel over `BroadcastChannel`: no server, no Supabase Realtime quota, a few milliseconds per message.
2. **The TV only receives player-safe data, built in the DM's browser.** Maps arrive as a pre-fogged image (fog baked into a canvas frame), so unrevealed pixels never reach the TV. Tokens are filtered (no hidden tokens, none under fog) and HP is a band (healthy, bloodied, down), never numbers. Unit tests in `tests/unit/maps.test.ts` check this.
3. **Battle maps render as SVG, not Konva.** SVG keeps the map crisp at any zoom, needs no new dependency, and stays testable by role and label. Fog uses an SVG mask for the DM (translucent) and a canvas bake for the TV (opaque). Revisit if maps with hundreds of tokens get slow.
4. **Assets live in a private Supabase Storage bucket** (`assets`, path `<world_id>/...`), guarded by RLS on `storage.objects`. Images shrink to WebP in the browser before upload (2,400 px; battle maps 6,000 px; 360 px thumbnails). Uploads cap at 25 MB. A storage meter shows use against the 1 GB Supabase Free limit.

## Not yet
- A TV on a separate device (smart-TV browser, a player's tablet) needs a pairing code and Supabase Realtime. Deferred: casting covers the in-person table, and M5 (player portal) will need a server-side frame path anyway.
- World maps with pins (Leaflet, F-08.01) and dynamic lighting (F-08.08) are separate work.

## Addendum: TV on another device (pairing code)

- `/tv` shows a six-character code (31-letter alphabet, no 0/O/1/I/L). The DM types it once under
  "TV on another device"; the browser remembers it and mirrors every TV message to a Supabase Realtime
  **broadcast** channel `dm-tv-<code>`. The TV keeps its code across reloads and says hello to get the
  current scene back.
- Broadcast writes nothing to the database and fits the free tier. The TV needs no sign-in.
- Only player-safe messages travel (the same ones the same-browser TV gets): pre-fogged frames, visible
  tokens, health bands. Anyone who guessed a live code would see what the players already see.
- Map frames are shrunk to 1600 px, base64-encoded and split into 120 KB chunks (broadcast payloads cap
  near 256 KB); at most two frames a second go out, always the latest.
- Tests use a BroadcastChannel stand-in (`/tv?wire=local`, and on `/dev` pages) so chunking and pairing
  run without a network. The Realtime path itself is unverified until tried against the real project.
