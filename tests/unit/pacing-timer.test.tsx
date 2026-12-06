import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PacingTimer } from "@/features/cockpit/pacing-timer";

afterEach(cleanup);

describe("PacingTimer pause", () => {
  it("undoes a failed pause and says so beside the button", async () => {
    vi.useFakeTimers();
    const onSave = vi.fn(() => Promise.reject(new Error("offline")));
    render(<PacingTimer sessionId="s1" startedAt={new Date(Date.now() - 30 * 60000).toISOString()} onSave={onSave} />);
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    vi.useRealTimers();
    const group = screen.getByRole("group", { name: "Time played" });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    });
    expect(onSave).toHaveBeenCalledWith("s1", expect.objectContaining({ pausedAt: expect.any(Number) }));
    expect(group.textContent).toContain("Couldn’t save the pause");
    expect(screen.getByRole("button", { name: "Pause" }).getAttribute("aria-pressed")).toBe("false");
  });
});
