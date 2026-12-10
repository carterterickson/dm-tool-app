// Guided Run's music corner (#464): untagged sounds stay playable (Codex on #527).
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MiniPlayer } from "@/features/audio/mini-player";
import type { MoodRow } from "@/features/audio/links";

afterEach(cleanup);
beforeEach(() => {
  // jsdom has no media playback.
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});

describe("MiniPlayer", () => {
  it("offers untagged sounds under other, after the moods", () => {
    const sounds: MoodRow[] = [
      { id: "a", name: "Harbor fog", fields: { url: "https://example.com/fog.mp3" } },
      { id: "b", name: "Fight drums", fields: { url: "https://example.com/drums.mp3", mood: "combat" } },
    ];
    render(<MiniPlayer sounds={sounds} moods={["tense", "combat"]} />);
    const options = screen.getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["No music", "combat", "other"]);
  });
  it("plays when every sound is untagged", () => {
    render(<MiniPlayer sounds={[{ id: "a", name: "Harbor fog", fields: { url: "https://example.com/fog.mp3" } }]} moods={["tense"]} />);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["No music", "other"]);
  });
  it("stops at the end of a single track when loop is off", () => {
    const { container } = render(<MiniPlayer sounds={[{ id: "a", name: "Fog", fields: { url: "https://example.com/fog.mp3", mood: "tense" } }]} moods={["tense"]} />);
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    fireEvent.click(screen.getByRole("button", { name: "Loop this track" }));
    expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy();
    fireEvent.ended(container.querySelector("audio")!);
    expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
  });
  it("disables Mute for an embedded link it can't silence", () => {
    render(<MiniPlayer sounds={[{ id: "a", name: "Storm", fields: { url: "https://www.youtube.com/watch?v=abcdefghijk", mood: "tense" } }]} moods={["tense"]} />);
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect((screen.getByRole("button", { name: "Mute" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
