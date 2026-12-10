// Initiative and combat tracker state (F-05.03). Pure reducer, unit-tested.
// Follows the 2024 rules: temp HP soaks damage first; a creature at 0 HP that takes damage
// fails a death save (two on a crit); damage at 0 HP that is at least its max HP kills it;
// concentration saves are DC max(10, half the damage), capped at 30.

import { roll, type Rng } from "@/lib/dice";

export type Side = "pc" | "foe" | "ally";
export type Condition = { name: string; rounds?: number; ends?: "start" | "end"; source?: string };
export type Recharge = { name: string; min: number; ready: boolean };

export type Combatant = {
  id: string;
  name: string;
  side: Side;
  init: number | null;
  initBonus: number;
  /** Tie-break: higher Dexterity score goes first. */
  dex: number;
  ac: number | null;
  hp: number;
  hpMax: number;
  temp: number;
  conditions: Condition[];
  concentration: string | null;
  deathSaves: { success: number; fail: number };
  stable?: boolean;
  dead?: boolean;
  entityId?: string;
  compendiumId?: string;
  /** Challenge rating, for the map's difficulty line. */
  cr?: number | null;
  group?: string;
  recharge: Recharge[];
  legendary?: { max: number; used: number };
  note?: string;
};

export type LogEntry = { round: number; text: string; kind?: "damage" | "heal" | "kill" | "crit" | "turn" | "info" | "save" };

export type CombatState = {
  round: number;
  /** Index into the sorted order of the creature whose turn it is; -1 before start. */
  turn: number;
  combatants: Combatant[];
  log: LogEntry[];
  /** Pending concentration check shown as a prompt. */
  prompt?: { id: string; dc: number; text: string } | null;
};

export const emptyCombat = (): CombatState => ({ round: 0, turn: -1, combatants: [], log: [], prompt: null });

export type NewCombatant = Partial<Combatant> & { name: string; side: Side };

let counter = 0;
const uid = () => `c${Date.now().toString(36)}${(counter++).toString(36)}`;

export function makeCombatant(c: NewCombatant): Combatant {
  const hpMax = Math.max(1, c.hpMax ?? c.hp ?? 1);
  return {
    id: c.id ?? uid(),
    name: c.name,
    side: c.side,
    init: c.init ?? null,
    initBonus: c.initBonus ?? 0,
    dex: c.dex ?? 10,
    ac: c.ac ?? null,
    hp: c.hp ?? hpMax,
    hpMax,
    temp: c.temp ?? 0,
    conditions: c.conditions ?? [],
    concentration: c.concentration ?? null,
    deathSaves: c.deathSaves ?? { success: 0, fail: 0 },
    entityId: c.entityId,
    compendiumId: c.compendiumId,
    cr: c.cr,
    group: c.group,
    recharge: c.recharge ?? [],
    legendary: c.legendary,
    note: c.note,
  };
}

/** Initiative order: highest first; ties by Dex score, then PCs before foes, then name. */
export function order(state: CombatState): Combatant[] {
  return [...state.combatants].sort(
    (a, b) =>
      (b.init ?? -99) - (a.init ?? -99) ||
      b.dex - a.dex ||
      Number(b.side === "pc") - Number(a.side === "pc") ||
      a.name.localeCompare(b.name, undefined, { numeric: true }),
  );
}

export function current(state: CombatState): Combatant | undefined {
  return state.turn >= 0 ? order(state)[state.turn] : undefined;
}

/** Defeated foes and allies are skipped; PCs at 0 HP still get turns for death saves. */
// Down foes, the dead, and arrivals still waiting to roll initiative (map "Waiting to join") get no turn.
const skips = (c: Combatant) => c.dead || (c.side !== "pc" && c.hp <= 0) || c.init === null;

