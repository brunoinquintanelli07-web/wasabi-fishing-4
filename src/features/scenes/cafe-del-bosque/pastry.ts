import {
  Box3,
  BoxGeometry,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
  type Texture,
} from "three";
import { idle } from "@/components/three/figure";
import { LampLighting } from "@/components/three/lamps";
import { createRandom } from "@/components/three/noise";
import { CAKES, type Cake } from "@/features/game/cakes";
import { createKitMaterials, createNeon, createSign, Pieces } from "@/features/venues/kit";
import { createVendor } from "@/features/venues/vendor";
import { CELLAR, INTERIOR, VENUE_PLACES } from "./layout";

const { floor, stairs, room, height } = CELLAR;
const top = INTERIOR.floor;
const ceiling = floor + height;
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const PINK = ["#d98c93", "#cf7f88"];
const CREAM = "#f3e2c4";
const WOOD = ["#8a5a36", "#7b4f30", "#945f3a"];
const DROP = new SphereGeometry(1, 8, 6);
const STEPS = 13;

/** One cake on its stand, decorated as its kind. */
function bake(pieces: Pieces, x: number, y: number, z: number, cake: Cake, radius: number) {
  const [sponge, frosting, topping] = cake.colors;
  const { paint, gloss, metal } = pieces;
  const drop = (px: number, py: number, pz: number, size: [number, number, number], color: string) =>
    paint.add(DROP.clone(), { position: [px, py, pz], scale: size, color });
  pieces.can("metal", [x, y, z], 0.012, radius * 1.16, radius * 1.16, "#d9d2c3", 24);
  const tall = radius * (cake.id === "torta-lemon" ? 0.45 : 0.82);
  const base = y + 0.012;
  if (cake.id === "torta-rogel") {
    for (let i = 0; i < 6; i++) {
      pieces.can("paint", [x, base + (tall / 6) * i, z], tall / 12, radius, radius, sponge, 22);
      pieces.can("paint", [x, base + (tall / 6) * (i + 0.5), z], tall / 12, radius * 0.95, radius * 0.95, frosting, 22);
    }
  } else {
    pieces.can("paint", [x, base, z], tall, radius, radius * 0.98, sponge, 24);
    pieces.can("paint", [x, base + tall * 0.42, z], tall * 0.16, radius * 1.015, radius * 1.015, frosting, 24);
    pieces.can("gloss", [x, base + tall, z], 0.016, radius * 1.02, radius * 0.99, frosting, 24);
  }
  const crown = base + tall + 0.02;
  if (cake.id === "torta-lemon" || cake.id === "torta-rogel") {
    for (let i = 0; i < 9; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const at = i === 8 ? 0 : radius * 0.66;
      pieces.can("paint", [x + Math.cos(angle) * at, crown - 0.006, z + Math.sin(angle) * at], radius * 0.4, radius * 0.22, 0.002, topping, 10);
    }
    return;
  }
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const [px, pz] = [x + Math.cos(angle) * radius * 0.7, z + Math.sin(angle) * radius * 0.7];
    drop(px, crown, pz, [radius * 0.17, radius * 0.11, radius * 0.17], frosting);
    drop(px, crown + radius * 0.13, pz, [radius * 0.11, radius * 0.12, radius * 0.11], topping);
    // Drips down the side.
    if (cake.id === "torta-chocolate") gloss.add(DROP.clone(), { position: [x + Math.cos(angle) * radius, base + tall - 0.015, z + Math.sin(angle) * radius], scale: [0.014, 0.035, 0.014], color: frosting });
  }
  if (cake.id === "torta-selva") {
    for (let i = 0; i < 14; i++) metal.add(new BoxGeometry(0.03, 0.006, 0.008), { position: [x + Math.cos(i * 2.4) * radius * 0.04 * i * 0.6, crown, z + Math.sin(i * 2.4) * radius * 0.04 * i * 0.6], rotation: [0, i, 0.2], color: sponge });
  } else drop(x, crown, z, [radius * 0.2, radius * 0.17, radius * 0.2], topping);
}

export interface PastryShop {
  root: Group;
  update: (time: number, delta: number, eye: Vector3) => void;
  /** Lit by the lamps of the cellar: whoever goes down wears it. */
  dress: (color: Color) => MeshStandardMaterial;
}

