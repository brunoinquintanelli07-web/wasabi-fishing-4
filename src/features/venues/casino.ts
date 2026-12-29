import { Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, PlaneGeometry, CircleGeometry, Vector3 } from "three";
import { Figure, idle } from "@/components/three/figure";
import { createRandom } from "@/components/three/noise";
import { canvasTexture, createCanvas } from "@/components/three/textures";
import { REEL_STOPS } from "@/features/audio/effects";
import {
  colorOf,
  POCKET_COLORS,
  symbolsOf,
  SYMBOLS,
  WHEEL,
  WHEEL_SLOWDOWN,
  WHEEL_TURNS,
  type Game,
  type SlotSymbol,
} from "@/features/game/casino";
import { SYMBOL_ART } from "@/features/game/symbols";
import type { Lamp } from "@/components/three/lamps";
import { createNeon, gameFont, Pieces, type KitMaterials, type VenueModel } from "./kit";

const RADIUS = 0.92;

function createWheelTexture() {
  const size = 1024;
  const { canvas, context } = createCanvas(size, size);
  const slice = (Math.PI * 2) / WHEEL.length;
  context.translate(size / 2, size / 2);
  context.textAlign = "center";
  context.textBaseline = "middle";
  WHEEL.forEach((number, i) => {
    // The first section is centred at the top and the rest follow clockwise.
    const middle = -Math.PI / 2 + i * slice;
    context.beginPath();
    context.moveTo(0, 0);
    context.arc(0, 0, size / 2, middle - slice / 2, middle + slice / 2);
    context.fillStyle = POCKET_COLORS[colorOf(number)];
    context.fill();
    context.strokeStyle = "#e6c06a";
    context.lineWidth = 4;
    context.stroke();
    // Upright when its section is at the top.
    context.save();
    context.rotate(i * slice);
    context.fillStyle = "#fff6da";
    context.font = `400 40px ${gameFont("display")}`;
    context.fillText(String(number), 0, -size / 2 + 62);
    context.restore();
  });
  // The hub, painted like the felt
  for (const [radius, color] of [[372, "#e6c06a"], [362, "#1f6b4a"], [262, "#e6c06a"], [254, "#4e2e1f"]] as const) {
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.fillStyle = color;
    context.fill();
  }
  context.fillStyle = "#bcd65f";
  context.font = `400 74px ${gameFont("display")}`;
  context.fillText("WASABI", 0, -126);
  context.fillText("RULETA", 0, 138);
  return canvasTexture(canvas);
}

export interface CasinoModel extends VenueModel {
  /** Turns the wheel, or the reels, until they show the result of `section`. */
  spin: (game: Game, section: number, seconds: number) => void;
  /** Flashes the lights of the winning game. */
  celebrate: (game: Game) => void;
}

const PARTY_SECONDS = 5;
const REEL_RADIUS = 0.17;
const SYMBOL_NAMES = Object.keys(SYMBOLS) as SlotSymbol[];
/** Turn of a reel that shows a symbol to whoever stands in front. */
const facing = (symbol: SlotSymbol) =>
  Math.PI * 2 * (0.75 - (SYMBOL_NAMES.indexOf(symbol) + 0.5) / SYMBOL_NAMES.length);

/** The strip of a reel: every symbol once, lying on its side, as it wraps round. */
function createReelTexture() {
  const [around, across] = [200, 256];
  const { canvas, context } = createCanvas(around * SYMBOL_NAMES.length, across);
  SYMBOL_NAMES.forEach((symbol, i) => {
    context.fillStyle = i % 2 ? "#f3ead0" : "#fff8e4";
    context.fillRect(i * around, 0, around, across);
    context.save();
    context.translate((i + 0.5) * around, across / 2);
    context.rotate(-Math.PI / 2);
    context.scale(1.6, 1.6);
    context.translate(-50, -50);
    for (const { d, fill } of SYMBOL_ART[symbol]) {
      const path = new Path2D(d);
      // A dark outline, so that pale symbols stand out from the paper.
      context.strokeStyle = "#3a2a1c";
      context.lineWidth = 3;
      context.stroke(path);
      context.fillStyle = fill;
      context.fill(path, "evenodd");
    }
    context.restore();
  });
  return canvasTexture(canvas);
}