export type Action =
  | { type: "add"; combatants: NewCombatant[] }
  | { type: "remove"; id: string }
  | { type: "update"; id: string; patch: Partial<Combatant> }
  | { type: "setInit"; id: string; init: number | null }
  | { type: "rollInit"; onlyMissing?: boolean; rng?: Rng }
  | { type: "start"; rng?: Rng }
  | { type: "next"; rng?: Rng }
  | { type: "prev" }
  | { type: "damage"; id: string; amount: number; crit?: boolean; source?: string }
  | { type: "heal"; id: string; amount: number }
  | { type: "temp"; id: string; amount: number }
  | { type: "addCondition"; id: string; condition: Condition }
  | { type: "removeCondition"; id: string; name: string }
  | { type: "concentrate"; id: string; spell: string | null }
  | { type: "concentrationResult"; id: string; kept: boolean }
  | { type: "deathSave"; id: string; result: "success" | "fail" | "crit" | "critfail" }
  | { type: "useRecharge"; id: string; name: string }
  | { type: "legendary"; id: string; delta: number }
  | { type: "log"; text: string; kind?: LogEntry["kind"] }
  | { type: "reset"; state: CombatState };

const clone = (s: CombatState): CombatState => structuredClone(s);

export function reduce(state: CombatState, action: Action): CombatState {
  const s = clone(state);
  const find = (id: string) => s.combatants.find((c) => c.id === id);
  const log = (text: string, kind?: LogEntry["kind"]) => s.log.push({ round: s.round, text, kind });

  switch (action.type) {
    case "reset":
      return clone(action.state);
    case "add": {
      const cur = current(s);
      for (const c of action.combatants) s.combatants.push(makeCombatant(c));
      // keep the same creature active after re-sorting
      if (cur) s.turn = order(s).findIndex((c) => c.id === cur.id);
      return s;
    }
    case "remove": {
      const cur = current(s);
      s.combatants = s.combatants.filter((c) => c.id !== action.id);
      if (cur && cur.id !== action.id) s.turn = order(s).findIndex((c) => c.id === cur.id);
      else if (s.turn >= s.combatants.length) s.turn = s.combatants.length ? 0 : -1;
      return s;
    }
    case "update": {
      const c = find(action.id);
      if (c) Object.assign(c, action.patch);
      return s;
    }
    case "setInit": {
      const cur = current(s);
      const c = find(action.id);
      if (c) c.init = action.init;
      if (cur) s.turn = order(s).findIndex((x) => x.id === cur.id);
      return s;
    }
    case "rollInit": {
      const rng = action.rng ?? Math.random;
      // A monster group shares one roll (2024 DMG convention for identical creatures).
      const groupRolls = new Map<string, number>();
      for (const c of s.combatants) {
        if (action.onlyMissing && c.init !== null) continue;
        if (c.side === "pc" && action.onlyMissing !== false && c.init !== null) continue;
        if (c.group && groupRolls.has(c.group)) {
          c.init = groupRolls.get(c.group)!;
          continue;
        }
        c.init = roll(`1d20${c.initBonus >= 0 ? "+" : ""}${c.initBonus}`, rng).total;
        if (c.group) groupRolls.set(c.group, c.init);
      }
      return s;
    }
    case "start": {
      if (s.combatants.length === 0) return s;
      s.round = 1;
      s.turn = order(s).findIndex((c) => !skips(c));
      log("Combat started", "info");
      return startOfTurn(s, action);
    }
    case "next": {
      const list = order(s);
      if (!list.length) return s;
      if (s.turn < 0) return reduce(s, { type: "start" });
      endOfTurn(s, list[s.turn]);
      let i = s.turn;
      for (let n = 0; n < list.length; n++) {
        i = (i + 1) % list.length;
        if (i === 0) {
          s.round += 1;
          log(`Round ${s.round}`, "turn");
        }
        if (!skips(list[i])) break;
      }
      s.turn = i;
      return startOfTurn(s, action);
    }
    case "prev": {
      const list = order(s);
      if (s.turn <= 0 && s.round <= 1) return s;
      let i = s.turn;
      for (let n = 0; n < list.length; n++) {
        i = (i - 1 + list.length) % list.length;
        if (i === list.length - 1) s.round = Math.max(1, s.round - 1);
        if (!skips(list[i])) break;
      }
      s.turn = i;
      return s;
    }
    case "damage": {
      const c = find(action.id);
      if (!c || action.amount <= 0) return s;
      let dmg = Math.floor(action.amount);
      const soaked = Math.min(c.temp, dmg);
      c.temp -= soaked;
      dmg -= soaked;
      const wasDown = c.hp <= 0;
      const overflow = dmg - c.hp;
      c.hp = Math.max(0, c.hp - dmg);
      log(`${c.name} takes ${action.amount}${soaked ? ` (${soaked} to temp HP)` : ""}${action.source ? ` from ${action.source}` : ""}`, "damage");
      if (c.side === "pc" || c.side === "ally") {
        if (wasDown && dmg > 0) {
          if (dmg >= c.hpMax) {
            c.dead = true;
            log(`${c.name} dies (massive damage)`, "kill");
          } else {
            c.stable = false;
            c.deathSaves.fail += action.crit ? 2 : 1;
            log(`${c.name} fails ${action.crit ? "two death saves" : "a death save"} from damage`, "save");
            if (c.deathSaves.fail >= 3) {
              c.dead = true;
              log(`${c.name} dies`, "kill");
            }
          }
        } else if (!wasDown && c.hp === 0) {
          if (overflow >= c.hpMax) {
            c.dead = true;
            log(`${c.name} dies (massive damage)`, "kill");
          } else {
            addCond(c, { name: "Unconscious" });
            log(`${c.name} drops to 0 HP`, "kill");
          }
        }
      } else if (!wasDown && c.hp === 0) {
        log(`${c.name} is defeated`, "kill");
      }
      if (c.concentration && dmg + soaked > 0 && !c.dead && c.hp > 0) {
        const dc = Math.min(30, Math.max(10, Math.floor(action.amount / 2)));
        s.prompt = { id: c.id, dc, text: `${c.name}: Constitution save DC ${dc} to keep ${c.concentration}` };
      } else if (c.concentration && (c.hp === 0 || c.dead)) {
        log(`${c.name} loses concentration on ${c.concentration}`, "info");
        c.concentration = null;
      }
      return s;
    }
    case "heal": {
      const c = find(action.id);
      if (!c || c.dead || action.amount <= 0) return s;
      const was = c.hp;
      c.hp = Math.min(c.hpMax, c.hp + Math.floor(action.amount));
      if (was === 0 && c.hp > 0) {
        c.deathSaves = { success: 0, fail: 0 };
        c.stable = false;
        c.conditions = c.conditions.filter((x) => x.name !== "Unconscious");
      }
      log(`${c.name} heals ${c.hp - was}`, "heal");
      return s;
    }
    case "temp": {
      const c = find(action.id);
      // Temp HP doesn't stack: keep the higher.
      if (c) c.temp = Math.max(c.temp, Math.floor(action.amount));
      return s;
    }
    case "addCondition": {
      const c = find(action.id);
      if (c) addCond(c, action.condition);
      return s;
    }
    case "removeCondition": {
      const c = find(action.id);
      if (c) c.conditions = c.conditions.filter((x) => x.name !== action.name);
      return s;
    }
    case "concentrate": {
      const c = find(action.id);
      if (c) c.concentration = action.spell;
      return s;
    }
    case "concentrationResult": {
      const c = find(action.id);
      if (c && !action.kept) {
        log(`${c.name} loses concentration on ${c.concentration}`, "info");
        c.concentration = null;
      }
      s.prompt = null;
      return s;
    }
    case "deathSave": {
      const c = find(action.id);
      if (!c || c.hp > 0 || c.dead) return s;
      if (action.result === "crit") {
        c.hp = 1;
        c.deathSaves = { success: 0, fail: 0 };
        c.conditions = c.conditions.filter((x) => x.name !== "Unconscious");
        log(`${c.name} rolls a 20 and wakes with 1 HP`, "crit");
        return s;
      }
      if (action.result === "success") c.deathSaves.success += 1;
      else c.deathSaves.fail += action.result === "critfail" ? 2 : 1;
      if (c.deathSaves.fail >= 3) {
        c.dead = true;
        log(`${c.name} dies`, "kill");
      } else if (c.deathSaves.success >= 3) {
        c.stable = true;
        c.deathSaves = { success: 0, fail: 0 };
        log(`${c.name} is stable`, "save");
      }
      return s;
    }
    case "useRecharge": {
      const c = find(action.id);
      const r = c?.recharge.find((x) => x.name === action.name);
      if (r) r.ready = false;
      return s;
    }
    case "legendary": {
      const c = find(action.id);
      if (c?.legendary) c.legendary.used = Math.min(c.legendary.max, Math.max(0, c.legendary.used + action.delta));
      return s;
    }
    case "log":
      log(action.text, action.kind);
      return s;
  }
}

