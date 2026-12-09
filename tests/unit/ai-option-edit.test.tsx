// Every AI suggestion can be edited before it's used (card #426).
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AiOption, FieldAi } from "@/features/ai/field-ai";

vi.mock("@/features/ai/field-suggest", () => ({ suggestFields: vi.fn() }));

afterEach(cleanup);

describe("AiOption edit", () => {
  it("picks the whole text in one click", () => {
    const pick = vi.fn();
    render(<AiOption text="The miller lies about the fire" onPick={pick} />);
    fireEvent.click(screen.getByRole("button", { name: "The miller lies about the fire" }));
    expect(pick).toHaveBeenCalledWith("The miller lies about the fire");
  });

  it("Edit opens a box; the edited text is what gets picked", () => {
    const pick = vi.fn();
    render(<AiOption text="The miller lies about the fire" onPick={pick} useLabel="Add clue" />);
    const edit = screen.getByRole("button", { name: "Edit" });
    expect(edit.getAttribute("aria-describedby") && document.getElementById(edit.getAttribute("aria-describedby")!)?.textContent).toBe("The miller lies about the fire");
    fireEvent.click(edit);
    fireEvent.change(screen.getByLabelText("Edit the suggestion"), { target: { value: "  The miller's wife lies  " } });
    fireEvent.click(screen.getByRole("button", { name: "Add clue" }));
    expect(pick).toHaveBeenCalledWith("The miller's wife lies");
  });

  it("Cancel keeps the AI's words; an empty box can't be used", () => {
    const pick = vi.fn();
    render(<AiOption text="Original" onPick={pick} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Edit the suggestion"), { target: { value: "  " } });
    expect((screen.getByRole("button", { name: "Use this" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Original" }));
    expect(pick).toHaveBeenCalledWith("Original");
  });

  it("Enter confirms, Shift+Enter doesn't", () => {
    const pick = vi.fn();
    render(<AiOption text="One" onPick={pick} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    const box = screen.getByLabelText("Edit the suggestion");
    fireEvent.change(box, { target: { value: "Two" } });
    fireEvent.keyDown(box, { key: "Enter", shiftKey: true });
    expect(pick).not.toHaveBeenCalled();
    fireEvent.keyDown(box, { key: "Enter" });
    expect(pick).toHaveBeenCalledWith("Two");
  });

  it("Save for later saves the edited text", async () => {
    const save = vi.fn(async () => {});
    render(<AiOption text="Idea" onPick={() => {}} onSave={save} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Edit the suggestion"), { target: { value: "Better idea" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save for later" })));
    expect(save).toHaveBeenCalledWith("Better idea");
  });

  it("Save for later after Use this saves the confirmed edit", async () => {
    const save = vi.fn(async () => {});
    render(<AiOption text="Idea" onPick={() => {}} onSave={save} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Edit the suggestion"), { target: { value: "Better idea" } });
    fireEvent.click(screen.getByRole("button", { name: "Use this" }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save for later" })));
    expect(save).toHaveBeenCalledWith("Better idea");
  });

  it("can be turned off where the option isn't text you keep", () => {
    render(<AiOption text="Town | Person: role" onPick={() => {}} editable={false} />);
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });
});

describe("FieldAi passes edits through", () => {
  it("fills the field with the edited option", async () => {
    const pick = vi.fn();
    const call = vi.fn(async () => ({ ok: true as const, options: { name: ["Ysolde Venn", "Marrow", "Pell"] } }));
    render(<FieldAi label="Name" onPick={pick} call={call as never} input={() => ({ worldId: "w", campaignId: "c", kind: "NPC", name: "", summary: "", known: {}, ask: [{ key: "name", label: "Name", hint: "", secret: false, long: false }] })} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Suggest with AI" })));
    fireEvent.click((await screen.findAllByRole("button", { name: "Edit" }))[1]);
    fireEvent.change(screen.getByLabelText("Edit the suggestion"), { target: { value: "Captain Marrow" } });
    fireEvent.click(screen.getByRole("button", { name: "Use this" }));
    expect(pick).toHaveBeenCalledWith("Captain Marrow");
  });
});
