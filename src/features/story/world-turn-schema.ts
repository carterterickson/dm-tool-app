import { z } from "zod";

/** What the World turn sends to applyWorldTurn when the DM approves events. */
const effect = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("tick"), clock: z.uuid(), by: z.number().int().min(-12).max(12) }),
  z.object({ kind: z.literal("portent"), front: z.uuid() }),
  z.object({ kind: z.literal("status"), entity: z.uuid(), status: z.string().max(40) }),
  // NPC agendas (F-07.06) may only touch their agenda fields. Partial: an agenda move often sets
  // only one or two of them (zod 4's z.record with enum keys demands all three, #299).
  z.object({ kind: z.literal("field"), entity: z.uuid(), values: z.partialRecord(z.enum(["next_moves", "whereabouts", "mood"]), z.string().max(4000)) }),
]);
export const approvedEvents = z.array(
  z.object({ text: z.string().trim().min(1).max(200), source: z.uuid().nullable(), effects: z.array(effect).max(10), rumor: z.boolean(), secret: z.boolean().optional() }),
).max(100);
