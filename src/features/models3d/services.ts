// The 3D services the DM can send a request to, and each one's quality presets. Pure, so the
// dialog, the log and the server share one list.
import { TRIPO_PRESETS, type TripoPreset } from "./tripo-prompt";
import type { ModelGenerationRow } from "@/lib/supabase/types-models";

export type Service = "tripo" | "rapid";
export const SERVICES: Service[] = ["tripo", "rapid"];
export const SERVICE_LABEL: Record<Service, string> = { tripo: "Tripo", rapid: "Rapid Assets" };

export type RapidPreset = "standard" | "high";

/**
 * Rapid Assets' two 3D qualities. Credits are estimates from rapidassets.ai/pricing (Dec 8 2026):
 * 600 credits make about 17 standard or 9 high-quality models. The log keeps what Rapid reports.
 * High quality works only from a picture (Rapid's generate_3d_model rule).
 */
export const RAPID_PRESETS: Record<RapidPreset, { label: string; credits: number; hint: string; needsPicture: boolean }> = {
  standard: { label: "Standard", credits: 35, hint: "From the picture and the words together.", needsPicture: false },
  high: { label: "High", credits: 65, hint: "Finer shape and texture. Needs the picture.", needsPicture: true },
};

/**
 * A Rapid Assets picture. Credits are an estimate from rapidassets.ai/pricing (Dec 8 2026): 600 credits
 * make about 120 images. The log keeps what Rapid reports.
 */
export const PICTURE_PRESET = { label: "Picture", credits: 5, hint: "Full-body action pose, painted fantasy style." };

export type AnyPreset = TripoPreset | RapidPreset | "picture";

export const serviceOf = (provider: ModelGenerationRow["provider"]): Service => (provider === "rapid" ? "rapid" : "tripo");

/** A preset's name and credits, whichever service it belongs to. */
export function presetInfo(preset: string): { label: string; credits: number; hint: string } {
  if (preset === "picture") return PICTURE_PRESET;
  if (preset in RAPID_PRESETS) return RAPID_PRESETS[preset as RapidPreset];
  return TRIPO_PRESETS[(preset in TRIPO_PRESETS ? preset : "good") as TripoPreset];
}

export const presetKeys = (s: Service): AnyPreset[] => (s === "rapid" ? (Object.keys(RAPID_PRESETS) as RapidPreset[]) : (Object.keys(TRIPO_PRESETS) as TripoPreset[]));
export const defaultPreset = (s: Service): AnyPreset => (s === "rapid" ? "standard" : "good");
