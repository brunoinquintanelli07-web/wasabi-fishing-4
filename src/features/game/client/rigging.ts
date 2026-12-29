import {
  BoxGeometry,
  BufferAttribute,
  CatmullRomCurve3,
  Color,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import { GeometryBatch } from "@/components/three/GeometryBatch";
import { illustrationOf } from "../catalog";
import { createFish } from "./fishModel";

/** Hooks and baits. They hang from their origin and look at +z. Sizes in metres. */

interface HookShape {
  /** Thickness of the wire. */
  wire: number;
  /** Radius of the bend. */
  bend: number;
  shank: number;
  color: string;
  /** How far the point curls back towards the shank. */
  curl: number;
  wraps?: string;
}

const HOOKS: Record<string, HookShape> = {
  alambre: { wire: 0.0008, bend: 0.0072, shank: 0.024, color: "#d9b071", curl: 0 },
  acero: { wire: 0.0012, bend: 0.0082, shank: 0.025, color: "#dfe7ea", curl: 0 },
  circular: { wire: 0.0014, bend: 0.01, shank: 0.021, color: "#5f747b", curl: 0.75 },
  reforzado: { wire: 0.0018, bend: 0.0095, shank: 0.026, color: "#d9674f", curl: 0.1 },
  forjado: { wire: 0.0022, bend: 0.0105, shank: 0.027, color: "#e8b04a", curl: 0.1, wraps: "#6d4a10" },
  garra: { wire: 0.0027, bend: 0.0125, shank: 0.029, color: "#cfe0e8", curl: 0.2, wraps: "#ff6b4a" },
};

export function createHook(id: string): Group {
  const { wire, bend, shank, color, curl, wraps } = HOOKS[id] ?? HOOKS.alambre;
  const batch = new GeometryBatch();
  const eye = Array.from({ length: 29 }, (_, i) => {
    const angle = (i / 28) * Math.PI * 2;
    return new Vector3(Math.sin(angle) * wire * 2.1, -wire * 2.4 + Math.cos(angle) * wire * 2.1, 0);
  });
  batch.tube(eye, wire * 0.8, wire * 0.8, 12, color);
  const path = [new Vector3(0, -wire * 4.4, 0), new Vector3(0, -shank * 0.5, 0), new Vector3(0, -shank, 0)];
  for (let i = 1; i <= 28; i++) {
    const angle = (i / 28) * Math.PI * (1 + curl * 0.35);
    path.push(new Vector3(-bend + Math.cos(angle) * bend, -shank - Math.sin(angle) * bend, 0));
  }
  const last = path[path.length - 1];
  const tip = last.clone().add(new Vector3(curl * bend * 0.75, bend * (1.1 - curl * 0.55), 0));
  batch.tube(path, wire, wire, 14, color);
  batch.tube([last, tip], wire, wire * 0.12, 14, color);
  // Barb
  const barb = last.clone().lerp(tip, 0.55);
  batch.tube([barb, barb.clone().add(new Vector3(wire * 2.6, -wire * 3.4, 0))], wire * 0.7, wire * 0.1, 8, color);
  if (wraps) {
    for (let i = 0; i < 4; i++) {
      const y = -shank * (0.32 + i * 0.09);
      batch.tube([new Vector3(0, y, 0), new Vector3(0, y - wire * 0.7, 0)], wire * 1.35, wire * 1.35, 18, wraps, { capped: true });
    }
  }
  const hook = new Group();
  hook.add(new Mesh(batch.build(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.85 })));
  return hook;
}

/** Where the bait goes: the lowest point of the bend. */
export function hookBottom(id: string): Vector3 {
  const { bend, shank } = HOOKS[id] ?? HOOKS.alambre;
  return new Vector3(-bend, -shank - bend, 0);
}

const PALE = new Color("#ffe9d0");

function ball(color: string, scale: [number, number, number], position: [number, number, number], roughness = 0.6) {
  const mesh = new Mesh(new SphereGeometry(1, 24, 18), new MeshPhysicalMaterial({ color, roughness, clearcoat: 0.3 }));
  mesh.scale.set(...scale);
  mesh.position.set(...position);
  return mesh;
}

