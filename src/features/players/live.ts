// Live phone screens (F-10.09): what crosses from the DM's browser to player phones.
// The TV protocol (ADR 0008) is already player-safe; this module only drops what can't
// travel off the DM's machine (blob: URLs) and names the Realtime topics and Storage paths.

import type { DisplayMessage, DisplayScene } from "@/features/display/protocol";

export type PhoneScene = DisplayScene;
export type PhoneFrame = { mapId: string; frame: number; path: string; width: number; height: number };

export type LiveEvent =
  | { type: "scene"; scene: PhoneScene; at: number }
  | { type: "frame"; frame: PhoneFrame }
  | { type: "ping"; x: number; y: number; at: number };

export const tableTopic = (campaignId: string) => `play:${campaignId}`;
export const playerTopic = (campaignId: string, userId: string) => `play:${campaignId}:${userId}`;
export const framePath = (campaignId: string, mapId: string) => `${campaignId}/map-${mapId}.webp`;

const local = (src: string) => src.startsWith("blob:") || src.startsWith("file:");

/** A TV scene made safe to leave the DM's browser. Local-only images become a title card. */
export function toPhoneScene(scene: DisplayScene): PhoneScene {
  if (scene.mode === "model") {
    // Phones get the still render; the turning model stays on the big screen.
    return scene.poster && !local(scene.poster)
      ? { mode: "image", src: scene.poster, caption: scene.caption }
      : { mode: "title", title: scene.caption || "Look at the TV", subtitle: "Your DM is showing a 3D model on the big screen." };
  }
  if (scene.mode === "image" && local(scene.src)) {
    return { mode: "title", title: scene.caption || "Look at the TV", subtitle: "Your DM is showing something on the big screen." };
  }
  if (scene.mode === "handout" && scene.handout.image && local(scene.handout.image)) {
    return { ...scene, handout: { ...scene.handout, image: null } };
  }
  if (scene.mode === "map") {
    return { ...scene, tokens: scene.tokens.map((t) => (t.img && local(t.img) ? { ...t, img: undefined } : t)) };
  }
  return scene;
}

/** What the relay should do with one message from the TV channel. */
export function relayPlan(msg: DisplayMessage, campaignId: string):
  | { kind: "scene"; scene: PhoneScene }
  | { kind: "frame"; path: string; mapId: string; frame: number; width: number; height: number; blob: Blob }
  | { kind: "ping"; x: number; y: number }
  | { kind: "skip" } {
  switch (msg.type) {
    case "scene":
      return { kind: "scene", scene: toPhoneScene(msg.scene) };
    case "frame":
      return { kind: "frame", path: framePath(campaignId, msg.mapId), mapId: msg.mapId, frame: msg.frame, width: msg.width, height: msg.height, blob: msg.blob };
    case "ping":
      return { kind: "ping", x: msg.x, y: msg.y };
    default:
      return { kind: "skip" };
  }
}

/** Reads a stored scene back, ignoring anything malformed. */
export function readScene(json: unknown): PhoneScene | null {
  if (!json || typeof json !== "object" || Array.isArray(json)) return null;
  const mode = (json as { mode?: unknown }).mode;
  return mode === "blackout" || mode === "title" || mode === "image" || mode === "handout" || mode === "initiative" || mode === "map"
    ? (json as PhoneScene)
    : null;
}

export function readFrame(json: unknown): PhoneFrame | null {
  if (!json || typeof json !== "object" || Array.isArray(json)) return null;
  const f = json as Partial<PhoneFrame>;
  return typeof f.path === "string" && typeof f.mapId === "string" && typeof f.frame === "number" ? (f as PhoneFrame) : null;
}

/** The phone keeps the last initiative order even while the TV shows a map. */
export function nextState(
  prev: { scene: PhoneScene | null; initiative: PhoneScene | null },
  scene: PhoneScene,
): { scene: PhoneScene; initiative: PhoneScene | null } {
  return { scene, initiative: scene.mode === "initiative" ? scene : prev.initiative };
}
