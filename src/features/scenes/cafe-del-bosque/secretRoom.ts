import {
  Box3,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3,
  type Texture,
} from "three";
import { GeometryBatch } from "@/components/three/GeometryBatch";
import { LampLighting } from "@/components/three/lamps";
import { createRandom, type Random } from "@/components/three/noise";
import { canvasTexture, createCanvas } from "@/components/three/textures";
import type { Secret } from "@/features/game/secret";
import { createKitMaterials, createNeon, Pieces, type KitMaterials } from "@/features/venues/kit";
import { createWasabi } from "@/features/venues/wasabi";
import { ceilingHeight, INTERIOR, SECRET } from "./layout";

const { floor, secret: room, secretDoor } = INTERIOR;
const WALL = ["#3b4a37", "#344231", "#43523d", "#2f3c2d"];
const BOARD = ["#4c3526", "#583d2b", "#442f22"];
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const CLUB_WALL = "#2b2639";
const PANEL = { width: 0.5, height: 0.6 };

/** Acoustic panels of the south wall of the club. Those on the door hide it. */
export function southPanels() {
  const { club } = INTERIOR;
  const step = 0.55;
  const panels: { x: number; y: number; color: string; onDoor: boolean }[] = [];
  for (let column = Math.ceil((club.left - secretDoor.from) / step); ; column++) {
    const x = secretDoor.from + step * (column + 0.5);
    if (x + PANEL.width / 2 > club.right) return panels;
    if (x - PANEL.width / 2 < club.left) continue;
    for (const [row, y] of [0.45, 1.11, 1.77, 2.55].entries()) {
      const onDoor = x > secretDoor.from && x < secretDoor.to && y < secretDoor.height;
      panels.push({ x, y, onDoor, color: (column + row) % 2 ? "#3f3856" : "#4b4366" });
    }
  }
}

/** Seven toothed leaflets fanning out from the stalk at the bottom centre. */
function createLeafTexture() {
  const size = 256;
  const { canvas, context } = createCanvas(size, size);
  context.translate(size / 2, size * 0.93);
  const leaflets: [angle: number, length: number][] = [
    [-1.75, 0.34], [-1.15, 0.55], [-0.56, 0.74], [0, 0.88], [0.56, 0.74], [1.15, 0.55], [1.75, 0.34],
  ];
  for (const [angle, share] of leaflets) {
    const length = size * share;
    const half = length * 0.12;
    context.save();
    context.rotate(angle);
    context.beginPath();
    context.moveTo(0, 0);
    const teeth = 11;
    for (const side of [1, -1]) {
      for (let k = 1; k <= teeth; k++) {
        const i = side === 1 ? k : teeth + 1 - k;
        const t = i / (teeth + 1);
        const width = Math.sin(Math.PI * Math.min(1, t * 1.05)) ** 0.8 * half * side;
        context.lineTo(width * 0.66, -length * (t - 0.035));
        context.lineTo(width, -length * t);
      }
      if (side === 1) context.lineTo(0, -length);
    }
    context.closePath();
    const shade = context.createLinearGradient(0, 0, 0, -length);
    shade.addColorStop(0, "#2f6b25");
    shade.addColorStop(1, "#6fae3c");
    context.fillStyle = shade;
    context.fill();
    context.strokeStyle = "rgb(214 240 160 / 70%)";
    context.lineWidth = 1.6;
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(0, -length * 0.92);
    context.stroke();
    context.restore();
  }
  const texture = canvasTexture(canvas);
  return texture;
}

/** A leaf that droops at the tip, with its stalk at the origin and pointing to +z. */
function createLeaf() {
  const leaf = new PlaneGeometry(1, 1, 2, 4).translate(0, 0.43, 0).rotateX(Math.PI / 2);
  const position = leaf.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const out = position.getZ(i);
    position.setY(i, position.getY(i) - out * out * 0.3 + Math.abs(position.getX(i)) * 0.12);
  }
  leaf.computeVertexNormals();
  return leaf;
}

/** A flower head: a tight cluster with orange hairs. */
function bud(batch: GeometryBatch, random: Random, x: number, y: number, z: number, size: number) {
  for (let i = 0; i < 11; i++) {
    const up = i / 10;
    const spread = size * 0.42 * Math.sin(Math.PI * (0.15 + up * 0.75));
    const at: [number, number, number] = [
      x + random.range(-spread, spread), y + (up - 0.4) * size * 1.7, z + random.range(-spread, spread),
    ];
    const radius = size * random.range(0.3, 0.44) * (1 - up * 0.35);
    batch.add(new IcosahedronGeometry(1, 1), {
      position: at, scale: [radius, radius * 1.25, radius], color: ["#a8c866", "#8fb552", "#bcd178"][i % 3],
    });
    if (i % 2) continue;
    const hair = v(random.range(-1, 1), random.range(0.2, 1), random.range(-1, 1)).normalize().multiplyScalar(radius * 1.7);
    batch.tube([v(...at), v(...at).add(hair)], size * 0.035, size * 0.012, 4, "#d9812f");
  }
}

