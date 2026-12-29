import { fbm, smoothstep } from "../../../components/three/noise.ts";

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

type Rect = { left: number; right: number; back: number; front: number };

/**
 * Where the player's centre can be. Rectangles are already inset from edges,
 * walls and posts, and overlap wherever one leads to the next.
 */
export const WALKABLE: (Rect & { height: number })[] = [
  // Right bay of the café
  { left: 5.2, right: 7.3, back: -4.55, front: 0.1, height: DOCK.height - 0.02 },
  // Walkway
  { left: 5.65, right: 7.1, back: 0, front: 13.4, height: DOCK.height },
  // Platform
  { left: 5.65, right: 9.4, back: 13.3, front: 16.1, height: DOCK.platform.height },
];

/** Things standing on the platform, as circles that block the way. */
export const OBSTACLES = [
  { x: 9.12, z: 13.62, radius: 0.55 },
  { x: 9.22, z: 14.45, radius: 0.42 },
];

export const SPAWN = { x: 6.9, z: 15.4, lookAt: [-3.2, 1.9, 0] } as const;

const inside = (rect: Rect, x: number, z: number, margin = 0) =>
  x >= rect.left - margin && x <= rect.right + margin &&
  z >= rect.back - margin && z <= rect.front + margin;

export function canStand(x: number, z: number): boolean {
  return (
    WALKABLE.some((rect) => inside(rect, x, z)) &&
    !OBSTACLES.some((it) => Math.hypot(x - it.x, z - it.z) < it.radius)
  );
}

export function floorHeight(x: number, z: number): number {
  const heights = WALKABLE.filter((rect) => inside(rect, x, z)).map(
    (rect) => rect.height,
  );
  return heights.length ? Math.max(...heights) : DOCK.height;
}

/** On the dock itself, not inside the café. */
export function isOnDock(x: number, z: number, margin = 0): boolean {
  return z > 0.3 && WALKABLE.slice(1).some((rect) => inside(rect, x, z, margin));
}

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
