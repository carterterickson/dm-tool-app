import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { io } from "next/cache";
import { z } from "zod";
import { builtDesign } from "@/features/maps/builder/data";
import { LiveMapBuilder } from "@/features/maps/builder/live-builder";
import { TEMPLATES } from "@/features/maps/builder/templates";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Build a map") };

type Props = PageProps<"/w/[worldId]/maps/build">;

export default function BuildMapPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Opening the map maker…" />}>
      <Build {...props} />
    </Suspense>
  );
}

/** ?map=<id> edits a map built here; ?t=<template> starts a new one from that template. */
async function Build({ params, searchParams }: Props) {
  const { worldId } = await params;
  const sp = await searchParams;
  const world = await getWorld(worldId);
  if (!world) notFound();
  const mapId = z.uuid().safeParse(sp.map).success ? (sp.map as string) : null;
  const initial = mapId ? await builtDesign(worldId, mapId) : null;
  if (mapId && !initial) notFound();
  const template = TEMPLATES.find((t) => t.key === sp.t)?.key ?? "crypt";
  // A fresh seed per visit, so "Build here" never starts on the same map twice.
  await io();
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  return <LiveMapBuilder worldId={worldId} initial={initial} mapId={mapId} template={template} seed={seed} />;
}