/** The stairs and the pastry shop of GORDA GAMARRA. */
export function createPastryShop(wood: { map: Texture; bumpMap: Texture }, environment: Texture): PastryShop {
  const root = new Group();
  const lighting = new LampLighting(floor, "#c3a084");
  const materials = createKitMaterials(lighting, wood, environment);
  const random = createRandom(3108);
  const pieces = new Pieces(random);
  const { paint, gloss, metal } = pieces;
  const pick = (palette: string[]) => palette[Math.floor(random.next() * palette.length)];
  const [width, depth] = [room.right - room.left, room.front - room.back];
  const centre = (room.left + room.right) / 2;
  const middle = (room.back + room.front) / 2;

  // --- Stairs -------------------------------------------------------------
  const run = (stairs.top - stairs.bottom) / STEPS;
  const rise = (top - floor) / STEPS;
  const flight = stairs.right - stairs.left;
  const across = (stairs.left + stairs.right) / 2;
  for (let i = 0; i < STEPS; i++) {
    const z = stairs.top - run * (i + 0.5);
    const y = top - rise * (i + 0.5);
    pieces.board([flight - 0.04, 0.05, run + 0.03], [across, y - 0.025, z], pick(WOOD));
    paint.box({ size: [flight - 0.04, rise + 0.04, 0.04], position: [across, y - rise / 2 - 0.04, z - run / 2], color: "#5a3a26" });
  }
  for (const [x, inward] of [[stairs.left, 1], [stairs.right, -1]]) {
    const length = stairs.top - stairs.bottom;
    paint.box({ size: [0.04, top - floor - 0.05, length], position: [x - inward * 0.02, (top + floor) / 2 - 0.025, (stairs.top + stairs.bottom) / 2], color: "#b97a62" });
    const rail = x + inward * 0.09;
    metal.tube([v(rail, top + 0.9, stairs.top), v(rail, floor + 0.9, stairs.bottom)], 0.025, 0.025, 8, "#c9a24a");
    for (const t of [0, 0.5, 1]) {
      const z = stairs.top - length * t;
      const y = top + (floor - top) * t;
      metal.tube([v(rail, y - 0.1, z), v(rail, y + 0.9, z)], 0.018, 0.018, 8, "#c9a24a");
    }
  }
  // Under the back wall of the café.
  const tunnel = INTERIOR.hall.back - stairs.bottom;
  paint.box({ size: [flight, 0.03, tunnel], position: [across, ceiling + 0.035, stairs.bottom + tunnel / 2], color: "#4a2f22" });

  // --- Floor, walls and ceiling ---------------------------------------------
  // Chequered tiles
  const [columns, rows] = [18, 12];
  for (let i = 0; i < columns; i++) {
    for (let k = 0; k < rows; k++) {
      gloss.box({
        size: [width / columns - 0.008, 0.04, depth / rows - 0.008],
        position: [room.left + (i + 0.5) * (width / columns), floor - 0.02, room.back + (k + 0.5) * (depth / rows)],
        color: (i + k) % 2 ? "#e9d6bd" : "#b4656c",
      });
    }
  }
  paint.box({ size: [width, 0.02, depth], position: [centre, floor - 0.05, middle], color: "#3a2218" });
  /** Wood up to the waist and pink paint above. */
  const wall = (along: "x" | "z", plane: number, from: number, to: number) => {
    const count = Math.max(1, Math.round((to - from) / 0.3));
    const step = (to - from) / count;
    for (let i = 0; i < count; i++) {
      const at = from + (i + 0.5) * step;
      const size = (tall: number, thick: number): [number, number, number] => (along === "x" ? [step - 0.004, tall, thick] : [thick, tall, step - 0.004]);
      const place = (y: number): [number, number, number] => (along === "x" ? [at, y, plane] : [plane, y, at]);
      pieces.board(size(1, 0.05), place(floor + 0.5), pick(WOOD));
      paint.box({ size: size(height - 1, 0.03), position: place(floor + 1 + (height - 1) / 2), color: PINK[i % 2] });
      gloss.box({ size: size(0.05, 0.07), position: place(floor + 1.02), color: CREAM });
    }
  };
  wall("x", room.back + 0.02, room.left, room.right);
  wall("x", room.front - 0.02, room.left, stairs.left);
  wall("x", room.front - 0.02, stairs.right, room.right);
  wall("z", room.left + 0.02, room.back, room.front);
  wall("z", room.right - 0.02, room.back, room.front);
  paint.box({ size: [width, 0.04, depth], position: [centre, ceiling + 0.02, middle], color: "#f0ddc0" });
  for (let x = room.left + 1.2; x < room.right; x += 2.1) pieces.log([x, ceiling - 0.06, room.back + 0.05], [x, ceiling - 0.06, room.front - 0.05], 0.07, "#8a5a36", 10);

  // --- The counter, with its glass case -------------------------------------
  const { x: cx, z: cz } = VENUE_PLACES.pastry;
  pieces.board([5.2, 0.82, 0.7], [cx, floor + 0.41, cz - 0.4], "#9b5a4c");
  for (let i = 0; i < 16; i++) paint.box({ size: [0.16, 0.66, 0.02], position: [cx - 2.45 + i * 0.327, floor + 0.41, cz - 0.04], color: i % 2 ? CREAM : "#d9707f" });
  gloss.box({ size: [5.3, 0.06, 0.8], position: [cx, floor + 0.85, cz - 0.4], color: "#f6ecd9" });
  // Till
  metal.box({ size: [0.38, 0.22, 0.3], position: [cx + 2.2, floor + 0.99, cz - 0.55], color: "#c9a24a" });
  gloss.box({ size: [0.3, 0.14, 0.02], position: [cx + 2.2, floor + 1.18, cz - 0.5], rotation: [-0.3, 0, 0], color: "#2c2c30" });
  for (let i = 0; i < 6; i++) bake(pieces, cx - 2.2 + i * 0.66, floor + 0.88, cz - 0.36, CAKES[i], 0.17);
  const glass = new MeshStandardMaterial({ color: "#dff1ee", transparent: true, opacity: 0.14, roughness: 0.05, metalness: 0.3, depthWrite: false });
  for (const [size, at] of [
    [[4.2, 0.34, 0.012], [cx - 0.55, floor + 1.05, cz - 0.1]],
    [[4.2, 0.012, 0.56], [cx - 0.55, floor + 1.225, cz - 0.38]],
  ] as const) {
    const pane = new Mesh(new BoxGeometry(...size), materials.lit(glass));
    pane.position.set(...at);
    root.add(pane);
  }
  for (const x of [cx - 2.65, cx - 0.55, cx + 1.55]) metal.box({ size: [0.025, 0.36, 0.56], position: [x, floor + 1.05, cz - 0.38], color: "#c9a24a" });

  // --- Shelves full of cakes ------------------------------------------------
  let next = 0;
  const shelf = (along: "x" | "z", plane: number, from: number, to: number, y: number) => {
    const at = (t: number, out: number): [number, number] => (along === "x" ? [t, plane + out] : [plane + out, t]);
    const long = to - from;
    const [sx, sz] = at((from + to) / 2, 0);
    pieces.board(along === "x" ? [long, 0.04, 0.42] : [0.42, 0.04, long], [sx, y, sz], "#8a5a36");
    for (let t = from + 0.28; t < to - 0.2; t += 0.5) {
      const [px, pz] = at(t, 0);
      bake(pieces, px, y + 0.02, pz, CAKES[next++ % CAKES.length], random.range(0.13, 0.18));
    }
  };
  for (const y of [floor + 0.95, floor + 1.4]) {
    shelf("x", room.back + 0.26, room.left + 0.3, cx - 1.7, y);
    shelf("x", room.back + 0.26, cx + 1.7, room.right - 0.3, y);
    shelf("z", room.left + 0.26, room.back + 0.7, room.front - 2.4, y);
    shelf("z", room.right - 0.26, room.back + 0.7, room.front - 2.4, y);
  }
  shelf("x", room.back + 0.26, cx - 1.5, cx + 1.5, floor + 0.95);

  // --- Tables with a tiered stand -------------------------------------------
  for (const { x, z } of [-3.9, 3.9].map((dx) => ({ x: cx + dx, z: cz + 2.6 }))) {
    pieces.can("wood", [x, floor, z], 0.05, 0.28, 0.24, "#7b4f30");
    pieces.can("wood", [x, floor + 0.05, z], 0.66, 0.06, 0.06, "#8a5a36", 12);
    gloss.tube([v(x, floor + 0.71, z), v(x, floor + 0.75, z)], 0.55, 0.55, 28, "#f6ecd9", { capped: true });
    bake(pieces, x, floor + 0.75, z, CAKES[next++ % CAKES.length], 0.3);
    metal.tube([v(x, floor + 1, z), v(x, floor + 1.34, z)], 0.012, 0.012, 8, "#c9a24a");
    bake(pieces, x, floor + 1.34, z, CAKES[next++ % CAKES.length], 0.17);
  }
  // Garlands
  for (const z of [room.front - 1.4, room.front - 3.2]) {
    for (let i = 0; i <= 26; i++) {
      const t = i / 26;
      const y = ceiling - 0.12 - Math.abs(Math.sin(t * Math.PI * 3)) * 0.16;
      paint.box({ size: [0.13, 0.13, 0.008], position: [room.left + 0.2 + t * (width - 0.4), y, z], rotation: [0, 0, Math.PI / 4], color: ["#d9707f", "#f7d46a", "#7fc4b2", CREAM][i % 4] });
    }
  }

  // --- Lamps ------------------------------------------------------------------
  const box = new Box3(v(room.left - 0.1, floor - 0.2, room.back - 0.1), v(room.right + 0.1, top - 0.04, stairs.top + 0.02));
  const lamps: [Vector3, number, number][] = [
    [pieces.pendant([cx - 1.4, floor + 2, cz + 0.4], ceiling, "#b4656c"), 7, 7],
    [pieces.pendant([cx + 1.4, floor + 2, cz + 0.4], ceiling, "#b4656c"), 7, 7],
    [pieces.pendant([cx - 3.9, floor + 2, cz + 2.6], ceiling, "#c9a24a"), 6, 6],
    [pieces.pendant([cx + 3.9, floor + 2, cz + 2.6], ceiling, "#c9a24a"), 6, 6],
    [v(cx, floor + 1.9, room.back + 0.8), 5, 5],
    [v(across, floor + 2.25, stairs.bottom + 0.4), 6, 6],
  ];
  for (const [position, intensity, reach] of lamps) lighting.add({ position, color: new Color("#ffc98a"), intensity, reach, room: box });

  pieces.finish(root, materials);
  lighting.update();

  const sign = createSign(materials, { text: "GORDA GAMARRA", width: 3.1, height: 0.6, board: "#6d2f3a", ink: "#ffe9c6" });
  sign.position.set(cx, floor + 2.05, room.back + 0.09);
  const neon = createNeon("pastelería", 1.5, 0.38, "#ff9ab0");
  neon.position.set(cx, floor + 1.62, room.back + 0.1);
  root.add(sign, neon);

  // --- The vendor -------------------------------------------------------------
  const cloth = materials.lit(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: DoubleSide }));
  const vendor = createVendor(materials.skin, cloth);
  vendor.root.position.set(cx, floor, cz - 1.15);
  root.add(vendor.root);
  const look = new Vector3();
  const skins = new Map<string, MeshStandardMaterial>();

  return {
    root,
    dress(color) {
      const key = color.getHexString();
      let material = skins.get(key);
      if (!material) skins.set(key, (material = materials.lit(new MeshStandardMaterial({ color, roughness: 0.75 }))));
      return material;
    },
    update(time, delta, eye) {
      look.copy(eye).sub(vendor.root.position);
      const near = Math.hypot(look.x, look.z) < 3.4;
      const goal = near ? Math.atan2(look.x, look.z) : 0;
      vendor.root.rotation.y += (goal - vendor.root.rotation.y) * Math.min(1, delta * 4);
      idle(vendor, time, 2.1);
      // Her arms hang by her sides, a little apart so as not to sink into her.
      vendor.arm("Left", 0.36, 0.12, 0.2);
      // Waves at whoever comes close.
      if (near && time % 7 < 1.6) vendor.arm("Right", 1.35, 0.35, 1 + Math.sin(time * 11) * 0.4);
      else vendor.arm("Right", 0.36, 0.12, 0.2);
    },
  };
}
