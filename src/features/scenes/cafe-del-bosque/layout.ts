import { fbm, smoothstep } from "../../../components/three/noise.ts";
import type { FishingSpot } from "../../game/types.ts";
import {
  CASINO,
  CLUB,
  FISHMONGER,
  PASTRY,
  placeVenue,
  TACKLE_SHOP,
  type PlacedVenue,
  type Rect,
  type Venue,
} from "../../venues/plans.ts";

/**
 * Measures of the place. No Three.js here: the server uses this file to check
 * where a player casts from and to.
 *
 * Units are metres. The water surface is y = 0, the façade faces +z and its
 * centre is x = 0. Sizes were measured on the front reference photo.
 */
export const BUILDING = {
  left: -10.4,
  right: 11.4,
  back: -16,
  /** Central block with the sign. */
  centre: 4.85,
} as const;

export const DOCK = {
  left: 5.35,
  right: 7.4,
  start: 0.2,
  end: 13,
  height: 0.55,
  platform: { left: 5.35, right: 9.7, end: 16.4, height: 0.62 },
} as const;

/**
 * Inside of the café. The floor continues the one of the right bay, whose back
 * wall has the only door. Each room is given by the faces of its walls.
 */
export const INTERIOR = {
  floor: DOCK.height - 0.02,
  hall: { left: -4.05, right: 11.1, back: -15.7, front: -5.25 },
  /** Corner with the fireplace, open to the hall. */
  nook: { left: 8, right: 11.1, back: -5.25, front: -0.75 },
  /** Behind the wall with the sign. */
  casino: { left: -4.6, right: 4.55, back: -5.25, front: -0.35 },
  club: { left: -10.15, right: -4.35, back: -15.7, front: -5.25 },
  /** Hidden room behind the south wall of the club, in the unused wing. */
  secret: { left: -10.15, right: -4.75, back: -5.15, front: -0.45 },
  /** Openings: `from` and `to` along the wall, and height over the floor. */
  door: { from: 5.5, to: 7, height: 2.08 },
  casinoDoor: { from: -2.3, to: 2.3, height: 2.6 },
  clubDoor: { from: -9.55, to: -7.95, height: 2.2 },
  secretDoor: { from: -6.05, to: -4.95, height: 2.15 },
} as const;

/**
 * The pastry shop, under the ground behind the café. Its stairs go down between
 * both shops and under the back wall. Upstairs nobody walks over it.
 */
export const CELLAR = {
  floor: -2.1,
  /** Height of the room. */
  height: 2.5,
  stairs: { left: 2, right: 3.6, top: -12.4, bottom: -16.4 },
  room: { left: -2.4, right: 8.4, back: -23.6, front: -16.4 },
} as const;

/** The roof of the wings goes down towards the back. */
export const ceilingHeight = (z: number) => 3.98 + (z + 5.25) * 0.045;

export const VENUE_PLACES = {
  fishmonger: { plan: FISHMONGER, x: -1, z: -12.2 },
  tackle: { plan: TACKLE_SHOP, x: 7.3, z: -12.2 },
  casino: { plan: CASINO, x: 0, z: -5.25, flipped: true },
  club: { plan: CLUB, x: -7.25, z: -10.45 },
  pastry: { plan: PASTRY, x: 3, z: -21.1 },
} satisfies Record<string, PlacedVenue>;

const PLACED = Object.values(VENUE_PLACES).map(placeVenue);