function addCond(c: Combatant, cond: Condition) {
  c.conditions = [...c.conditions.filter((x) => x.name !== cond.name), cond];
}

function tickConditions(c: Combatant, when: "start" | "end", s: CombatState) {
  const keep: Condition[] = [];
  for (const cond of c.conditions) {
    if (cond.rounds !== undefined && (cond.ends ?? "end") === when) {
      const left = cond.rounds - 1;
      if (left <= 0) {
        s.log.push({ round: s.round, text: `${cond.name} ends on ${c.name}`, kind: "info" });
        continue;
      }
      keep.push({ ...cond, rounds: left });
    } else keep.push(cond);
  }
  c.conditions = keep;
}

function endOfTurn(s: CombatState, c: Combatant | undefined) {
  if (c) tickConditions(s.combatants.find((x) => x.id === c.id)!, "end", s);
}

function startOfTurn(s: CombatState, action: { rng?: Rng }) {
  const c = current(s);
  if (!c) return s;
  const live = s.combatants.find((x) => x.id === c.id)!;
  tickConditions(live, "start", s);
  if (live.legendary) live.legendary.used = 0;
  for (const r of live.recharge) {
    if (r.ready) continue;
    const d = roll("1d6", action.rng ?? Math.random).total;
    r.ready = d >= r.min;
    s.log.push({ round: s.round, text: `${live.name} ${r.name}: recharge roll ${d}${r.ready ? ", ready" : ""}`, kind: "info" });
  }
  return s;
}