/** A pot with its plant. Leaves go to one batch; its flowers are its own mesh. */
function plant(pieces: Pieces, leaves: GeometryBatch, buds: GeometryBatch, leaf: BufferGeometry, x: number, z: number, height: number) {
  const { random } = pieces;
  pieces.can("paint", [x, floor, z], 0.3, 0.14, 0.19, random.next() > 0.5 ? "#8a4a2c" : "#2b2a28", 18);
  pieces.can("paint", [x, floor + 0.29, z], 0.025, 0.175, 0.175, "#22160f", 18);
  const base = floor + 0.3;
  const top = v(x + random.range(-0.05, 0.05), base + height, z + random.range(-0.05, 0.05));
  pieces.paint.tube([v(x, base, z), top], 0.018, 0.008, 7, "#5e8a38");
  const add = (at: Vector3, yaw: number, tilt: number, size: number) => {
    const tone = random.range(0.82, 1.15);
    leaves.add(leaf.clone().rotateX(tilt).rotateY(yaw), {
      position: [at.x, at.y, at.z], scale: [size, size, size], color: new Color(tone, tone * random.range(0.95, 1.08), tone * 0.9),
    });
  };
  const branches = 8;
  for (let i = 0; i < branches; i++) {
    const share = i / branches;
    const yaw = i * 2.4 + random.range(-0.3, 0.3);
    const reach = (1 - share * 0.65) * 0.27;
    const from = v(x, base, z).lerp(top, 0.18 + share * 0.72);
    const to = from.clone().add(v(Math.sin(yaw) * reach, reach * 0.55, Math.cos(yaw) * reach));
    pieces.paint.tube([from, to], 0.009, 0.005, 5, "#5e8a38");
    const size = 0.34 - share * 0.14;
    add(to, yaw, -0.2, size);
    add(from.clone().lerp(to, 0.55), yaw + 1.6, -0.35, size * 0.8);
    add(from.clone().lerp(to, 0.55), yaw - 1.6, -0.35, size * 0.8);
    add(to, yaw + 2.7, -0.75, size * 0.62);
    if (i > 2) bud(buds, random, to.x, to.y + 0.05, to.z, 0.04);
  }
  for (let i = 0; i < 6; i++) add(top, i * 1.05, -0.8, 0.17);
  bud(buds, random, top.x, top.y + 0.07, top.z, 0.065);
}

export interface SecretRoom {
  /** What stays inside the room. */
  root: Group;
  /** The leaf of the hidden door, also seen from the club. */
  door: Group;
  box: Box3;
  update: (time: number, delta: number, eye: Vector3, secret: Secret, offering: boolean) => void;
}

/**
 * The hidden room, built in the coordinates of the scene. It has its own lamps:
 * those of the café are all in use, and this way they cost nothing outside.
 * `club` are the materials of the dance floor, for the face of the door.
 */
