"use client";

import { MapWorkspace } from "@/features/maps/map-workspace";
import { sampleCombat } from "../../m1/sample";
import { fakeMapsApi } from "../fake-api";
import { sampleMap, sampleMapState } from "../sample";

export function MapPreview() {
  return <MapWorkspace api={fakeMapsApi} map={sampleMap} initialState={sampleMapState()} sessionId={null} combat={sampleCombat()} backHref="/dev/m4" art={[{ assetId: "p-mira", entityId: "00000000-0000-4000-8000-000000000051", name: "Mira", src: "/dev/portrait-mira.svg", role: "portrait" }, { assetId: "p-brann", name: "Brann Kettle", src: "/dev/portrait-brann.svg", role: "token" }]} />;
}
