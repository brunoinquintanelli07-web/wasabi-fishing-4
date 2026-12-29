import {
  Color,
  Group,
  LatheGeometry,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Vector2,
  Vector3,
  type IUniform,
} from "three";
import { GeometryBatch } from "@/components/three/GeometryBatch";
import type { Line, Reel, Rod } from "../gear";

/** The rod runs along y, z is up and the right hand holds it at the origin. */
export const TIP = 1.95;
const BUTT = -0.3;
const STIFF = 0.3;
const REEL = new Vector3(0, 0.115, -0.07);
const CRANK_RADIUS = 0.04;

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Bends every vertex like a loaded blank: more towards the tip. */
function bendable<T extends MeshStandardMaterial>(material: T, bend: IUniform<Vector2>) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.bend = bend;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform vec2 bend;")
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        float along = max(0.0, (position.y - ${STIFF.toFixed(2)}) / ${(TIP - STIFF).toFixed(2)});
        float load = along * along;
        transformed.xz += bend * load;
        transformed.y -= dot(bend, bend) * 0.42 * load * along;`,
      );
  };
  return material;
}

export interface RodModel {
  root: Group;
  /** The reel with its handle. */
  reel: Group;
  /** Turns with the handle; the left hand follows it. */
  crank: Group;
  knob: Vector3;
  setRod: (rod: Rod) => void;
  /** The spool shows the line that it carries. */
  setReel: (reel: Reel, line: Line) => void;
  /** Sideways displacement of the tip, in metres. */
  bend: Vector2;
  tip: (target: Vector3) => Vector3;
}

export function createRod(): RodModel {
  const bend = { value: new Vector2() };
  const blankMaterial = bendable(
    new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
    bend,
  );
  const fittingMaterial = bendable(
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.75 }),
    bend,
  );
  const cork = new MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  const metal = new MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.85 });

  const root = new Group();
  const blank = new Mesh(undefined, blankMaterial);
  root.add(blank);

  // Cork handle, with rings of slightly different tones
  const handle = new GeometryBatch();
  for (let i = 0; i < 26; i++) {
    const y = BUTT + i * 0.0185;
    if (y > 0.055 && y < 0.17) continue;
    const tone = new Color("#b98d5e").multiplyScalar(0.86 + ((i * 37) % 10) / 36);
    const radius = y < BUTT + 0.03 ? 0.0155 : 0.0142 + 0.0012 * Math.sin(i * 0.9);
    handle.tube([v(0, y, 0), v(0, y + 0.0186, 0)], radius, radius, 20, tone, { capped: true });
  }
  root.add(new Mesh(handle.build(), cork));

  // Reel seat, guides and tip ring
  const fittings = new GeometryBatch();
  fittings.tube([v(0, 0.05, 0), v(0, 0.175, 0)], 0.0118, 0.0118, 18, "#20242a", { capped: true });
  for (const y of [0.054, 0.166]) {
    fittings.tube([v(0, y - 0.006, 0), v(0, y + 0.006, 0)], 0.0145, 0.0145, 20, "#b9bec4", { capped: true });
  }
  const guides = [0.62, 0.95, 1.22, 1.45, 1.65, 1.82, TIP - 0.004];
  guides.forEach((y, i) => {
    const radius = 0.0145 * (1 - i / 8.5) + 0.0012;
    const centre = v(0, y, i === guides.length - 1 ? 0 : -radius - 0.009);
    const ring = Array.from({ length: 17 }, (_, s) => {
      const angle = (s / 16) * Math.PI * 2;
      return centre.clone().add(v(Math.cos(angle) * radius, 0, Math.sin(angle) * radius));
    });
    fittings.tube(ring, 0.0013, 0.0013, 6, "#c9ced3");
    fittings.tube([v(0, y - 0.022, -0.002), centre.clone().setZ(centre.z + radius)], 0.0012, 0.0012, 5, "#8c9298");
    fittings.tube([v(0, y - 0.03, 0), v(0, y + 0.004, 0)], 0.0062 - i * 0.0006, 0.0058 - i * 0.0006, 10, "#1b1d22");
  });
  root.add(new Mesh(fittings.build(), fittingMaterial));

  const reelMesh = new Mesh(undefined, metal);
  const reel = new Group();
  reel.add(reelMesh);
  root.add(reel);
  /** Heavy reels have the spool between two plates. */
  const buildDrum = ({ color, capacity }: Reel, line: Line) => {
    const parts = new GeometryBatch();
    const at = (x: number, y: number, z: number) => REEL.clone().add(v(x, y - 0.012, z));
    const size = 0.0235 + capacity * 0.00006;
    parts.tube([v(0, 0.07, -0.0135), v(0, 0.16, -0.0135)], 0.0042, 0.0042, 10, "#2a2e35", { capped: true });
    parts.tube([v(0, 0.103, -0.012), at(0, 0, size)], 0.012, 0.009, 14, "#2a2e35");
    for (const side of [-1, 1]) {
      parts.tube([at(side * 0.021, 0, 0), at(side * 0.027, 0, 0)], size + 0.003, size + 0.003, 36, "#d6dadd", { capped: true });
      parts.tube([at(side * 0.027, 0, 0), at(side * 0.031, 0, 0)], size, size * 0.86, 36, color, { capped: true });
      parts.tube([at(side * 0.031, 0, 0), at(side * 0.033, 0, 0)], size * 0.42, size * 0.36, 24, "#d6dadd", { capped: true });
    }
    parts.tube([at(-0.021, 0, 0), at(0.021, 0, 0)], size * 0.8, size * 0.8, 36, line.color);
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2 + 0.6;
      const [y, z] = [Math.cos(angle) * (size + 0.0005), Math.sin(angle) * (size + 0.0005)];
      parts.tube([at(-0.022, y, z), at(0.022, y, z)], 0.0019, 0.0019, 10, color);
    }
    return parts.build();
  };
  const buildReel = (model: Reel, line: Line) => {
    if (model.weight === 3) return buildDrum(model, line);
    const { color, weight, id } = model;
    const parts = new GeometryBatch();
    const isPlastic = id === "reel-de-pasta";
    // Heavier reels have a bigger spool.
    const size = 0.86 + weight * 0.11;
    const frame = isPlastic ? "#5a615f" : "#aab0b7";
    const at = (x: number, y: number, z: number) => REEL.clone().add(v(x, y, z));
    parts.tube([v(0, 0.115, -0.01), at(0, 0.004, 0.02)], 0.0065, 0.0095, 12, "#2a2e35");
    parts.tube([v(0, 0.07, -0.0135), v(0, 0.16, -0.0135)], 0.0042, 0.0042, 10, "#2a2e35", { capped: true });
    parts.tube([at(0, -0.034, 0), at(0, -0.018, 0), at(0, 0.012, 0)], 0.019, 0.024, 22, "#2a2e35", { capped: true });
    parts.tube([at(-0.03, -0.012, 0), at(0.022, -0.012, 0)], 0.0125, 0.0125, 18, color, { capped: true });
    parts.tube([at(0, 0.014, 0), at(0, 0.02, 0)], 0.029 * size, 0.029 * size, 26, frame, { capped: true });
    parts.tube([at(0, 0.02, 0), at(0, 0.05, 0)], 0.0215 * size, 0.0215 * size, 26, line.color);
    parts.tube([at(0, 0.05, 0), at(0, 0.056, 0)], 0.027 * size, 0.024 * size, 26, frame, { capped: true });
    parts.tube([at(0, 0.056, 0), at(0, 0.064, 0)], 0.014 * size, 0.011 * size, 18, color, { capped: true });
    // Bail
    const bail = Array.from({ length: 13 }, (_, s) => {
      const angle = (s / 12) * Math.PI;
      return at(Math.cos(angle) * 0.033 * size, 0.03 + Math.sin(angle) * 0.012, -Math.sin(angle) * 0.034 * size);
    });
    parts.tube(bail, 0.0014, 0.0014, 6, "#dfe3e6");
    return parts.build();
  };

  const crank = new Group();
  crank.position.copy(REEL).add(v(-0.032, -0.012, 0));
  const arm = new GeometryBatch();
  arm.tube([v(0, 0, 0), v(-0.012, 0, 0)], 0.0065, 0.0065, 12, "#c3c8cd", { capped: true });
  arm.tube([v(-0.01, 0, 0), v(-0.012, 0, CRANK_RADIUS)], 0.0042, 0.0034, 10, "#c3c8cd", { capped: true });
  crank.add(new Mesh(arm.build(), metal));
  const profile = [[0, 0], [0.006, 0], [0.0095, 0.006], [0.0085, 0.016], [0.0098, 0.025], [0.006, 0.03], [0, 0.031]];
  const knobMesh = new Mesh(
    new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 18),
    new MeshStandardMaterial({ color: "#17191c", roughness: 0.6 }),
  );
  knobMesh.rotation.z = Math.PI / 2;
  knobMesh.position.set(-0.012, 0, CRANK_RADIUS);
  crank.add(knobMesh);
  reel.add(crank);

  return {
    root,
    reel,
    crank,
    knob: v(-0.026, 0, CRANK_RADIUS),
    bend: bend.value,
    setReel(model, line) {
      reelMesh.geometry.dispose();
      reelMesh.geometry = buildReel(model, line);
    },
    setRod(rod) {
      const batch = new GeometryBatch();
      const color = new Color(rod.color);
      const isCane = rod.id === "mojarrera";
      const sections = 60;
      const thickness = isCane ? 0.0092 : 0.0069 + rod.strength * 0.00032;
      // The strongest ones have a black foam grip.
      cork.color.set(rod.strength >= 6 ? "#4a4a50" : "#ffffff");
      for (let i = 0; i < sections; i++) {
        const y = (t: number) => 0.15 + (TIP - 0.15) * t;
        const radius = (t: number) => thickness * (1 - t) + 0.0011;
        const from = i / sections;
        const to = (i + 1) / sections;
        // Cane has nodes; graphite has thread wraps near the handle.
        const isNode = isCane ? i % 7 === 3 : i < 6 && i % 2 === 1;
        const tint = color.clone();
        if (isNode) tint.multiplyScalar(isCane ? 0.55 : 1).lerp(new Color("#e2c044"), isCane ? 0 : 0.7);
        else if (isCane) tint.multiplyScalar(0.92 + ((i * 13) % 7) / 40);
        const swell = isNode && isCane ? 1.16 : 1;
        batch.tube([v(0, y(from), 0), v(0, y(to), 0)], radius(from) * swell, radius(to) * swell, 12, tint);
      }
      blank.geometry.dispose();
      blank.geometry = batch.build();
      blankMaterial.clearcoat = isCane ? 0.15 : 0.7;
    },
    tip(target) {
      target.set(bend.value.x, TIP - bend.value.lengthSq() * 0.42, bend.value.y);
      return root.localToWorld(target);
    },
  };
}