/** What the hidden room holds. */
export const SECRET = {
  wasabi: { x: -7.5, z: -1.75 },
  table: { left: -8.15, right: -6.95, back: -3.55, front: -2.85 },
  /** Rows of pots along the walls. */
  plants: [
    [-9.62, -4.3], [-9.65, -3.5], [-9.65, -2.7], [-9.65, -1.85],
    [-9.55, -0.95], [-8.65, -0.9], [-7.75, -0.85], [-6.8, -0.9], [-5.9, -0.9],
    [-5.18, -1.75], [-5.18, -2.65], [-5.18, -3.55],
    [-8.75, -4.68], [-7.8, -4.68], [-6.85, -4.68],
  ] as [x: number, z: number][],
  /** Furniture and rows of plants that block the way. */
  blocks: [
    { left: -10.15, right: -9.2, back: -5.15, front: -0.45 },
    { left: -10.15, right: -4.75, back: -1.3, front: -0.45 },
    { left: -5.6, right: -4.75, back: -3.95, front: -1.3 },
    { left: -9.2, right: -6.45, back: -5.15, front: -4.25 },
  ],
} as const;

/** Past the hidden door, where nobody walks while it is shut. */
export const isBehindSecretDoor = (x: number, z: number) => x < -4.7 && z > -5.5 && z < 0;

/** Radio on a crate at the end of the dock. */
export const RADIO = { x: 9.16, z: 15.35 } as const;

/**
 * The way of Jere, from the middle of the dance floor to the front of the
 * radio: out of the club, across the hall, through the only door and down the dock.
 */
export const LOBO_PATH: [x: number, z: number][] = [
  [-7.25, -11.45], [-5.6, -9.4], [-4.9, -8.75], [-3.4, -8.75], [-2.2, -7.4],
  [2, -7.25], [5.2, -7.05], [6.25, -5.7], [6.25, -3.9], [6.25, -0.6],
  [6.4, 0.9], [6.4, 12.6], [6.9, 14.3], [8.46, 15.1],
];

export const VENUES: Venue[] = [
  // The map marks the pastry shop on its stairs.
  ...PLACED.flatMap(({ uses }) => uses).map((use) =>
    use.kind === "pastry" ? { ...use, chart: { x: 2.8, z: CELLAR.stairs.top } } : use),
  { kind: "radio", x: RADIO.x, z: RADIO.z, radius: 1.5 },
  { kind: "secretDoor", x: -5.5, z: -5.75, radius: 0.85, look: { x: -5.5, y: 1.3, z: -5.25 } },
  { kind: "wasabi", ...SECRET.wasabi, radius: 1.5 },
  ...SECRET.plants.map(([x, z], id): Venue => ({ kind: "plant", id, x, z, radius: 1.15 })),
];

/** Furniture of the hall that does not belong to an establishment. */
export const FURNITURE = {
  coffeeBar: { left: 2.75, right: 4.9, back: -6.35, front: -5.25 },
  fireplace: { left: 10.35, right: 11.1, back: -3.95, front: -2.05 },
  tables: [
    { x: 9.4, z: -8.6, radius: 0.85 },
    { x: 0.4, z: -8.7, radius: 0.85 },
  ],
  armchairs: [
    { x: 9, z: -1.5, radius: 0.45 },
    { x: 9, z: -4.6, radius: 0.45 },
  ],
} as const;

/** The dock over the water, where players can cast. */
const DOCK_AREAS: (Rect & { height: number })[] = [
  // Walkway
  { left: 5.65, right: 7.1, back: 0, front: 13.4, height: DOCK.height },
  // Platform
  { left: 5.65, right: 9.4, back: 13.3, front: 16.1, height: DOCK.platform.height },
];

const indoors = (area: Rect) => ({ ...area, height: INTERIOR.floor });
const inset = ({ left, right, back, front }: Rect) =>
  indoors({ left: left + 0.3, right: right - 0.3, back: back + 0.3, front: front - 0.3 });

/**
 * Where the player's centre can be. Rectangles are already inset from edges,
 * walls and posts, and overlap wherever one leads to the next.
 */
