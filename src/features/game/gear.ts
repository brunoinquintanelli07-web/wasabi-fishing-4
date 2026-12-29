/**
 * Rods, reels, lines, hooks and floats, and how they work together. The browser
 * and the server share these rules, so what a player reads is what happens.
 */
import type { Bait } from "./catalog.ts";

/** Weight class. A reel fits rods of its class or heavier, and so does a line on a reel. */
export type WeightClass = 1 | 2 | 3;
export const CLASS_NAMES: Record<WeightClass, string> = { 1: "Liviano", 2: "Mediano", 3: "Pesado" };

interface Part {
  id: string;
  name: string;
  description: string;
  /** Coins. Everybody owns the parts that cost nothing. */
  price: number;
}

export interface Rod extends Part {
  weight: WeightClass;
  /** Longest cast, in metres. */
  reach: number;
  /** Pull that it stands before breaking the line. */
  strength: number;
  color: string;
}

export interface Reel extends Part {
  weight: WeightClass;
  /** Metres of line recovered per second. */
  speed: number;
  /** Metres of line on the spool. */
  capacity: number;
  color: string;
}

export interface Line extends Part {
  weight: WeightClass;
  strength: number;
  /** Fish that do not see it bite sooner. 1 is the most visible. */
  stealth: number;
  color: string;
}

export interface Hook extends Part {
  /** Pull that it stands before opening. */
  strength: number;
  /** How long it holds on a loose line. 1 is the weakest. */
  hold: number;
  /** 0..1: keeps small fish away. */
  size: number;
}

export interface Float extends Part {
  /** Multiplies the time to strike. */
  warning: number;
  /** Shortens the wait. */
  appeal: number;
  /** Metres that its weight adds to the cast. */
  reach: number;
  color: string;
}

