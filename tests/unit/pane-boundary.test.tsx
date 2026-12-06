// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PaneBoundary } from "@/components/ui/pane-boundary";

let broken = true;
function Flaky() {
  if (broken) throw new Error("boom");
  return <p>Combat is fine</p>;
}

describe("PaneBoundary (T-14.07.01)", () => {
  it("shows a local error with Try again, and recovers without touching siblings", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <div>
        <PaneBoundary name="Combat">
          <Flaky />
        </PaneBoundary>
        <p>Dice still here</p>
      </div>,
    );
    expect(screen.getByRole("alert").textContent).toContain("Combat hit a problem.");
    expect(screen.getByText("Dice still here")).toBeTruthy();
    broken = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByText("Combat is fine")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    err.mockRestore();
  });
});