/** A soft body along a curve, with darker rings and a pale belly. */
function worm(path: Vector3[], radius: number, colors: [body: string, rings: string]) {
  const [steps, sides] = [90, 14];
  const curve = new CatmullRomCurve3(path);
  const geometry = new TubeGeometry(curve, steps, radius, sides);
  const position = geometry.getAttribute("position");
  const tints = new Float32Array(position.count * 3);
  const [body, rings] = colors.map((color) => new Color(color));
  const [centre, point, tint] = [new Vector3(), new Vector3(), new Color()];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    curve.getPointAt(t, centre);
    // Round ends
    const girth = Math.sqrt(1 - Math.max(0, 1 - Math.min(t, 1 - t) * 9) ** 2);
    for (let j = 0; j <= sides; j++) {
      const index = i * (sides + 1) + j;
      point.fromBufferAttribute(position, index).sub(centre);
      const isBelly = point.y < -radius * 0.45;
      point.multiplyScalar(girth).add(centre);
      position.setXYZ(index, point.x, point.y, point.z);
      tint.copy(Math.sin(t * 95) > 0.35 && !isBelly ? rings : body);
      if (isBelly) tint.lerp(PALE, 0.3);
      tint.toArray(tints, index * 3);
    }
  }
  geometry.setAttribute("color", new BufferAttribute(tints, 3));
  return new Mesh(geometry, new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.35, clearcoat: 0.8 }));
}

const wave = (steps: number, at: (t: number) => [number, number, number]) =>
  Array.from({ length: steps + 1 }, (_, i) => new Vector3(...at(i / steps)));

/** The bait as it goes on the hook, around its origin. */
export function createBait(id: string): Group {
  const bait = new Group();
  if (id === "lombriz") {
    bait.add(worm(wave(40, (t) => [
      Math.sin(t * 11) * 0.009 - 0.002, 0.012 - t * 0.036, Math.cos(t * 11) * 0.006,
    ]), 0.0032, ["#d0716c", "#9c4247"]));
  } else if (id === "maiz") {
    for (const [x, y, turn] of [[-0.001, 0.009, 0.3], [0.004, -0.001, -0.4], [-0.006, -0.005, 0.9]]) {
      const kernel = ball("#f6c02c", [0.0062, 0.0074, 0.0046], [x, y, 0.001], 0.3);
      kernel.rotation.z = turn;
      bait.add(kernel);
    }
  } else if (id === "masa") {
    bait.add(ball("#e0b468", [0.0125, 0.0118, 0.0125], [0, 0, 0], 0.85));
    for (let i = 0; i < 9; i++) {
      const angle = i * 2.4;
      const up = 1 - (i / 8) * 2;
      const flat = Math.sqrt(1 - up * up) * 0.0122;
      bait.add(ball("#9a6428", [0.0012, 0.0008, 0.0012], [Math.cos(angle) * flat, up * 0.0116, Math.sin(angle) * flat], 0.9));
    }
  } else if (id === "morena") {
    bait.add(worm(wave(48, (t) => [
      0.03 - t * 0.075, Math.sin(t * 8.5) * 0.011 * (0.5 + t), Math.cos(t * 5) * 0.006,
    ]), 0.0058, ["#66783f", "#2b3821"]));
  } else if (id === "mojarra") {
    // A live fish: its drawing is loaded, so it shows up a moment later.
    createFish(illustrationOf("mojarra"), { value: 0 }).then((fish) => {
      fish.scale.setScalar(0.062);
      fish.position.set(-0.004, -0.002, 0);
      fish.layers.mask = bait.layers.mask;
      fish.frustumCulled = false;
      bait.add(fish);
    }, console.error);
  } else {
    const crumb = new Mesh(new BoxGeometry(0.018, 0.016, 0.014, 2, 2, 2), new MeshStandardMaterial({ color: "#f1d59b", roughness: 1 }));
    const crust = new Mesh(new BoxGeometry(0.019, 0.004, 0.0148), new MeshStandardMaterial({ color: "#a9682c", roughness: 0.8 }));
    crust.position.y = 0.0095;
    for (const part of [crumb, crust]) bait.add(part);
    bait.rotation.set(0.25, 0.5, 0.2);
  }
  return bait;
}

/** A hook with its bait. */
export function createRigging(hookId: string, baitId: string): Group {
  const rigging = new Group();
  const bait = createBait(baitId);
  bait.position.copy(hookBottom(hookId));
  rigging.add(createHook(hookId), bait);
  return rigging;
}