export const GEAR = {
  rod: [
    {
      id: "mojarrera", name: "Mojarrera de caña", price: 0, weight: 1,
      description: "Caña tacuara. La primera de todos.",
      reach: 9, strength: 1, color: "#b8925a",
    },
    {
      id: "telescopica", name: "Telescópica", price: 60, weight: 1,
      description: "Fibra liviana. Aguanta bagres y bogas chicas.",
      reach: 12, strength: 1.7, color: "#2f5d50",
    },
    {
      id: "spinning", name: "Spinning de grafito", price: 200, weight: 2,
      description: "Rápida y sensible, para tarariras.",
      reach: 15, strength: 2.7, color: "#8d2f2a",
    },
    {
      id: "baitcasting", name: "Baitcasting", price: 600, weight: 3,
      description: "Nervio de sobra para pelear dorados.",
      reach: 18, strength: 4.1, color: "#27405e",
    },
    {
      id: "surubicera", name: "Surubicera", price: 1500, weight: 3,
      description: "Carbono macizo. No hay pez del río que la quiebre.",
      reach: 22, strength: 6, color: "#1c1c20",
    },
    {
      id: "titan", name: "Titán", price: 3000, weight: 3,
      description: "Carbono y titanio. Hecha para el manguruyú.",
      reach: 24, strength: 8.5, color: "#c9501f",
    },
  ] as const satisfies readonly Rod[],
  reel: [
    {
      id: "reel-de-pasta", name: "Reel de pasta", price: 0, weight: 1,
      description: "Plástico y buena voluntad. Recoge despacio.",
      speed: 1.5, capacity: 24, color: "#4a5250",
    },
    {
      id: "frontal-2000", name: "Frontal 2000", price: 40, weight: 1,
      description: "Chico y suave, con más línea.",
      speed: 1.75, capacity: 30, color: "#2f6d5a",
    },
    {
      id: "frontal-4000", name: "Frontal 4000", price: 140, weight: 2,
      description: "Cinco rulemanes. El reel para todo.",
      speed: 2.05, capacity: 38, color: "#b0372c",
    },
    {
      id: "perfil-bajo", name: "Perfil bajo", price: 420, weight: 3,
      description: "Recoge rápido y aguanta corridas largas.",
      speed: 2.3, capacity: 46, color: "#3d6fa3",
    },
    {
      id: "rotativo", name: "Rotativo de río", price: 900, weight: 3,
      description: "Un guinche dorado, con línea para un surubí enojado.",
      speed: 2.55, capacity: 60, color: "#d3a548",
    },
    {
      id: "multiplicador", name: "Multiplicador", price: 1800, weight: 3,
      description: "Dos velocidades y freno de carbono. Trae hasta el muelle.",
      speed: 2.8, capacity: 80, color: "#8f2d3f",
    },
  ] as const satisfies readonly Reel[],
  line: [
    {
      id: "nylon", name: "Nylon 0,20", price: 0, weight: 1,
      description: "Fino y barato. Cuidado con los tirones.",
      strength: 1, stealth: 1, color: "#e8e4d4",
    },
    {
      id: "monofilamento", name: "Monofilamento 0,30", price: 20, weight: 1,
      description: "Estira un poco y perdona errores.",
      strength: 1.7, stealth: 1.05, color: "#7fc4b8",
    },
    {
      id: "fluorocarbono", name: "Fluorocarbono 0,35", price: 70, weight: 2,
      description: "No se ve abajo del agua: pican antes.",
      strength: 2.7, stealth: 1.3, color: "#c9b8e8",
    },
    {
      id: "multifilamento", name: "Multifilamento 0,28", price: 200, weight: 3,
      description: "Ocho hebras trenzadas. Fuerte, pero se ve.",
      strength: 4.1, stealth: 1.05, color: "#e0b04a",
    },
    {
      id: "trenzado", name: "Trenzado 0,45", price: 500, weight: 3,
      description: "Para remolcar troncos o surubíes.",
      strength: 6, stealth: 1, color: "#6b7f3a",
    },
    {
      id: "acerada", name: "Acerada 0,60", price: 1000, weight: 3,
      description: "Alma de acero forrada. Se ve, pero no hay diente que la corte.",
      strength: 8.5, stealth: 0.95, color: "#93a7b3",
    },
  ] as const satisfies readonly Line[],
  hook: [
    {
      id: "alambre", name: "Anzuelo de alambre", price: 0,
      description: "Se dobla mirándolo, pero pesca.",
      strength: 1, hold: 1, size: 0,
    },
    {
      id: "acero", name: "Anzuelo de acero", price: 30,
      description: "Punta afilada y rebaba firme.",
      strength: 1.7, hold: 1.3, size: 0.12,
    },
    {
      id: "circular", name: "Anzuelo circular", price: 110,
      description: "Se clava solo en la comisura y casi no se suelta.",
      strength: 2.7, hold: 1.7, size: 0.25,
    },
    {
      id: "reforzado", name: "Anzuelo reforzado", price: 190,
      description: "Acero doble, para bocas duras.",
      strength: 4.1, hold: 1.9, size: 0.38,
    },
    {
      id: "forjado", name: "Anzuelo forjado", price: 320,
      description: "Grande y grueso. Los chicos ni lo prueban.",
      strength: 6, hold: 2.2, size: 0.5,
    },
    {
      id: "garra", name: "Garra de titanio", price: 700,
      description: "Más gancho que anzuelo. Solo para gigantes.",
      strength: 8.5, hold: 2.6, size: 0.65,
    },
  ] as const satisfies readonly Hook[],
  float: [
    {
      id: "redonda", name: "Boya redonda", price: 0,
      description: "La de siempre, roja y blanca.",
      warning: 1, appeal: 1, reach: 0, color: "#e2402f",
    },
    {
      id: "pluma", name: "Boya de pluma", price: 25,
      description: "Finita: marca hasta el pique más tímido.",
      warning: 1.35, appeal: 1.1, reach: 0, color: "#f28a2e",
    },
    {
      id: "plomada", name: "Boya con plomo", price: 80,
      description: "Pesa más y vuela más lejos.",
      warning: 1.1, appeal: 1.1, reach: 2, color: "#2f5a8c",
    },
    {
      id: "luminosa", name: "Boya luminosa", price: 220,
      description: "Brilla, y los peces se acercan a mirar.",
      warning: 1.45, appeal: 1.35, reach: 3, color: "#bcd65f",
    },
    {
      id: "sonora", name: "Boya sonora", price: 480,
      description: "Suena como una presa. Se arriman hasta los más viejos.",
      warning: 1.35, appeal: 1.55, reach: 4, color: "#7b4fd0",
    },
  ] as const satisfies readonly Float[],
};

export type Slot = keyof typeof GEAR;
export const SLOTS = Object.keys(GEAR) as Slot[];
export type GearOf = { rod: Rod; reel: Reel; line: Line; hook: Hook; float: Float };

/** The parts in use, by id. */
export type Tackle = Record<Slot, string>;
export const STARTER: Tackle = {
  rod: "mojarrera", reel: "reel-de-pasta", line: "nylon", hook: "alambre", float: "redonda",
};