export const WALKABLE: (Rect & { height: number })[] = [
  ...DOCK_AREAS,
  // Right bay of the café and its door
  indoors({ left: 5.2, right: 7.3, back: -4.6, front: 0.1 }),
  indoors({ left: 5.8, right: 6.7, back: -5.7, front: -4.5 }),
  inset(INTERIOR.hall),
  { ...inset(INTERIOR.nook), back: -5.7 },
  inset(INTERIOR.casino),
  indoors({ left: -2, right: 2, back: -5.7, front: -4.8 }),
  inset(INTERIOR.club),
  indoors({ left: -4.8, right: -3.6, back: -9.25, front: -8.25 }),
  // Hidden room and its doorway
  inset(INTERIOR.secret),
  indoors({ left: -5.8, right: -5.2, back: -5.8, front: -4.7 }),
  // Stairs down to the pastry shop, and the shop
  { left: 2.25, right: 3.35, back: CELLAR.room.front - 0.6, front: CELLAR.stairs.top, height: CELLAR.floor },
  { ...inset(CELLAR.room), height: CELLAR.floor },
];

/** Round things that block the way. */
export const OBSTACLES = [
  { x: 9.12, z: 13.62, radius: 0.55 },
  { x: 9.22, z: 14.45, radius: 0.42 },
  { ...RADIO, radius: 0.5 },
];

const CIRCLES = [
  ...OBSTACLES,
  ...FURNITURE.tables,
  ...FURNITURE.armchairs,
  ...PLACED.flatMap(({ people }) => people),
  { ...SECRET.wasabi, radius: 0.35 },
];

/** Rectangular furniture. */
export const BLOCKS: Rect[] = [
  FURNITURE.coffeeBar,
  FURNITURE.fireplace,
  ...PLACED.flatMap(({ blocks }) => blocks),
  ...SECRET.blocks,
  SECRET.table,
];
const SHOULDER = 0.25;

export const SPAWN = { x: 6.9, z: 15.4, lookAt: [-3.2, 1.9, 0] } as const;

const inside = (rect: Rect, x: number, z: number, margin = 0) =>
  x >= rect.left - margin && x <= rect.right + margin &&
  z >= rect.back - margin && z <= rect.front + margin;

/** A wall or a piece of furniture: what flies into it bounces off. */
export function isSolid(x: number, z: number): boolean {
  return !canStand(x, z) && (isIndoors(x, z) || insideBuilding(x, z, 0));
}

export function canStand(x: number, z: number): boolean {
  return (
    WALKABLE.some((rect) => inside(rect, x, z)) &&
    !BLOCKS.some((rect) => inside(rect, x, z, SHOULDER)) &&
    !CIRCLES.some((it) => Math.hypot(x - it.x, z - it.z) < it.radius)
  );
}

/** On the stairs or down in the pastry shop. Null anywhere else. */
function cellarHeight(x: number, z: number): number | null {
  const { stairs, room, floor } = CELLAR;
  if (z < stairs.bottom) return z > room.back ? floor : null;
  if (z > stairs.top || x < stairs.left || x > stairs.right) return null;
  return INTERIOR.floor + (floor - INTERIOR.floor) * ((stairs.top - z) / (stairs.top - stairs.bottom));
}

export function floorHeight(x: number, z: number): number {
  const below = cellarHeight(x, z);
  if (below !== null) return below;
  const heights = WALKABLE.filter((rect) => inside(rect, x, z)).map(
    (rect) => rect.height,
  );
  return heights.length ? Math.max(...heights) : DOCK.height;
}

/** Past the door, under the roof. The right bay is still outside. */
export const isIndoors = (x: number, z: number) => z < -4.9 || (z < 0 && (x < 4.9 || x > 7.7));

/** Whether someone there could see the only door, or see through it. */
export function facesDoor(x: number, z: number): boolean {
  const { door, clubDoor, hall } = INTERIOR;
  if (!isIndoors(x, z)) return true;
  // The casino and the corner of the fireplace are beside its wall.
  if (z > hall.front) return false;
  if (x > hall.left) return true;
  // From the club, only through its own opening.
  return [door.from, door.to].some((edge) => {
    const crossing = z + ((hall.front - z) * (hall.left - x)) / (edge - x);
    return crossing > clubDoor.from && crossing < clubDoor.to;
  });
}

