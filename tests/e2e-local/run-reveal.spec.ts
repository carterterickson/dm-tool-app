import { expect, test, type APIRequestContext } from "@playwright/test";

// Stage 4 proof: Reveal in Run makes a DM-only entry appear in the player view.
// Runs on the local app (real Postgres, migrations and RLS); the player wiki is the
// server-filtered player_wiki() function, so nothing is hidden in the browser.
const ENGINE = `http://127.0.0.1:${process.env.LOCAL_DB_PORT ?? 54399}`;

async function rest(request: APIRequestContext) {
  const { access_token } = await (await request.get(`${ENGINE}/__session`)).json();
  const headers = { apikey: "local-publishable-key", Authorization: `Bearer ${access_token}`, "content-type": "application/json" };
  const get = async (path: string) => (await request.get(`${ENGINE}/rest/v1/${path}`, { headers })).json();
  const patch = async (path: string, data: unknown) => request.patch(`${ENGINE}/rest/v1/${path}`, { headers, data });
  const rpc = async (fn: string, data: unknown) => (await request.post(`${ENGINE}/rest/v1/rpc/${fn}`, { headers, data })).json();
  return { get, patch, rpc };
}

test("Reveal in Run puts a DM-only entry in the players' wiki", async ({ page, request, isMobile }) => {
  await page.goto("/worlds");
  await page.getByRole("button", { name: /Load sample world|Reset sample world/ }).click();
  await page.waitForURL(/\/w\/[^/]+\/c\//, { timeout: 60_000 });

  const db = await rest(request);
  const [world] = await db.get("worlds?select=id,campaigns(id)&name=eq.Sample:%20The%20Saltmarch");
  const W = world.id as string;
  const C = world.campaigns[0].id as string;
  const [chapel] = await db.get(`entities?select=id,name&world_id=eq.${W}&name=eq.The%20Sunken%20Chapel`);
  const blocks: { id: string }[] = await db.get(`entities?select=id&world_id=eq.${W}&type=eq.block&order=name&limit=2`);
  const [session] = await db.get(`sessions?select=id,prep&campaign_id=eq.${C}&number=eq.5`);

  // Hidden from players to start with.
  const before: { id: string }[] = await db.rpc("player_wiki", { p_campaign: C });
  expect(before.some((e) => e.id === chapel.id)).toBe(false);

  // Prep (Stage 3) writes tonight's blocks; set them here.
  await db.patch(`sessions?id=eq.${session.id}`, { prep: { ...(session.prep ?? {}), blocks: { order: [blocks[0].id], spares: blocks.slice(1).map((b) => b.id) } } });

  await page.goto(`/w/${W}/c/${C}/s/${session.id}/run`);
  await expect(page.getByRole("article", { name: "Block in play" })).toBeVisible();
  if (isMobile) {
    await page.getByText("Lore moments and wiki").click();
    await page.getByLabel("Search the wiki").fill("Sunken Chapel");
  } else {
    // Laptop guide (#464): Look up pins the entry, and its card has Reveal.
    await page.getByRole("button", { name: /Wiki, rules, NPCs/ }).click();
    await page.getByLabel("Search lore and rules").fill("Sunken Chapel");
    await page.locator("#cockpit-search ~ ul button").filter({ has: page.getByText("The Sunken Chapel", { exact: true }) }).click();
  }
  const reveal = page.getByRole("button", { name: "Reveal The Sunken Chapel to players" });
  await reveal.click();
  await expect(reveal).toHaveText("Revealed ✓");

  // The players' wiki (server-filtered) now has it.
  const after: { id: string }[] = await db.rpc("player_wiki", { p_campaign: C });
  expect(after.some((e) => e.id === chapel.id)).toBe(true);
  await page.goto(`/play/${C}/wiki`);
  await expect(page.getByText("The Sunken Chapel").first()).toBeVisible();
});