/** Names of each kind, for messages and tabs. */
export const SLOT_NAMES: Record<Slot, { one: string; many: string }> = {
  rod: { one: "Caña", many: "Cañas" },
  reel: { one: "Reel", many: "Reeles" },
  line: { one: "Tanza", many: "Tanzas" },
  hook: { one: "Anzuelo", many: "Anzuelos" },
  float: { one: "Boya", many: "Boyas" },
};

export const listGear = <S extends Slot>(slot: S) => GEAR[slot] as unknown as readonly GearOf[S][];
export const findGear = <S extends Slot>(slot: S, id: string): GearOf[S] | undefined =>
  listGear(slot).find((part) => part.id === id);
/** The part in use. One that no longer exists counts as the first of its kind. */
export const partOf = <S extends Slot>(tackle: Tackle, slot: S): GearOf[S] =>
  findGear(slot, tackle[slot]) ?? listGear(slot)[0];

export const isOwned = (part: Part, owned: readonly string[]) =>
  part.price === 0 || owned.includes(part.id);

/** What a fight needs to know about the equipment. The server stores it with each cast. */
export interface FightGear {
  strength: number;
  speed: number;
  capacity: number;
  hold: number;
}

/** A whole setup, as one set of numbers. */
export interface Setup extends FightGear {
  reach: number;
  size: number;
  /** Divides the wait for a bite. */
  appeal: number;
  /** Multiplies the time to strike. */
  warning: number;
}

/** Line that has to stay on the spool after the longest cast. */
const RESERVE = 6;

/** Joins the parts. With a lure there is neither float nor hook: it has its own. */
export function assemble(tackle: Tackle, bait: Pick<Bait, "appeal" | "isLure">): Setup {
  const [rod, reel, line] = [partOf(tackle, "rod"), partOf(tackle, "reel"), partOf(tackle, "line")];
  const hook = bait.isLure ? { strength: Infinity, hold: 1.4, size: 0.1 } : partOf(tackle, "hook");
  const float = bait.isLure ? { warning: 1, appeal: 1, reach: 0 } : partOf(tackle, "float");
  return {
    // The weakest part gives in first.
    strength: Math.min(rod.strength, line.strength, hook.strength),
    speed: reel.speed,
    capacity: reel.capacity,
    hold: hook.hold,
    reach: Math.min(rod.reach + float.reach, reel.capacity - RESERVE),
    size: hook.size,
    appeal: bait.appeal * line.stealth * float.appeal,
    warning: float.warning,
  };
}

/** The parts that would give in first. */
export function weakestParts(tackle: Tackle, bait: Pick<Bait, "isLure">): Slot[] {
  const slots = bait.isLure ? (["rod", "line"] as const) : (["rod", "line", "hook"] as const);
  const strength = (slot: (typeof slots)[number]) => partOf(tackle, slot).strength;
  const least = Math.min(...slots.map(strength));
  return slots.filter((slot) => strength(slot) === least);
}

/** Why two parts do not go together, or null. */
export function findMismatch(tackle: Tackle): string | null {
  const [rod, reel, line] = [partOf(tackle, "rod"), partOf(tackle, "reel"), partOf(tackle, "line")];
  if (reel.weight > rod.weight) return `${reel.name} es muy pesado para ${rod.name}. Usá una caña más grande.`;
  if (line.weight > reel.weight) return `${line.name} no entra en ${reel.name}. Usá un reel más grande.`;
  return null;
}

/**
 * Puts a part. A heavier one is rejected if what holds it is too light. A lighter
 * one is accepted, and what no longer fits is replaced by the best owned part.
 */
export function equip(
  tackle: Tackle, slot: Slot, id: string, owned: readonly string[],
): { tackle: Tackle } | { problem: string } {
  const next = { ...tackle, [slot]: id };
  const best = (kind: "reel" | "line", limit: WeightClass) =>
    listGear(kind).findLast((part) => part.weight <= limit && isOwned(part, owned))!.id;
  if (slot === "rod" && partOf(next, "reel").weight > partOf(next, "rod").weight) {
    next.reel = best("reel", partOf(next, "rod").weight);
  }
  if ((slot === "rod" || slot === "reel") && partOf(next, "line").weight > partOf(next, "reel").weight) {
    next.line = best("line", partOf(next, "reel").weight);
  }
  const problem = findMismatch(next);
  return problem ? { problem } : { tackle: next };
}
