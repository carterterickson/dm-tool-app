import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const db = { prep: {} as Record<string, unknown>, rpcError: null as null | { code: string; message: string }, calls: [] as string[] };
vi.mock("@/features/worlds/data", () => ({
  requireUser: async () => ({
    supabase: {
      rpc: async (_fn: string, a: { p_set: Record<string, unknown>; p_drop: string[] }) => {
        db.calls.push("rpc");
        if (db.rpcError) return { data: null, error: db.rpcError };
        const next: Record<string, unknown> = { ...db.prep, ...a.p_set };
        for (const k of a.p_drop) delete next[k];
        db.prep = next;
        return { data: next, error: null };
      },
      from: () => ({
        select: () => ({ eq: () => ({ single: async () => { db.calls.push("read"); return { data: { prep: db.prep }, error: null }; } }) }),
        update: (v: { prep: Record<string, unknown> }) => ({ eq: async () => { db.calls.push("write"); db.prep = v.prep; return { error: null }; } }),
      }),
    },
  }),
}));

const PC = "00000000-0000-4000-8000-000000000001";
const { patchPrep } = await import("@/features/sessions/patch-prep");

beforeEach(() => {
  db.prep = { sections: [], clock: 600, attendance: { [PC]: "present" }, extra: 1 };
  db.rpcError = null;
  db.calls = [];
});

describe("patchPrep", () => {
  it("changes only the given keys, in one database call", async () => {
    const saved = await patchPrep("id", { attendance: { [PC]: "late" } });
    expect(db.calls).toEqual(["rpc"]);
    expect(saved.attendance).toEqual({ [PC]: "late" });
    expect(db.prep).toMatchObject({ clock: 600, extra: 1 });
  });

  it("drops keys asked for", async () => {
    db.prep.plannedEnd = 1200;
    await patchPrep("id", { clock: 30 }, ["plannedEnd"]);
    expect(db.prep).not.toHaveProperty("plannedEnd");
    expect(db.prep.clock).toBe(30);
  });

  it("falls back to read and write before the migration is applied", async () => {
    db.rpcError = { code: "PGRST202", message: "not found" };
    const saved = await patchPrep("id", { attendance: { [PC]: "absent" } });
    expect(db.calls).toEqual(["rpc", "read", "write"]);
    expect(saved.clock).toBe(600);
    expect(db.prep).toMatchObject({ attendance: { [PC]: "absent" }, extra: 1 });
  });

  it("surfaces other database errors", async () => {
    db.rpcError = { code: "42501", message: "permission denied" };
    await expect(patchPrep("id", { clock: 1 })).rejects.toThrow("permission denied");
  });
});
