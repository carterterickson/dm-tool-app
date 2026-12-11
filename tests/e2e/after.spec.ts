import { expect, test } from "@playwright/test";

test("after the session: cooldown → recap → one world update accepted → back to the shelf", async ({ page }, info) => {
  const phone = info.project.name === "phone";
  await page.goto("/dev/m2/after");
  await expect(page.getByRole("heading", { name: "1. Recording and transcript" })).toBeVisible();
  await page.getByRole("button", { name: "Skip, no transcript" }).click();

  // Cooldown: each player's star and wish, then the DM's three questions.
  await expect(page.getByRole("heading", { name: "2. Cooldown" })).toBeVisible();
  await expect(page.getByText("Tamsin")).toBeVisible();
  await expect(page.getByText("missed it")).toBeVisible();
  await page.getByLabel("Rook: star").fill("Carrying Brann out of the fire");
  await page.getByLabel("Mira: wish").fill("More time with the patron");
  await page.getByLabel(/^Best moment/).fill("Rook kicking the door down");
  await page.getByRole("button", { name: "Next: Recap" }).click();

  // Recap: drafted without AI from the log, taps and cooldown, then edited.
  await expect(page.getByRole("heading", { name: "3. Recap" })).toBeVisible();
  await expect(page.getByText("Reads 3 outcome taps from Run")).toBeVisible();
  await page.getByRole("button", { name: "Draft without AI" }).click();
  const recap = page.getByLabel(/^Recap/);
  await expect(recap).toHaveValue(/Scenes\. Fire at the Drowned Eel: Brann saved \(Rook carried him out\)/);
  await expect(recap).toHaveValue(/Best moment\. Rook kicking the door down/);
  // The AI draft adds world update cards from the transcript and taps.
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Draft with AI" }).click();
  await expect(page.getByRole("status").filter({ hasText: "2 world updates added to the next step. 2 new names to add to your wiki." })).toBeVisible();
  // The DM edits plain names (review #351); players still get wiki links.
  await expect(recap).toHaveValue(/docked at Duskport as/);
  await expect(recap).not.toHaveValue(/@\[|\*\*/);
  await recap.fill(`${await recap.inputValue()}\n\nNext time: the marsh.`);
  await expect(page.getByText("How players will see it").locator("..").getByRole("link", { name: "Duskport" })).toBeVisible();
  // Typing @ searches the wiki and links the pick (review #413).
  await recap.press("End");
  await recap.pressSequentially(" Ask @Ysol");
  const menu = page.getByRole("listbox", { name: "Link to" });
  // Players read the recap, so unrevealed secrets are not offered.
  await expect(menu.getByText("Ysolde set the fire")).toHaveCount(0);
  await menu.getByRole("button", { name: /Ysolde Varn/ }).click();
  await expect(menu).toHaveCount(0);
  await expect(recap).toHaveValue(/Ask Ysolde Varn $/);
  await expect(recap).not.toHaveValue(/@/);
  await expect(page.getByText("How players will see it").locator("..").getByRole("link", { name: "Ysolde Varn" })).toBeVisible();
  await page.getByRole("button", { name: "Next: World" }).click();

  // World updates one by one: the planned reveal on a played block comes first.
  await expect(page.getByRole("heading", { name: "4. World updates" })).toBeVisible();
  const card = page.getByRole("article", { name: /World update 1 of/ });
  await expect(card.getByText("Secret revealed")).toBeVisible();
  // Progress dots: one per card, current one ringed (review #452).
  await expect(card.getByTestId("update-dots").locator("span")).toHaveCount(await card.getAttribute("aria-label").then((l) => Number(l?.match(/of (\d+)/)?.[1])));
  await expect(card.getByRole("heading", { name: "Captain Marrow is alive and hiding in the marsh" })).toBeVisible();
  await card.getByRole("button", { name: "Reveal to players" }).click();
  await expect(page.getByRole("article", { name: /World update 2 of/ })).toBeVisible();
  await page.getByText(/Answered \(1\)/).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Captain Marrow is alive" })).toContainText("Done");
  // The clock card from the AI draft is in the stack too.
  await expect(page.getByRole("article", { name: /World update 2 of/ }).getByRole("heading")).toHaveText(/Old Pell|Tide Guild/);
  // New in the world (usage test pick): names from tonight the wiki doesn't have, one tap each.
  const fresh = page.getByRole("region", { name: "New in the world" });
  await expect(fresh).toContainText("2 not in your wiki yet");
  await fresh.getByRole("button", { name: "Add Brother Vael" }).click();
  await expect(fresh.getByRole("listitem").filter({ hasText: "Brother Vael" })).toContainText("Added");
  await fresh.getByRole("button", { name: "Skip Cracked obsidian key" }).click();
  await expect(fresh).toContainText("All answered");

  if (phone) await page.getByLabel("Go to step").selectOption("share");
  else await page.getByRole("navigation", { name: "After the session steps" }).getByRole("button", { name: "Share with players" }).click();
  await expect(page.getByRole("heading", { name: "5. Share with players" })).toBeVisible();
  await expect(page.getByText(/Missed tonight:\s*Tamsin/)).toBeVisible();
  await page.getByRole("region", { name: "5. Share with players" }).getByRole("button", { name: "Share with players" }).click();
  await expect(page.getByText("Shared. Players see it in their portal.")).toBeVisible();

  await page.getByRole("button", { name: "Next: Shelf" }).click();
  await expect(page.getByRole("heading", { name: "6. Back to the shelf" })).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Squeeze the ferryman" })).toHaveCount(0);
  await page.getByRole("radiogroup", { name: "The guild's counter-offer" }).getByRole("radio", { name: "Next session" }).click();
  await page.getByRole("radiogroup", { name: "Eels in the sluice" }).getByRole("radio", { name: "Leave on shelf" }).click();
  await expect(page.getByRole("radiogroup", { name: "The guild's counter-offer" }).getByRole("radio", { name: "Next session" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("radiogroup", { name: "Who burned the mill?" }).getByRole("radio", { name: "Bring back" }).click();
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page).toHaveURL(/\/dev\/m2\/remember$/);
});

test("after: renown moves on its own after the session, each with why, and Undo or Change", async ({ page }) => {
  await page.goto("/dev/m2/after");
  // Renown sits inside the World updates step, not above every step (review #452).
  await expect(page.getByRole("region", { name: "Renown changes" })).toHaveCount(0);
  const pick = page.getByRole("combobox", { name: "Go to step" });
  if (await pick.isVisible()) await pick.selectOption("updates");
  else await page.getByRole("button", { name: "World updates" }).click();
  await expect(page.getByRole("heading", { name: "4. World updates" })).toBeVisible();
  const r = page.getByRole("region", { name: "Renown changes" });
  const guild = r.getByRole("listitem", { name: "The Tide Guild" });
  await expect(guild).toContainText("+1 after session 5");
  await expect(guild).toContainText("They sided with the dockers");
  await expect(guild).toContainText("+4 · known");
  await guild.getByRole("button", { name: "Undo" }).click();
  await expect(guild).toContainText("0 after session 5");
  await expect(guild).toContainText("+3 · known");
  await guild.getByRole("button", { name: "Redo" }).click();
  await expect(guild).toContainText("+4 · known");
  const fen = r.getByRole("listitem", { name: "House Fenmoor" });
  await fen.getByRole("button", { name: "Change…" }).click();
  await fen.getByLabel("Change House Fenmoor").selectOption("-2");
  await expect(fen).toContainText("-2 after session 5");
  await expect(fen).toContainText("-2 · distrusted");
});