export function createSecretRoom(
  club: KitMaterials, wood: { map: Texture; bumpMap: Texture }, environment: Texture,
): SecretRoom {
  const root = new Group();
  const lighting = new LampLighting(floor, "#7f8a6c");
  const materials = createKitMaterials(lighting, wood, environment);
  const random = createRandom(4200);
  const pieces = new Pieces(random);
  const { paint, gloss, metal, glow } = pieces;
  const pick = (palette: string[]) => palette[Math.floor(random.next() * palette.length)];
  const { left, right, back, front } = room;
  const [width, depth] = [right - left, front - back];
  const ceiling = ceilingHeight(back) - 0.06;
  const height = ceiling - floor;

  // Floor, walls of painted boards and ceiling
  for (let i = 0; i < 26; i++) {
    pieces.board([width / 26 - 0.008, 0.05, depth - 0.02], [left + (i + 0.5) * (width / 26), floor - 0.025, (back + front) / 2], pick(BOARD));
  }
  paint.box({ size: [width, 0.02, depth], position: [(left + right) / 2, floor - 0.06, (back + front) / 2], color: "#1a120d" });
  const boards = (along: "x" | "z", plane: number, from: number, to: number, bottom = floor) => {
    const count = Math.max(1, Math.round((to - from) / 0.22));
    const step = (to - from) / count;
    for (let i = 0; i < count; i++) {
      const at = from + (i + 0.5) * step;
      pieces.board(
        along === "x" ? [step - 0.006, floor + height - bottom, 0.03] : [0.03, floor + height - bottom, step - 0.006],
        along === "x" ? [at, (floor + height + bottom) / 2, plane] : [plane, (floor + height + bottom) / 2, at],
        pick(WALL),
      );
    }
  };
  boards("x", back + 0.02, left, secretDoor.from);
  boards("x", back + 0.02, secretDoor.to, right);
  boards("x", back + 0.02, secretDoor.from, secretDoor.to, floor + secretDoor.height + 0.04);
  boards("x", front - 0.02, left, right);
  boards("z", left + 0.02, back + 0.04, front - 0.04);
  boards("z", right - 0.02, back + 0.04, front - 0.04);
  paint.box({ size: [width, 0.04, depth], position: [(left + right) / 2, ceiling + 0.02, (back + front) / 2], color: "#232a1f" });
  for (const z of [-3.9, -2.55, -1.2]) pieces.log([left + 0.04, ceiling - 0.09, z], [right - 0.04, ceiling - 0.09, z], 0.08, "#6b4a34", 10);
  // Silver sheeting that returns the light to the plants
  for (const y of [0.55, 1.35]) {
    metal.box({ size: [0.012, 0.74, depth - 0.5], position: [left + 0.045, floor + y, (back + front) / 2], color: "#9aa39a" });
    metal.box({ size: [width - 0.5, 0.74, 0.012], position: [(left + right) / 2, floor + y, front - 0.045], color: "#9aa39a" });
  }

  // Plants
  const texture = createLeafTexture();
  const leafMaterial = materials.lit(new MeshStandardMaterial({
    map: texture, alphaTest: 0.45, side: DoubleSide, vertexColors: true, roughness: 0.7,
  }));
  const leaves = new GeometryBatch();
  const leaf = createLeaf();
  const flowers = SECRET.plants.map(([x, z]) => {
    const buds = new GeometryBatch();
    plant(pieces, leaves, buds, leaf, x, z, random.range(0.62, 1.05));
    const mesh = new Mesh(buds.build(), materials.paint);
    root.add(mesh);
    return mesh;
  });
  leaf.dispose();
  root.add(new Mesh(leaves.build(), leafMaterial));

  // Table with jars, a scale and a tray of flowers to dry
  const { table } = SECRET;
  const [tx, tz] = [(table.left + table.right) / 2, (table.back + table.front) / 2];
  pieces.board([table.right - table.left, 0.06, table.front - table.back], [tx, floor + 0.78, tz], "#8a5f3b");
  for (const dx of [-0.52, 0.52]) {
    for (const dz of [-0.27, 0.27]) pieces.board([0.07, 0.75, 0.07], [tx + dx, floor + 0.375, tz + dz], "#54392a");
  }
  const jars = new GeometryBatch();
  for (const [dx, dz, tall] of [[-0.4, -0.12, 0.2], [-0.22, 0.06, 0.15], [0.42, -0.1, 0.24]]) {
    for (let i = 0; i < 6; i++) bud(jars, random, tx + dx + random.range(-0.03, 0.03), floor + 0.84 + (i % 3) * 0.028, tz + dz + random.range(-0.03, 0.03), 0.022);
    // Rim, lid and the edges of the glass.
    gloss.tube([v(tx + dx, floor + 0.81 + tall, tz + dz), v(tx + dx, floor + 0.845 + tall, tz + dz)], 0.072, 0.072, 20, "#b98b4e", { capped: true });
    for (let k = 0; k < 5; k++) {
      const angle = (k / 5) * Math.PI * 2;
      const [px, pz] = [tx + dx + Math.cos(angle) * 0.07, tz + dz + Math.sin(angle) * 0.07];
      gloss.tube([v(px, floor + 0.81, pz), v(px, floor + 0.81 + tall, pz)], 0.004, 0.004, 5, "#cfe6e0");
    }
  }
  paint.box({ size: [0.34, 0.025, 0.24], position: [tx + 0.1, floor + 0.822, tz + 0.1], color: "#2f2c27" });
  for (let i = 0; i < 7; i++) bud(jars, random, tx - 0.02 + (i % 4) * 0.08, floor + 0.855, tz + 0.06 + Math.floor(i / 4) * 0.09, 0.022);
  metal.box({ size: [0.18, 0.05, 0.16], position: [tx + 0.12, floor + 0.835, tz - 0.16], color: "#b9c0c4" });
  glow.box({ size: [0.07, 0.022, 0.004], position: [tx + 0.12, floor + 0.838, tz - 0.242], color: "#7dff9a" });
  root.add(new Mesh(jars.build(), materials.paint));

  // Branches hung to dry
  const dried = new GeometryBatch();
  for (const z of [-3.25, -2]) {
    paint.tube([v(left + 0.6, ceiling - 0.34, z), v(right - 0.6, ceiling - 0.34, z)], 0.006, 0.006, 6, "#c9b48a");
    for (let x = left + 1; x < right - 0.8; x += 0.42) {
      paint.tube([v(x, ceiling - 0.34, z), v(x, ceiling - 0.6, z)], 0.006, 0.004, 5, "#7a7a3c");
      for (let i = 0; i < 3; i++) bud(dried, random, x + random.range(-0.03, 0.03), ceiling - 0.45 - i * 0.075, z, 0.03);
    }
  }
  root.add(new Mesh(dried.build(), materials.paint));

  // A woven rug in front of Wasabi
  for (let i = 0; i < 9; i++) {
    paint.box({ size: [1.9, 0.012, 0.085], position: [-7.55, floor + 0.007, -2.52 + i * 0.085], color: ["#a63a2c", "#d9a23c", "#2f7f6e"][i % 3] });
  }

  // Grow lamps over the rows
  const hood = (x: number, z: number, along: "x" | "z", color: string) => {
    const size = (long: number, wide: number, thick: number): [number, number, number] => (along === "x" ? [long, thick, wide] : [wide, thick, long]);
    metal.box({ size: size(2.3, 0.34, 0.09), position: [x, floor + 2.12, z], color: "#4a4f55" });
    glow.box({ size: size(2.16, 0.22, 0.02), position: [x, floor + 2.065, z], color: new Color(color).multiplyScalar(1.7) });
    for (const end of [-0.9, 0.9]) {
      const [dx, dz] = along === "x" ? [end, 0] : [0, end];
      metal.tube([v(x + dx, floor + 2.16, z + dz), v(x + dx, ceiling, z + dz)], 0.008, 0.008, 6, "#9aa0a6");
    }
  };
  hood(left + 0.62, -2.75, "z", "#f0a6ff");
  hood(-7.3, front - 0.72, "x", "#ffd7f2");
  hood(right - 0.55, -2.6, "z", "#f0a6ff");
  const lantern = pieces.pendant([-6.75, floor + 2.15, -3.7], ceiling, "#3a5b33", "#ffd08a");

  pieces.finish(root, materials);

  const neon = createNeon("WASABI", 1.7, 0.52, "#7dff6a");
  neon.position.set(-7.4, floor + 2.6, front - 0.06);
  neon.rotation.y = Math.PI;
  root.add(neon);

  const box = new Box3(v(left, -2, back), v(right, 8, front));
  for (const [position, color, intensity, reach] of [
    [v(left + 0.95, floor + 1.95, -2.75), "#e29bff", 7, 5],
    [v(-7.3, floor + 1.95, front - 1.1), "#ffe0ee", 7, 5],
    [v(right - 0.95, floor + 1.95, -2.6), "#e29bff", 5.5, 4.5],
    [lantern, "#ffcb85", 9, 6],
  ] as const) {
    lighting.add({ position, color: new Color(color), intensity, reach, room: box });
  }
  lighting.update();

  const wasabi = createWasabi(materials.skin);
  wasabi.root.position.set(SECRET.wasabi.x, floor, SECRET.wasabi.z);
  root.add(wasabi.root);

  // The door: one more stretch of the club wall, that slides into it.
  const door = new Group();
  const closed = secretDoor.from;
  const span = secretDoor.to - secretDoor.from;
  door.position.set(closed, floor, back - 0.07);
  const slab = new Pieces(createRandom(5));
  slab.paint.box({ size: [span, secretDoor.height, 0.03], position: [span / 2, secretDoor.height / 2, 0], color: CLUB_WALL });
  for (const panel of southPanels()) {
    if (panel.onDoor) slab.paint.box({ size: [PANEL.width, PANEL.height, 0.02], position: [panel.x - closed, panel.y, -0.035], color: panel.color });
  }
  slab.finish(door, club);
  let slid = 0;

  return {
    root,
    door,
    box,
    update(time, delta, eye, secret, offering) {
      slid += ((secret.isOpen ? 1 : 0) - slid) * Math.min(1, delta * 2.6);
      door.position.x = closed - slid * span;
      if (!root.visible) return;
      const now = Date.now();
      flowers.forEach((mesh, i) => (mesh.visible = !secret.isBare(i, now)));
      wasabi.update(time, delta, eye, offering);
    },
  };
}
