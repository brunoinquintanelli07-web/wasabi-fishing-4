/**
 * Establishments that any scene can place. This file has only measures and names,
 * without Three.js, so that collisions, the map and the tests share them.
 *
 * Each plan has its own origin and its customers arrive from +z.
 */
/** "lobo" moves around: the game places it. */
export type VenueKind =
  | "fishmonger" | "tackle" | "casino" | "slots" | "dance" | "dj" | "radio" | "lobo"
  | "secretDoor" | "wasabi" | "plant" | "pastry";

export interface Rect {
  left: number;
  right: number;
  back: number;
  front: number;
}

/** Somewhere that reacts to the F key. */
export interface Venue {
  kind: VenueKind;
  /** Which one, when there are several. */
  id?: number;
  x: number;
  z: number;
  /** How close the player has to be, in metres. */
  radius: number;
  /** What to watch while it works. The height is over the floor. */
  look?: { x: number; y: number; z: number };
  /** Where the map marks it, when it is on another floor. */
  chart?: { x: number; z: number };
}

export interface VenuePlan {
  /** Furniture that blocks the way. */
  blocks: Rect[];
  /** People who block the way. */
  people: { x: number; z: number; radius: number }[];
  /** Where customers stand, relative to the origin. */
  uses: Venue[];
}

export const VENUE_NAMES: Record<VenueKind, string> = {
  fishmonger: "Pescadería",
  tackle: "Tienda de pesca",
  casino: "Casino",
  slots: "Tragamonedas",
  dance: "Boliche",
  dj: "Cabina del DJ",
  radio: "Radio Wasabi",
  lobo: "Jere",
  secretDoor: "Pared",
  wasabi: "Wasabi",
  plant: "Planta",
  pastry: "Pastelería GORDA GAMARRA",
};

/** Counter along z = 0 and the seller behind it. */
export const FISHMONGER = {
  blocks: [{ left: -2.9, right: 2.9, back: -3.5, front: 0 }],
  people: [],
  uses: [{ kind: "fishmonger", x: 0, z: 0.8, radius: 1.7 }],
} satisfies VenuePlan;

export const TACKLE_SHOP = {
  blocks: [{ left: -3.6, right: 3.6, back: -3.5, front: 0 }],
  people: [],
  uses: [{ kind: "tackle", x: 0, z: 0.8, radius: 1.8 }],
} satisfies VenuePlan;

/** Room of 9 x 4.6 metres, open at z = 0: the roulette at the back and the slot machine on a side. */
export const CASINO = {
  blocks: [
    { left: -1.45, right: 1.45, back: -4.9, front: -3 },
    { left: -4.6, right: -3.75, back: -3.7, front: -0.9 },
    { left: 3.75, right: 4.6, back: -3.7, front: -0.9 },
  ],
  people: [],
  uses: [
    { kind: "casino", x: 0, z: -2.3, radius: 1.6, look: { x: 0, y: 2.05, z: -4.56 } },
    { kind: "slots", x: 2.7, z: -2.3, radius: 1.3, look: { x: 4.05, y: 1.45, z: -2.3 } },
  ],
} satisfies VenuePlan;

/** Room of 5.8 x 10.3 metres with the origin at its centre and the booth at the back. */
export const CLUB = {
  blocks: [
    { left: -2.75, right: 2.75, back: -5.2, front: -3.85 },
    { left: -2.6, right: 0.7, back: 4.2, front: 5.2 },
  ],
  people: [
    { x: -1.45, z: -2.1, radius: 0.45 },
    { x: 1.35, z: -2.3, radius: 0.45 },
    { x: 1.65, z: 0.1, radius: 0.45 },
    { x: -1.7, z: 0.6, radius: 0.45 },
  ],
  uses: [
    { kind: "dj", x: 0, z: -3.2, radius: 1.1 },
    // Behind Jere, who dances in the middle of the floor.
    { kind: "dance", x: 0, z: 1.3, radius: 1.3 },
  ],
} satisfies VenuePlan;

/** Counter along z = 0, the seller behind it and tables for the customers. */
export const PASTRY = {
  blocks: [{ left: -2.6, right: 2.6, back: -2.4, front: 0 }],
  people: [
    { x: -3.9, z: 2.6, radius: 0.55 },
    { x: 3.9, z: 2.6, radius: 0.55 },
  ],
  uses: [{ kind: "pastry", x: 0, z: 0.75, radius: 1.7 }],
} satisfies VenuePlan;

export interface PlacedVenue {
  plan: VenuePlan;
  x: number;
  z: number;
  /** Turns the plan half a circle, so that customers arrive from -z. */
  flipped?: boolean;
}

/** Moves a plan to its place in a scene. */
export function placeVenue({ plan, x, z, flipped }: PlacedVenue): VenuePlan {
  const sign = flipped ? -1 : 1;
  const point = <T extends { x: number; z: number }>(it: T): T => ({
    ...it, x: x + it.x * sign, z: z + it.z * sign,
  });
  const use = (it: Venue): Venue => ({ ...point(it), look: it.look && point(it.look) });
  return {
    blocks: plan.blocks.map(({ left, right, back, front }) =>
      flipped
        ? { left: x - right, right: x - left, back: z - front, front: z - back }
        : { left: x + left, right: x + right, back: z + back, front: z + front },
    ),
    people: plan.people.map(point),
    uses: plan.uses.map(use),
  };
}