/** Bulbs that flash on their own: every other one belongs to each half. */
function createMarquee(materials: KitMaterials, random: ReturnType<typeof createRandom>, spots: [number, number, number][]) {
  const halves = [new Group(), new Group()].map((group, half) => {
    const pieces = new Pieces(random);
    for (const spot of spots.filter((_, i) => i % 2 === half)) pieces.ball("glow", spot, 0.022, "#ffdf9e");
    pieces.finish(group, materials);
    const material = materials.glow.clone();
    for (const mesh of group.children as Mesh[]) mesh.material = material;
    return { group, material };
  });
  return {
    groups: halves.map(({ group }) => group),
    /** Without a time, they rest. */
    flash(time: number | null) {
      halves.forEach(({ material }, half) => {
        material.color.setScalar(time === null ? 1 : Math.floor(time * 7) % 2 === half ? 3.2 : 0.25);
      });
    },
  };
}

/** Warm room with a roulette, a felt table and slot machines. */
export function createCasino(materials: KitMaterials, ceiling: number): CasinoModel {
  const root = new Group();
  const random = createRandom(99);
  const pieces = new Pieces(random);
  const { paint, gloss, metal, glow } = pieces;

  // Panelling, a burgundy wall over it and a gold moulding
  for (const [from, to, side] of [[-4.5, 4.5, "back"], [-4.85, -0.1, "left"], [-4.85, -0.1, "right"]] as const) {
    const length = to - from;
    const count = Math.round(length / 0.62);
    for (let i = 0; i < count; i++) {
      const at = from + (i + 0.5) * (length / count);
      const wide = length / count - 0.05;
      const [x, z] = side === "back" ? [at, -4.84] : [side === "left" ? -4.52 : 4.52, at];
      const size = (w: number, h: number, d: number): [number, number, number] => (side === "back" ? [w, h, d] : [d, h, w]);
      pieces.board(size(wide, 0.98, 0.05), [x, 0.52, z], "#4e2e1f");
      pieces.board(size(wide - 0.16, 0.66, 0.08), [x, 0.52, z], "#5f3a27");
    }
    const [x, z, w, d] = side === "back" ? [0, -4.85, length, 0.04] : [side === "left" ? -4.55 : 4.55, (from + to) / 2, 0.04, length];
    paint.box({ size: [w, ceiling - 1, d], position: [x, 1 + (ceiling - 1) / 2, z], color: "#6d1f29" });
    metal.box({ size: [w + 0.05, 0.05, d + 0.06], position: [x, 1.04, z], color: "#d3a548" });
  }

  // Rug
  const { canvas, context } = createCanvas(1024, 512);
  context.fillStyle = "#4c1219";
  context.fillRect(0, 0, 1024, 512);
  context.strokeStyle = "#c99a45";
  context.lineWidth = 10;
  context.strokeRect(26, 26, 972, 460);
  context.lineWidth = 4;
  context.strokeRect(50, 50, 924, 412);
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 4; j++) {
      const [x, y] = [124 + i * 111, 106 + j * 100];
      context.fillStyle = (i + j) % 2 ? "#7c2430" : "#2f5a48";
      context.beginPath();
      context.moveTo(x, y - 38);
      context.lineTo(x + 38, y);
      context.lineTo(x, y + 38);
      context.lineTo(x - 38, y);
      context.fill();
      context.stroke();
    }
  }
  const rug = new Mesh(new PlaneGeometry(6.4, 3), materials.lit(new MeshPhysicalMaterial({ map: canvasTexture(canvas), roughness: 1, sheen: 0.4 })));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.012, -2);
  root.add(rug);

  // Wheel on its stand
  const centre = new Vector3(0, 1.98, -4.56);
  const wheel = new Group();
  wheel.position.copy(centre);
  const disc = new Mesh(new CircleGeometry(RADIUS, 72), materials.lit(new MeshPhysicalMaterial({ map: createWheelTexture(), roughness: 0.85, clearcoat: 0.12, clearcoatRoughness: 0.4 })));
  disc.position.z = 0.045;
  wheel.add(disc);
  const parts = new Pieces(random);
  const ring = (radius: number, z: number) => Array.from({ length: 73 }, (_, i) => {
    const angle = (i / 72) * Math.PI * 2;
    return new Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, z);
  });
  parts.metal.tube(ring(RADIUS + 0.02, 0.03), 0.045, 0.045, 12, "#d3a548");
  WHEEL.forEach((_, i) => {
    const angle = ((i + 0.5) / WHEEL.length) * Math.PI * 2 + Math.PI / 2;
    parts.ball("metal", [Math.cos(angle) * (RADIUS - 0.03), Math.sin(angle) * (RADIUS - 0.03), 0.07], 0.014, "#ffe5a0");
  });
  parts.ball("metal", [0, 0, 0.05], [0.13, 0.13, 0.06], "#d3a548");
  parts.ball("gloss", [0, 0, 0.1], [0.055, 0.055, 0.03], "#bcd65f");
  parts.finish(wheel, materials);
  root.add(wheel);
  for (const x of [-0.5, 0.5]) pieces.board([0.12, 1.5, 0.12], [x * 1.3, 0.75, -4.62], "#4a2c1d", [0, 0, x * 0.22]);
  pieces.board([1.7, 0.12, 0.4], [0, 0.06, -4.6], "#3d2418");
  metal.box({ size: [0.05, 0.05, 0.12], position: [0, centre.y + RADIUS + 0.16, centre.z + 0.06], color: "#d3a548" });
  gloss.tube([new Vector3(0, centre.y + RADIUS + 0.17, centre.z + 0.11), new Vector3(0, centre.y + RADIUS - 0.07, centre.z + 0.11)], 0.055, 0.004, 4, "#ff6b4a", { capped: true });
  // Bulbs around the wheel
  const bulbs = Array.from({ length: 28 }, (_, i) => {
    const angle = (i / 28) * Math.PI * 2;
    return [Math.cos(angle) * (RADIUS + 0.17), centre.y + Math.sin(angle) * (RADIUS + 0.17)] as const;
  });
  paint.tube(ring(RADIUS + 0.17, 0).map((point) => point.add(centre).setZ(-4.72)), 0.05, 0.05, 8, "#3a1015");
  const wheelLights = createMarquee(materials, random, bulbs.map(([x, y]) => [x, y, -4.66]));
  root.add(...wheelLights.groups);

  // Felt table with chips
  pieces.board([2.7, 0.1, 0.96], [0, 0.88, -3.5], "#4e2e1f");
  paint.box({ size: [2.52, 0.02, 0.8], position: [0, 0.935, -3.5], color: "#1f6b4a" });
  gloss.box({ size: [2.74, 0.07, 0.09], position: [0, 0.95, -3.03], color: "#2a1610" });
  for (const x of [-1.1, 1.1]) pieces.can("wood", [x, 0, -3.5], 0.84, 0.17, 0.11, "#3d2418", 14);
  for (const [i, color] of [POCKET_COLORS.red, POCKET_COLORS.black, POCKET_COLORS.green, POCKET_COLORS.red].entries()) {
    const x = -0.78 + i * 0.52;
    paint.box({ size: [0.4, 0.004, 0.34], position: [x, 0.947, -3.42], color: "#e8d9a4" });
    paint.box({ size: [0.38, 0.005, 0.32], position: [x, 0.948, -3.42], color });
    const height = 3 + ((i * 5) % 6);
    for (let chip = 0; chip < height; chip++) {
      pieces.can("gloss", [x + 0.05 * Math.sin(chip), 0.95 + chip * 0.014, -3.7], 0.012, 0.036, 0.036, ["#c2512f", "#f3ead0", "#2f5a8c"][(chip + i) % 3], 18);
    }
  }

  // Slot machines and stools on both sides
  const screens = new Group();
  const screen = canvasScreen();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      // The middle one of the right side is the one that works.
      if (side === 1 && i === 1) continue;
      const z = -1.38 - i * 0.92;
      const x = side * 4.18;
      const turn: [number, number, number] = [0, (-side * Math.PI) / 2, 0];
      const body = ["#8a2430", "#24505c", "#8a5a1d"][i];
      gloss.box({ size: [0.66, 0.92, 0.56], position: [x, 0.46, z], rotation: turn, color: body });
      gloss.box({ size: [0.66, 0.74, 0.42], position: [x + side * 0.07, 1.28, z], rotation: turn, color: body });
      metal.box({ size: [0.7, 0.04, 0.6], position: [x, 0.93, z], rotation: turn, color: "#d3a548" });
      metal.box({ size: [0.7, 0.05, 0.46], position: [x + side * 0.07, 1.67, z], rotation: turn, color: "#d3a548" });
      glow.box({ size: [0.56, 0.15, 0.02], position: [x - side * 0.15, 1.55, z], rotation: turn, color: ["#ff8f5a", "#8fe0d0", "#ffd36a"][i] });
      const face = new Mesh(new PlaneGeometry(0.54, 0.38), screen);
      face.position.set(x - side * 0.146, 1.23, z);
      face.rotation.y = (-side * Math.PI) / 2;
      screens.add(face);
      metal.tube([new Vector3(x - side * 0.02, 1.02, z + 0.37), new Vector3(x - side * 0.08, 1.36, z + 0.4)], 0.012, 0.012, 8, "#c9cfd0");
      pieces.ball("gloss", [x - side * 0.08, 1.39, z + 0.4], 0.036, "#e2402f");
      for (let button = 0; button < 4; button++) glow.box({ size: [0.03, 0.02, 0.07], position: [x - side * 0.2, 0.96, z - 0.17 + button * 0.11], color: ["#ffcf5a", "#ff7a5a", "#9ae0a0", "#ffcf5a"][button] });
      pieces.can("metal", [x - side * 0.7, 0, z], 0.02, 0.17, 0.17, "#a98238", 20);
      pieces.can("metal", [x - side * 0.7, 0.02, z], 0.56, 0.022, 0.022, "#a98238", 10);
      pieces.can("gloss", [x - side * 0.7, 0.58, z], 0.08, 0.17, 0.18, "#6d1d27", 22);
    }
  }
  root.add(screens);

  // --- The machine that works, on the right side: it looks towards -x ------------
  const [front, middle, windowY] = [4.04, -2.3, 1.36];
  gloss.box({ size: [0.56, 0.98, 1], position: [4.18, 0.49, middle], color: "#8a2430" });
  metal.box({ size: [0.6, 0.05, 1.04], position: [4.18, 1, middle], color: "#d3a548" });
  // The window: the cabinet around it, open where the reels are.
  gloss.box({ size: [0.42, 0.18, 1], position: [front + 0.21, 1.11, middle], color: "#8a2430" });
  gloss.box({ size: [0.42, 0.34, 1], position: [front + 0.21, 1.69, middle], color: "#8a2430" });
  for (const side of [-1, 1]) gloss.box({ size: [0.42, 0.32, 0.13], position: [front + 0.21, windowY, middle + side * 0.435], color: "#8a2430" });
  paint.box({ size: [0.02, 0.34, 0.78], position: [4.45, windowY, middle], color: "#17100d" });
  for (const y of [1.19, 1.53]) metal.box({ size: [0.03, 0.025, 0.79], position: [front - 0.005, y, middle], color: "#d3a548" });
  for (const z of [-0.382, -0.1225, 0.1225, 0.382]) metal.box({ size: [0.02, 0.32, 0.018], position: [front - 0.002, windowY, middle + z], color: "#d3a548" });
  // Arrows that mark the line that counts
  for (const side of [-1, 1]) {
    glow.tube([new Vector3(front - 0.02, windowY, middle + side * 0.45), new Vector3(front - 0.02, windowY, middle + side * 0.395)], 0.028, 0.002, 4, "#ff5a3c", { capped: true });
  }
  metal.box({ size: [0.1, 0.04, 0.6], position: [3.87, 0.6, middle], color: "#c9cfd0" });
  metal.box({ size: [0.02, 0.14, 0.62], position: [3.9, 0.66, middle], color: "#2a1610" });
  for (let button = 0; button < 5; button++) glow.box({ size: [0.05, 0.02, 0.09], position: [3.93, 1.03, middle - 0.3 + button * 0.15], color: button === 4 ? "#ff5a3c" : "#ffcf5a" });
  // The lever
  metal.tube([new Vector3(4.18, 1.05, middle + 0.53), new Vector3(4.1, 1.55, middle + 0.6)], 0.018, 0.018, 8, "#c9cfd0");
  pieces.ball("gloss", [4.1, 1.59, middle + 0.61], 0.055, "#e2402f");
  const title = createNeon("TRAGAMONEDAS", 0.98, 0.2, "#ffb23e");
  title.position.set(front - 0.012, 1.7, middle);
  title.rotation.y = -Math.PI / 2;
  root.add(title);
  const slotLights = createMarquee(materials, random, [
    ...Array.from({ length: 11 }, (_, i): [number, number, number] => [front - 0.012, 1.85, middle - 0.45 + i * 0.09]),
    ...Array.from({ length: 11 }, (_, i): [number, number, number] => [front - 0.012, 1.565, middle - 0.45 + i * 0.09]),
  ]);
  root.add(...slotLights.groups);
  const strip = new MeshBasicMaterial({ map: createReelTexture(), color: new Color("#e8e2d4") });
  const drum = new CylinderGeometry(REEL_RADIUS, REEL_RADIUS, 0.225, 48, 1, true).rotateX(Math.PI / 2);
  // From the left of who plays to the right.
  const reels = (["dorado", "wasabi", "mojarra"] as const).map((symbol, i) => {
    const reel = new Mesh(drum, strip);
    reel.position.set(front + REEL_RADIUS + 0.012, windowY, middle + (i - 1) * 0.245);
    reel.rotation.z = facing(symbol);
    root.add(reel);
    return { reel, from: reel.rotation.z, to: reel.rotation.z, seconds: 1 };
  });

  // Curtains at the entrance
  const curtain = new MeshPhysicalMaterial({ color: "#7c1a24", roughness: 0.9, sheen: 0.8, side: DoubleSide });
  materials.lit(curtain);
  for (const side of [-1, 1]) {
    const cloth = new PlaneGeometry(0.62, ceiling - 0.25, 44, 12);
    const position = cloth.getAttribute("position");
    for (let i = 0; i < position.count; i++) {
      const [x, y] = [position.getX(i), position.getY(i)];
      const tied = 1 - 0.45 * Math.exp(-((y + 0.3) ** 2) * 5);
      position.setXYZ(i, side * 0.31 - (side * 0.31 - x) * tied, y, Math.sin(x * 52) * 0.045 * tied);
    }
    cloth.computeVertexNormals();
    const mesh = new Mesh(cloth, curtain);
    mesh.position.set(side * 2.25, (ceiling - 0.25) / 2 + 0.03, -0.22);
    root.add(mesh);
    metal.tube([new Vector3(side * 1.98, 1.27, -0.22), new Vector3(side * 2.6, 1.31, -0.22)], 0.02, 0.02, 8, "#d3a548");
  }
  metal.tube([new Vector3(-2.7, ceiling - 0.2, -0.22), new Vector3(2.7, ceiling - 0.2, -0.22)], 0.025, 0.025, 10, "#d3a548", { capped: true });

  // Seen from the hall, over the entrance
  const neon = createNeon("CASINO", 2.7, 0.72, "#ffb23e");
  neon.position.set(0, 2.98, 0.26);
  root.add(neon);

  const lamps = [
    { position: pieces.pendant([-2.2, 2.3, -2.1], ceiling, "#7c1a24", "#ffb45e"), color: "#ffb87a", intensity: 11, reach: 7 },
    { position: pieces.pendant([2.2, 2.3, -2.1], ceiling, "#7c1a24", "#ffb45e"), color: "#ffb87a", intensity: 11, reach: 7 },
    { position: new Vector3(0, 2.9, -3.3), color: "#ffe0b0", intensity: 11, reach: 6 },
  ];

  const croupier = new Figure(
    {
      build: "woman", skin: "#8d5b3f", hair: "#17100d", hairstyle: "bob",
      top: "#f0ebe0", sleeves: "long", bottom: "#17191d", shoes: "#101010", apron: "#5c1a22",
    },
    materials.skin,
  );
  croupier.root.position.set(1.25, 0, -4.15);
  croupier.root.rotation.y = -0.35;
  root.add(croupier.root);

  pieces.finish(root, materials);

  let turn = { from: 0, to: 0, start: 0, seconds: 1 };
  let reelsStart = 0;
  let now = 0;
  let party: { lights: typeof wheelLights; until: number } | null = null;
  let lit: { lamp: Lamp; color: Color; intensity: number }[] = [];
  return {
    root,
    lamps,
    onLit: (placed) => {
      lit = placed.map((lamp) => ({ lamp, color: lamp.color.clone(), intensity: lamp.intensity }));
    },
    spin(game, section, seconds) {
      if (game === "slots") {
        reelsStart = now;
        symbolsOf(section).forEach((symbol, i) => {
          const it = reels[i];
          const goal = facing(symbol);
          it.from = it.reel.rotation.z % (Math.PI * 2);
          // Forwards, so that the symbols fall, after some whole turns.
          it.to = goal + Math.PI * 2 * (Math.ceil((it.from - goal) / (Math.PI * 2)) + 5 + i * 2);
          it.seconds = seconds * REEL_STOPS[i];
        });
        return;
      }
      const slice = (Math.PI * 2) / WHEEL.length;
      const from = wheel.rotation.z % (Math.PI * 2);
      // Sections run clockwise, so turning the wheel by `section` slices brings it up.
      const to = Math.PI * 2 * WHEEL_TURNS + section * slice;
      turn = { from, to, start: now, seconds };
    },
    celebrate(game) {
      party = { lights: game === "slots" ? slotLights : wheelLights, until: now + PARTY_SECONDS };
    },
    update(time) {
      now = time;
      const t = Math.min(1, (time - turn.start) / turn.seconds);
      wheel.rotation.z = turn.from + (turn.to - turn.from) * (1 - (1 - t) ** WHEEL_SLOWDOWN);
      for (const { reel, from, to, seconds } of reels) {
        const share = Math.min(1, (time - reelsStart) / seconds);
        reel.rotation.z = from + (to - from) * (1 - (1 - share) ** 2.4);
      }
      if (party) {
        const isOver = time > party.until;
        party.lights.flash(isOver ? null : time);
        lit.forEach(({ lamp, color, intensity }, i) => {
          if (isOver) lamp.color.copy(color);
          else lamp.color.setHSL((time * 0.8 + i * 0.31) % 1, 0.9, 0.62);
          lamp.intensity = isOver ? intensity : intensity * (1.1 + 0.5 * Math.sin(time * 14 + i * 2));
        });
        if (isOver) party = null;
      }
      idle(croupier, time, 4.1);
    },
  };
}

function canvasScreen() {
  const { canvas, context } = createCanvas(384, 256);
  context.fillStyle = "#10211c";
  context.fillRect(0, 0, 384, 256);
  for (let i = 0; i < 3; i++) {
    context.fillStyle = "#f3ead0";
    context.fillRect(20 + i * 118, 40, 108, 176);
    context.fillStyle = ["#ff6b4a", "#2f7d5c", "#d59a2b"][i];
    context.beginPath();
    context.ellipse(68 + i * 118, 128, 34, 21, 0, 0, Math.PI * 2);
    context.moveTo(96 + i * 118, 128);
    context.lineTo(120 + i * 118, 106);
    context.lineTo(120 + i * 118, 150);
    context.fill();
    context.fillStyle = "#0e2f27";
    context.beginPath();
    context.arc(50 + i * 118, 122, 4, 0, Math.PI * 2);
    context.fill();
  }
  context.strokeStyle = "#ff6b4a";
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(8, 128);
  context.lineTo(376, 128);
  context.stroke();
  return new MeshBasicMaterial({ map: canvasTexture(canvas) });
}
