// The @-mention menu lists Library entries and inserts a link or an embed (T-12.10).
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const LANCE = "00000000-0000-4000-8000-0000000000a1";
vi.mock("@/features/library/actions", () => ({
  searchLibrary: vi.fn(async () => [
    {
      id: LANCE,
      kind: "spell",
      name: "Ember Lance",
      summary: "Level 2 Evocation",
    },
  ]),
}));
vi.mock("@/features/lore/actions", () => ({ createStub: vi.fn() }));

const { MentionTextarea } = await import("@/features/lore/mention-textarea");

async function typeMention(value: string) {
  let v = "";
  render(
    <MentionTextarea
      label="Notes"
      index={[]}
      worldId="w"
      value={value}
      onChange={(x) => (v = x)}
    />,
  );
  const box = screen.getByLabelText("Notes") as HTMLTextAreaElement;
  box.setSelectionRange(value.length, value.length);
  fireEvent.click(box);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 300));
  });
  return () => v;
}

describe("Library entries in the mention menu", () => {
  afterEach(cleanup);
  it("links a spell by its Library id", async () => {
    const out = await typeMention("They carry @Ember");
    fireEvent.click(screen.getByText("Ember Lance"));
    expect(out()).toBe(`They carry @[Ember Lance](lib:${LANCE}) `);
    // The box itself shows only the name.
    expect((screen.getByLabelText("Notes") as HTMLTextAreaElement).value).toBe("They carry Ember Lance ");
  });

  it("embeds a spell card on a line of its own", async () => {
    const out = await typeMention("Signature spell: @Ember");
    fireEvent.click(screen.getByRole("button", { name: "Embed Ember Lance" }));
    expect(out()).toBe("Signature spell: \n[[spell:Ember Lance]]\n");
  });
});