/**
 * HP math box (T-05.03.03): "-14" or "14" damages, "+8" heals, "t5" grants temp HP,
 * and any part can be dice ("-2d6+3", "+2d4+2"). "½" or "/2" halves damage (resistance),
 * "x2" doubles it (vulnerability).
 */
export function parseHpInput(raw: string, rng: Rng = Math.random): { kind: "damage" | "heal" | "temp"; amount: number; detail: string } | null {
  let text = raw.trim().toLowerCase().replace(/\s+/g, "");
  if (!text) return null;
  let kind: "damage" | "heal" | "temp" = "damage";
  if (text.startsWith("+")) {
    kind = "heal";
    text = text.slice(1);
  } else if (text.startsWith("t")) {
    kind = "temp";
    text = text.slice(1);
  } else if (text.startsWith("-")) text = text.slice(1);
  let mult = 1;
  const half = text.match(/(½|\/2)$/);
  if (half) {
    mult = 0.5;
    text = text.slice(0, -half[0].length);
  }
  const dbl = text.match(/x2$/);
  if (dbl) {
    mult = 2;
    text = text.slice(0, -2);
  }
  try {
    const r = roll(text, rng);
    const amount = Math.max(0, Math.floor(r.total * mult));
    const detail = /d/.test(text) ? `${text} = ${r.total}${mult !== 1 ? ` → ${amount}` : ""}` : mult !== 1 ? `${r.total} → ${amount}` : String(amount);
    return { kind, amount, detail };
  } catch {
    return null;
  }
}

/** The 2024 conditions, for the picker (rules text lives in the compendium). */
export const CONDITIONS = [
  "Blinded", "Charmed", "Deafened", "Exhaustion", "Frightened", "Grappled", "Incapacitated",
  "Invisible", "Paralyzed", "Petrified", "Poisoned", "Prone", "Restrained", "Stunned", "Unconscious",
];
