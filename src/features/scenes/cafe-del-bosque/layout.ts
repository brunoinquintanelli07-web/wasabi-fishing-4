import { Vector3 } from "three";
import { fbm, smoothstep } from "@/components/three/noise";
import type { FixedCamera } from "@/components/three/FixedCameraCanvas";

/**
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

/** Afternoon sun, in front of the façade and to its left. */
export const SUN = new Vector3(-0.36, 0.47, 0.8).normalize();

/** Standing on the platform, looking across the water towards the café. */
export const CAMERA: FixedCamera = {
  position: [6.9, DOCK.platform.height + 1.65, 15.9],
  lookAt: [-5.6, 1.75, 0],
  portraitLookAt: [-1.5, 1.75, 0],
  fov: 52,
};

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