/** On the dock itself, not inside the café. */
export function isOnDock(x: number, z: number, margin = 0): boolean {
  return z > 0.3 && DOCK_AREAS.some((rect) => inside(rect, x, z, margin));
}

/** Corners of the pond with their own fish. They can be seen on the water. */
export const FISHING_SPOTS: FishingSpot[] = [
  {
    id: "camalotes", name: "Los Camalotes", x: -1.2, z: 9, radius: 2.6,
    description: "Hojas flotantes con sombra. Ahí comen las chicas y la carpa, y acecha la tararira.",
    favours: ["mojarra", "castaneta", "carpa", "tararira"],
  },
  {
    id: "tronco", name: "El Tronco Hundido", x: 13.4, z: 8.6, radius: 2.4,
    description: "Un árbol caído. Debajo viven los bagres y la vieja de agua.",
    favours: ["bagre-amarillo", "bagre-negro", "vieja-de-agua"],
  },
  {
    id: "juncal", name: "El Juncal", x: 17.4, z: 18, radius: 2.8,
    description: "Juncos en agua limpia. Pasan bogas y pejerreyes.",
    favours: ["boga", "pejerrey"],
  },
  {
    id: "pozo", name: "El Pozo", x: 3.6, z: 30.4, radius: 3.2,
    description: "Lo más hondo de la laguna. Hay que tirar lejos: dorados, surubíes y, dicen, un manguruyú.",
    favours: ["dorado", "surubi", "manguruyu"],
  },
];

export const spotAt = (x: number, z: number): FishingSpot | undefined =>
  FISHING_SPOTS.find((spot) => Math.hypot(x - spot.x, z - spot.z) <= spot.radius);

/** Open water deep enough for a float. */
export function isFishable(x: number, z: number): boolean {
  const { platform } = DOCK;
  const underDock =
    (x > DOCK.left - 0.2 && x < DOCK.right + 0.2 && z < DOCK.end) ||
    (x > platform.left - 0.2 && x < platform.right + 0.2 &&
      z > DOCK.end - 0.2 && z < platform.end + 0.2);
  // The log fence runs along z = 1.05.
  return shoreDistance(x, z) < -0.5 && z > 1.4 && !underDock;
}

function capsule(
  x: number,
  z: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  radius: number,
) {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.min(
    1,
    Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)),
  );
  return Math.hypot(x - ax - dx * t, z - az - dz * t) - radius;
}

/** Approximate distance to the shoreline: negative in the water. */
export function shoreDistance(x: number, z: number): number {
  const pond = (Math.hypot((x - 5) / 21, (z - 17) / 21) - 1) * 21;
  const front = capsule(x, z, -9, 1.6, 12, 1.6, 2.6);
  const rightSide = capsule(x, z, 13.6, 2, 13.6, -13, 3);
  const wobble = (fbm(x * 0.16 + 40, z * 0.16 + 40, 3) - 0.5) * 4;
  return Math.min(pond + wobble, front, rightSide + wobble * 0.4);
}

export function groundHeight(x: number, z: number): number {
  const shore = shoreDistance(x, z);
  const bumps = (fbm(x * 0.22 + 90, z * 0.22 + 90, 3) - 0.5) * 0.5;
  if (shore < 0) return Math.max(-1.6, shore * 0.42) - 0.04;
  return (
    smoothstep(0, 1.6, shore) * 0.32 +
    smoothstep(1, 26, shore) * 2.1 +
    bumps * smoothstep(0.5, 6, shore) -
    0.04
  );
}

export function insideBuilding(x: number, z: number, margin: number): boolean {
  return (
    x > BUILDING.left - margin &&
    x < BUILDING.right + margin &&
    z > BUILDING.back - margin &&
    z < margin
  );
}
