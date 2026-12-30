import {
  BackSide,
  Box3,
  BoxGeometry,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  Vector3,
  type Frustum,
  type WebGLRenderer,
} from "three";
import { LampLighting, type Lamp } from "@/components/three/lamps";
import { createRandom, fbm } from "@/components/three/noise";
import { Rooms } from "@/components/three/openings";
import { canvasTexture, createCanvas } from "@/components/three/textures";
import { SPECIES, illustrationOf } from "@/features/game/catalog";
import { createFish } from "@/features/game/client/fishModel";
import { createCasino } from "@/features/venues/casino";
import { createClub, type Music } from "@/features/venues/club";
import { createFishmonger } from "@/features/venues/fishmonger";
import { createKitMaterials, createNeon, createSign, installVenue, picture, Pieces, type VenueModel } from "@/features/venues/kit";
import type { Rect } from "@/features/venues/plans";
import { createTackleShop } from "@/features/venues/tackleShop";
import { createLobo, type LoboModel } from "@/features/venues/lobo";
import type { Game } from "@/features/game/casino";
import { BLOCKS, CELLAR, ceilingHeight, FURNITURE, INTERIOR, isBehindSecretDoor, VENUE_PLACES } from "./layout";
import type { Materials } from "./materials";
import { createPastryShop, type PastryShop } from "./pastry";
import { createSecretRoom, southPanels } from "./secretRoom";
import type { Secret } from "@/features/game/secret";

const LOG = ["#7a543a", "#6d4a33", "#845d41", "#745039"];
const FLOOR = ["#6f4d36", "#7b563c", "#674731", "#80593f", "#735039"];
const BEAM = "#5b3f2d";
/** What fills the joints between logs. */
const CHINK = "#5a4230";
const CLUB_WALL = "#2b2639";
const { floor, hall, nook, casino, club, secret, door, casinoDoor, clubDoor, secretDoor } = INTERIOR;

/** Small warm room, blurred, that shiny things reflect. */
function createReflections(renderer: WebGLRenderer) {
  const scene = new Scene();
  scene.add(new Mesh(new BoxGeometry(12, 4, 10), new MeshBasicMaterial({ color: "#2a1b11", side: BackSide })));
  for (const [x, z] of [[-3, -2], [3, -2], [0, 3]]) {
    const lamp = new Mesh(new BoxGeometry(1, 0.1, 1), new MeshBasicMaterial({ color: new Color(7, 4.6, 2.6) }));
    lamp.position.set(x, 1.9, z);
    scene.add(lamp);
  }
  const generator = new PMREMGenerator(renderer);
  const { texture } = generator.fromScene(scene, 0.04);
  generator.dispose();
  return texture;
}

type Top = (position: number) => number;

/** Flat wall whose top follows the slope of the roof. It closes what is behind logs and panels. */
function closeWall(pieces: Pieces, along: "x" | "z", plane: number, from: number, to: number, top: Top, color: string, bottom = floor) {
  const wall = along === "x" ? new BoxGeometry(to - from, 1, 0.03) : new BoxGeometry(0.03, 1, to - from);
  wall.translate(along === "x" ? (from + to) / 2 : plane, 0, along === "x" ? plane : (from + to) / 2);
  const position = wall.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const at = along === "x" ? position.getX(i) : position.getZ(i);
    position.setY(i, position.getY(i) > 0 ? top(at) + 0.08 : bottom);
  }
  pieces.paint.add(wall, { color });
}

/** Stacked logs along x or z, with gaps for doors. */
function logWall(
  pieces: Pieces,
  along: "x" | "z",
  plane: number,
  from: number,
  to: number,
  top: Top,
  gap?: { from: number; to: number; height: number },
) {
  const radius = 0.125;
  const step = 0.232;
  const highest = Math.max(top(from), top(to));
  if (gap) {
    closeWall(pieces, along, plane, from, gap.from, top, CHINK);
    closeWall(pieces, along, plane, gap.to, to, top, CHINK);
    closeWall(pieces, along, plane, gap.from, gap.to, top, CHINK, floor + gap.height + 0.05);
  } else closeWall(pieces, along, plane, from - 0.15, to + 0.15, top, CHINK);
  for (let y = floor + 0.1; y < highest; y += step) {
    const isOpen = gap && y < floor + gap.height + 0.02;
    for (const [start, end] of isOpen ? [[from, gap.from], [gap.to, to]] : [[from, to]]) {
      const color = LOG[Math.floor(pieces.random.next() * LOG.length)];
      const at = (t: number): [number, number, number] => (along === "x" ? [t, y, plane] : [plane, y, t]);
      pieces.log(at(start), at(end), radius, color, 9);
    }
  }
}

/** Where the floor of the hall opens for the stairs. */
const WELL: Rect = { left: CELLAR.stairs.left, right: CELLAR.stairs.right, back: INTERIOR.hall.back - 0.3, front: CELLAR.stairs.top };

/** Dark smudges under the furniture and along the walls. */
function createContactShadows(area: Rect, blocks: Rect[]) {
  const width = area.right - area.left;
  const depth = area.front - area.back;
  const shadow = picture(width, depth, (context, w, h) => {
    const scale = w / width;
    context.filter = `blur(${scale * 0.14}px)`;
    context.fillStyle = "rgb(0 0 0 / 62%)";
    for (const block of blocks) {
      context.fillRect(
        (block.left - area.left) * scale, (block.back - area.back) * scale,
        (block.right - block.left) * scale, (block.front - block.back) * scale,
      );
    }
    context.strokeStyle = "rgb(0 0 0 / 55%)";
    context.lineWidth = scale * 0.4;
    context.strokeRect(0, 0, w, h);
    context.clearRect((WELL.left - area.left) * scale, (WELL.back - area.back) * scale, (WELL.right - WELL.left) * scale, (WELL.front - WELL.back) * scale);
  }, (map) => new MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 40);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set((area.left + area.right) / 2, floor + 0.006, (area.back + area.front) / 2);
  return shadow;
}

/** Afternoon forest behind a window: only light and blurred leaves. */
function createForestView() {
  const { canvas, context } = createCanvas(96, 192);
  const image = context.createImageData(96, 192);
  for (let y = 0; y < 192; y++) {
    for (let x = 0; x < 96; x++) {
      const leaves = fbm(x / 13, y / 15 + 30, 3);
      const sky = Math.max(0, 1 - y / 150) * (leaves > 0.52 ? 1 : 0.25);
      image.data.set([92 + leaves * 120 + sky * 90, 106 + leaves * 100 + sky * 90, 42 + leaves * 40 + sky * 110, 255], (y * 96 + x) * 4);
    }
  }
  context.putImageData(image, 0, 0);
  context.filter = "blur(3px)";
  context.drawImage(canvas, 0, 0);
  return new MeshBasicMaterial({ map: canvasTexture(canvas) });
}

function createFire() {
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform float time;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec2 p = vUv;
        float n = noise(vec2(p.x * 5.0, p.y * 3.4 - time * 2.3)) * 0.65 + noise(vec2(p.x * 11.0, p.y * 7.0 - time * 4.1)) * 0.35;
        float shape = (1.0 - p.y) * 1.25 * smoothstep(0.0, 0.28, p.x) * smoothstep(1.0, 0.72, p.x);
        float heat = smoothstep(0.28, 0.95, shape * (0.45 + n * 0.95));
        vec3 color = mix(vec3(1.3, 0.22, 0.03), vec3(1.7, 1.15, 0.45), smoothstep(0.35, 0.95, heat));
        gl_FragColor = vec4(color, smoothstep(0.02, 0.35, heat));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  return material;
}

export interface Interior {
  root: Group;
  update: (time: number, delta: number, frustum: Frustum, eye: Vector3, isInside: boolean, secret: Secret, offering: boolean) => void;
  spin: (game: Game, section: number, seconds: number) => void;
  celebrate: (game: Game) => void;
  /** Lit by the lamps, but he also goes out: the world places him. */
  lobo: LoboModel;
  pastry: PastryShop;
  /** A material lit by the lamps of the café, for those who walk in. */
  dress: (color: Color) => MeshStandardMaterial;
  /** Whether the only door is in view. */
  isDoorSeen: (frustum: Frustum) => boolean;
}

const inBox = ({ left, right, back, front }: Rect) =>
  new Box3(new Vector3(left - 0.16, -2, back - 0.16), new Vector3(right + 0.16, 8, front + 0.16));

/** Log cabin inside the café, with its four establishments. */
export function createInterior(renderer: WebGLRenderer, outside: Materials, music: Music): Interior {
  const root = new Group();
  const lighting = new LampLighting(floor);
  const wood = { map: outside.wood.map!, bumpMap: outside.wood.bumpMap! };
  const reflections = createReflections(renderer);
  const materials = createKitMaterials(lighting, wood, reflections);
  const random = createRandom(1874);
  const pieces = new Pieces(random);
  const { paint, gloss, metal, glow } = pieces;
  const pick = (palette: string[]) => palette[Math.floor(random.next() * palette.length)];

  // --- Floors ---------------------------------------------------------------
  const planks = ({ left, right, back, front }: Rect, palette = FLOOR) => {
    const count = Math.round((right - left) / 0.19);
    const step = (right - left) / count;
    for (let i = 0; i < count; i++) {
      // Each row is made of boards of different length.
      for (let z = back - random.range(0, 1.6); z < front; ) {
        const length = random.range(1.8, 3.2);
        const from = Math.max(back, z);
        const to = Math.min(front, z + length);
        z += length;
        if (to - from < 0.05) continue;
        const x = left + step * (i + 0.5);
        const height = floor - 0.025 + random.range(-0.0015, 0.0015);
        const color = pick(palette);
        // Boards stop at the edge of the stairwell.
        const isOverWell = x > WELL.left - step / 2 && x < WELL.right + step / 2 && from < WELL.front && to > WELL.back;
        for (const [start, end] of isOverWell ? [[from, Math.min(to, WELL.back)], [Math.max(from, WELL.front), to]] : [[from, to]]) {
          if (end - start >= 0.05) pieces.board([step - 0.007, 0.05, end - start - 0.006], [x, height, (start + end) / 2], color);
        }
      }
    }
  };
  planks({ ...hall, front: hall.front + 0.42 });
  planks({ ...nook, back: nook.back + 0.42 });
  planks({ ...casino, back: casino.back + 0.42 }, ["#5c3d2b", "#664531", "#543726"]);
  planks({ ...club, right: hall.left }, ["#4a3a3c", "#554345", "#433436"]);
  for (const area of [hall, nook, casino, club]) root.add(createContactShadows(area, BLOCKS));
  // Under the boards, so that no light comes through their joints
  const underside = ({ left, right, back, front }: Rect) => paint.box({
    size: [right - left, 0.03, front - back],
    position: [(left + right) / 2, floor - 0.065, (back + front) / 2], color: "#1c130d",
  });
  const grown = ({ left, right, back, front }: Rect): Rect => ({ left: left - 0.2, right: right + 0.2, back: back - 0.2, front: front + 0.2 });
  for (const area of [nook, casino, club]) underside(grown(area));
  // Around the stairwell
  const under = grown(hall);
  underside({ ...under, right: WELL.left });
  underside({ ...under, left: WELL.right });
  underside({ ...WELL, back: WELL.front, front: under.front });

  // --- Walls of logs ----------------------------------------------------------
  const flat = (z: number) => () => ceilingHeight(z);
  const inside = 0.1;
  logWall(pieces, "x", hall.back - inside, hall.left, hall.right, flat(hall.back));
  logWall(pieces, "z", hall.right + inside, hall.back, nook.front, ceilingHeight);
  logWall(pieces, "x", hall.front + inside + 0.05, casino.right + 0.1, nook.left, flat(-5.25), door);
  logWall(pieces, "x", hall.front + inside + 0.05, hall.left, casino.right + 0.1, flat(-5.25), casinoDoor);
  logWall(pieces, "x", nook.front + inside, nook.left, nook.right, flat(-0.75));
  logWall(pieces, "z", nook.left - inside, nook.back + 0.25, nook.front, ceilingHeight);
  // Between the hall and the club
  logWall(pieces, "z", hall.left - inside, hall.back, hall.front, ceilingHeight, clubDoor);
  paint.box({
    size: [0.04, 2, club.front - club.back], position: [club.right - 0.01, floor + clubDoor.height + 1, (club.back + club.front) / 2], color: CLUB_WALL,
  });
  for (const [from, to] of [[club.back, clubDoor.from], [clubDoor.to, club.front]]) {
    paint.box({ size: [0.04, 2.4, to - from], position: [club.right - 0.01, floor + 1.2, (from + to) / 2], color: CLUB_WALL });
    glow.box({ size: [0.02, 0.025, to - from - 0.1], position: [club.right - 0.04, floor + 0.32, (from + to) / 2], color: "#ff3f8b" });
  }
  // The south wall of the club, with the hidden doorway.
  const lintel = 3.6 - secretDoor.height;
  for (const [from, to, bottom, tall] of [
    [club.left, secretDoor.from, 0, 3.6], [secretDoor.to, club.right, 0, 3.6],
    [secretDoor.from, secretDoor.to, secretDoor.height, lintel],
  ]) {
    paint.box({ size: [to - from, tall, 0.04], position: [(from + to) / 2, floor + bottom + tall / 2, club.front - 0.01], color: CLUB_WALL });
  }
  for (const { x, y, color, onDoor } of southPanels()) {
    if (!onDoor) paint.box({ size: [0.5, 0.6, 0.02], position: [x, floor + y, club.front - 0.04], color });
  }
  // Its reveal and threshold, and a thread of green light under the door.
  const middle = (secretDoor.from + secretDoor.to) / 2;
  const span = secretDoor.to - secretDoor.from;
  for (const x of [secretDoor.from - 0.02, secretDoor.to + 0.02]) pieces.board([0.04, secretDoor.height, 0.14], [x, floor + secretDoor.height / 2, secret.back - 0.04], "#2b1f18");
  pieces.board([span + 0.08, 0.04, 0.14], [middle, floor + secretDoor.height + 0.02, secret.back - 0.04], "#2b1f18");
  pieces.board([span, 0.05, 0.16], [middle, floor - 0.022, secret.back - 0.05], "#3a2a20");
  glow.box({ size: [span - 0.14, 0.012, 0.012], position: [middle, floor + 0.008, club.front - 0.045], color: "#4dff5a" });

  // Closed walls behind the panels of the casino and the club
  for (const [area, color] of [[casino, "#6d1f29"], [club, CLUB_WALL]] as const) {
    closeWall(pieces, "z", area.left - 0.06, area.back + 0.35, area.front + 0.1, ceilingHeight, color);
  }
  closeWall(pieces, "x", casino.front + 0.06, casino.left - 0.1, casino.right + 0.1, flat(casino.front), "#6d1f29");
  closeWall(pieces, "x", club.front + 0.06, club.left - 0.1, secretDoor.from - 0.04, flat(club.front), CLUB_WALL);
  closeWall(pieces, "x", club.front + 0.06, secretDoor.to + 0.04, club.right + 0.1, flat(club.front), CLUB_WALL);
  closeWall(pieces, "x", club.front + 0.06, secretDoor.from - 0.04, secretDoor.to + 0.04, flat(club.front), CLUB_WALL, floor + secretDoor.height + 0.04);
  closeWall(pieces, "z", casino.right + 0.06, casino.back + 0.35, casino.front + 0.1, ceilingHeight, "#6d1f29");
  closeWall(pieces, "x", club.back - 0.06, club.left - 0.1, club.right + 0.1, flat(club.back), CLUB_WALL);

  // --- Door frames ------------------------------------------------------------
  const frameX = ({ from, to, height }: typeof door | typeof casinoDoor, z: number) => {
    for (const x of [from - 0.07, to + 0.07]) pieces.board([0.18, height + 0.08, 0.42], [x, floor + height / 2, z], BEAM);
    pieces.board([to - from + 0.5, 0.2, 0.46], [(from + to) / 2, floor + height + 0.1, z], BEAM);
  };
  frameX(door, hall.front + 0.16);
  frameX(casinoDoor, hall.front + 0.12);
  for (const z of [clubDoor.from - 0.07, clubDoor.to + 0.07]) {
    pieces.board([0.44, clubDoor.height + 0.08, 0.18], [hall.left - 0.14, floor + clubDoor.height / 2, z], BEAM);
  }
  pieces.board([0.48, 0.2, clubDoor.to - clubDoor.from + 0.5], [hall.left - 0.14, floor + clubDoor.height + 0.1, (clubDoor.from + clubDoor.to) / 2], BEAM);

  // --- Ceiling: boards over round beams ---------------------------------------
  const slope = Math.atan(0.045);
  const ceiling = (area: Rect, palette: string[]) => {
    const length = (area.front - area.back) / Math.cos(slope);
    const middle = (area.front + area.back) / 2;
    const count = Math.round((area.right - area.left) / 0.24);
    const step = (area.right - area.left) / count;
    for (let i = 0; i < count; i++) {
      pieces.board([step - 0.012, 0.04, length], [area.left + step * (i + 0.5), ceilingHeight(middle) + 0.02, middle], pick(palette), [-slope, 0, 0]);
    }
  };
  for (const [area, color] of [[hall, "#3d2a1e"], [nook, "#3d2a1e"], [casino, "#2c1a12"], [club, "#211d2e"]] as const) {
    const middle = (area.front + area.back) / 2;
    paint.box({
      size: [area.right - area.left + 0.3, 0.03, area.front - area.back + 0.3], rotation: [-slope, 0, 0],
      position: [(area.left + area.right) / 2, ceilingHeight(middle) + 0.06, middle], color,
    });
  }
  ceiling(hall, ["#5d4130", "#664835", "#563c2c"]);
  ceiling(nook, ["#5d4130", "#664835", "#563c2c"]);
  ceiling(casino, ["#3d2519", "#452b1e"]);
  paint.box({
    size: [club.right - club.left + 0.1, 0.05, club.front - club.back], rotation: [-slope, 0, 0],
    position: [(club.left + club.right) / 2, ceilingHeight(-10.475) + 0.01, -10.475], color: "#211d2e",
  });
  for (const z of [-15.3, -13.6, -11.7, -9.8, -7.9, -5.8]) {
    pieces.log([hall.left, ceilingHeight(z) - 0.12, z], [hall.right, ceilingHeight(z) - 0.12, z], 0.13, "#6b4a34", 12);
  }
  for (const x of [2.8, 7.7]) {
    pieces.log([x, ceilingHeight(-15.7) - 0.34, -15.7], [x, ceilingHeight(-5.25) - 0.34, -5.25], 0.12, "#604230", 12);
    pieces.log([x, floor, -9.8], [x, ceilingHeight(-9.8) - 0.3, -9.8], 0.14, "#75523a", 12);
    // Braces between the post and the beam
    for (const dz of [-0.75, 0.75]) pieces.log([x, floor + 2.25, -9.8], [x, ceilingHeight(-9.8) - 0.4, -9.8 + dz], 0.06, "#6b4a34", 8);
  }

  // --- Windows, at the same height as those of the façade ---------------------
  const view = createForestView();
  for (let i = 1; i < 5; i++) {
    const z = -4 - i * 2.35;
    if (z < -11.5) continue;
    const pane = new Mesh(new PlaneGeometry(0.86, 1.16), view);
    pane.position.set(hall.right - 0.045, 2.3, z);
    pane.rotation.y = -Math.PI / 2;
    root.add(pane);
    for (const y of [1.68, 2.92]) pieces.board([0.14, 0.1, 1.08], [hall.right - 0.06, y, z], BEAM);
    for (const dz of [-0.48, 0.48]) pieces.board([0.14, 1.3, 0.1], [hall.right - 0.06, 2.3, z + dz], BEAM);
    pieces.board([0.05, 1.2, 0.035], [hall.right - 0.07, 2.3, z], BEAM);
    pieces.board([0.05, 0.035, 0.9], [hall.right - 0.07, 2.3, z], BEAM);
    // Red checked curtains
    for (const side of [-1, 1]) {
      for (let k = 0; k < 5; k++) {
        paint.box({ size: [0.03, 1.2, 0.045], position: [hall.right - 0.13 + (k % 2) * 0.02, 2.32, z + side * (0.3 + k * 0.045)], color: k % 2 ? "#a63a2c" : "#8a2c22" });
      }
    }
    metal.tube([new Vector3(hall.right - 0.13, 2.95, z - 0.62), new Vector3(hall.right - 0.13, 2.95, z + 0.62)], 0.012, 0.012, 8, "#2a211b");
  }

  // --- Fireplace of river stones ------------------------------------------------
  const { fireplace } = FURNITURE;
  const hearthZ = (fireplace.back + fireplace.front) / 2;
  const stones = ["#8b8479", "#776f66", "#9a9287", "#69635c", "#a39a8c"];
  const stone = (x: number, y: number, z: number, scale: number) => {
    const size = random.range(0.1, 0.17) * scale;
    pieces.ball("paint", [x, y, z], [size * 0.8, size * random.range(0.6, 0.85), size * random.range(0.9, 1.25)], pick(stones));
  };
  paint.box({ size: [0.5, 1.5, 0.42], position: [10.85, floor + 0.75, fireplace.back + 0.2], color: "#5c554d" });
  paint.box({ size: [0.5, 1.5, 0.42], position: [10.85, floor + 0.75, fireplace.front - 0.2], color: "#5c554d" });
  paint.box({ size: [0.5, 2.6, 1.86], position: [10.87, floor + 2.3, hearthZ], color: "#5c554d" });
  paint.box({ size: [0.06, 1.2, 1.2], position: [11.05, floor + 0.5, hearthZ], color: "#120d0a" });
  paint.box({ size: [0.78, 0.1, 2], position: [10.74, floor + 0.05, hearthZ], color: "#6d665d" });
  for (let y = 0.16; y < 3.3; y += 0.17) {
    for (let z = fireplace.back + 0.05; z <= fireplace.front; z += 0.2) {
      const isMouth = Math.abs(z - hearthZ) < 0.56 && y < 1.02 + 0.18 * Math.cos((z - hearthZ) * 2.7);
      if (!isMouth) stone(10.6 + random.range(-0.02, 0.02), floor + y, z + ((y / 0.17) % 2) * 0.08, 0.82);
    }
  }
  pieces.board([0.36, 0.13, 2.3], [10.5, floor + 1.42, hearthZ], "#5d3f2b");
  for (const [z, height, color] of [[-3.75, 0.24, "#3a7f86"], [-3.5, 0.15, "#c8a45a"], [-2.35, 0.3, "#8f3d2f"]] as const) {
    pieces.can("gloss", [10.48, floor + 1.485, z], height, 0.055, 0.035, color, 18);
  }
  for (const [dz, dy, turn] of [[-0.12, 0, 0.12], [0.14, 0, -0.1], [0, 0.13, 0.35]]) {
    pieces.log([10.84 + turn * 0.3, floor + 0.2 + dy, hearthZ - 0.32 + dz], [10.84 - turn * 0.3, floor + 0.2 + dy, hearthZ + 0.32 + dz], 0.065, "#33221a", 9);
  }
  const fire = createFire();
  for (const [x, scale] of [[10.8, 1], [10.68, 0.72]]) {
    const flame = new Mesh(new PlaneGeometry(0.98 * scale, 0.86 * scale), fire);
    flame.position.set(x, floor + 0.16 + 0.43 * scale, hearthZ);
    flame.rotation.y = -Math.PI / 2;
    root.add(flame);
  }

  // --- Armchairs, tables, coffee bar and other furniture ------------------------
  for (const { x, z } of FURNITURE.armchairs) {
    const turn = Math.atan2(10.8 - x, hearthZ - z);
    const place = (dx: number, dz: number): [number, number] => [
      x + dx * Math.cos(turn) + dz * Math.sin(turn), z - dx * Math.sin(turn) + dz * Math.cos(turn),
    ];
    const cushion = (size: [number, number, number], dx: number, y: number, dz: number, color: string) => {
      const [px, pz] = place(dx, dz);
      paint.box({ size, position: [px, floor + y, pz], rotation: [0, turn, 0], color });
    };
    cushion([0.72, 0.26, 0.66], 0, 0.27, 0, "#6d3a24");
    cushion([0.56, 0.13, 0.56], 0, 0.45, 0.05, "#8b4d30");
    cushion([0.72, 0.68, 0.17], 0, 0.66, -0.3, "#6d3a24");
    for (const side of [-0.34, 0.34]) cushion([0.14, 0.36, 0.7], side, 0.47, 0, "#7a4229");
    cushion([0.42, 0.3, 0.1], 0, 0.66, -0.17, "#c8a45a");
  }
  for (const { x, z } of FURNITURE.tables) {
    pieces.can("wood", [x, floor, z], 0.08, 0.3, 0.26, "#4b3325", 18);
    pieces.can("wood", [x, floor + 0.08, z], 0.64, 0.07, 0.07, "#5d3f2b", 12);
    pieces.can("wood", [x, floor + 0.72, z], 0.05, 0.52, 0.52, "#a0703f", 30);
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2 + 0.5;
      const [sx, sz] = [x + Math.cos(angle) * 0.72, z + Math.sin(angle) * 0.72];
      pieces.can("wood", [sx, floor + 0.42, sz], 0.06, 0.18, 0.18, "#8a5f3b", 20);
      for (let leg = 0; leg < 3; leg++) {
        const turn = (leg / 3) * Math.PI * 2;
        pieces.log([sx + Math.cos(turn) * 0.09, floor + 0.42, sz + Math.sin(turn) * 0.09], [sx + Math.cos(turn) * 0.17, floor, sz + Math.sin(turn) * 0.17], 0.02, "#54392a", 7);
      }
      const [cx, cz] = [x + Math.cos(angle) * 0.3, z + Math.sin(angle) * 0.3];
      if (i === 2) continue;
      pieces.can("gloss", [cx, floor + 0.77, cz], 0.012, 0.075, 0.085, "#efe6d2", 20);
      pieces.can("gloss", [cx, floor + 0.782, cz], 0.07, 0.03, 0.042, "#efe6d2", 18);
      pieces.can("paint", [cx, floor + 0.846, cz], 0.004, 0.037, 0.037, "#3a2115", 18);
    }
    // Lantern in the middle
    pieces.can("metal", [x, floor + 0.77, z], 0.03, 0.07, 0.07, "#2a2520", 16);
    pieces.can("glow", [x, floor + 0.8, z], 0.1, 0.022, 0.012, "#ffc56b", 12);
    pieces.can("metal", [x, floor + 0.95, z], 0.04, 0.07, 0.03, "#2a2520", 16);
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2;
      metal.tube([new Vector3(x + Math.cos(angle) * 0.058, floor + 0.79, z + Math.sin(angle) * 0.058), new Vector3(x + Math.cos(angle) * 0.058, floor + 0.96, z + Math.sin(angle) * 0.058)], 0.005, 0.005, 6, "#2a2520");
    }
  }

  const bar = FURNITURE.coffeeBar;
  const barX = (bar.left + bar.right) / 2;
  const barWidth = bar.right - bar.left;
  for (let i = 0; i < 14; i++) pieces.board([barWidth / 14 - 0.006, 1, 0.04], [bar.left + (i + 0.5) * (barWidth / 14), floor + 0.5, bar.back + 0.04], pick(LOG));
  pieces.board([barWidth, 1, 0.6], [barX, floor + 0.5, bar.back + 0.36], "#3d2a1e");
  pieces.board([barWidth + 0.12, 0.06, 0.8], [barX, floor + 1.03, bar.back + 0.36], "#a87444");
  metal.box({ size: [0.62, 0.36, 0.4], position: [barX - 0.5, floor + 1.26, bar.back + 0.5], color: "#b43c2c" });
  metal.box({ size: [0.66, 0.05, 0.46], position: [barX - 0.5, floor + 1.47, bar.back + 0.5], color: "#c9cfd0" });
  for (const dx of [-0.16, 0.16]) pieces.can("metal", [barX - 0.5 + dx, floor + 1.14, bar.back + 0.25], 0.06, 0.03, 0.03, "#d5dadb", 14);
  for (let i = 0; i < 8; i++) pieces.can("gloss", [barX + 0.2 + (i % 4) * 0.11, floor + 1.06 + Math.floor(i / 4) * 0.065, bar.back + 0.32], 0.065, 0.03, 0.042, ["#efe6d2", "#8fbf9c"][i % 2], 16);
  gloss.tube([new Vector3(barX + 0.8, floor + 1.06, bar.back + 0.4), new Vector3(barX + 0.8, floor + 1.32, bar.back + 0.4)], 0.13, 0.13, 26, "#d9e6e0");
  for (let i = 0; i < 5; i++) pieces.ball("paint", [barX + 0.8 + Math.cos(i * 1.3) * 0.06, floor + 1.09 + i * 0.03, bar.back + 0.4 + Math.sin(i * 1.3) * 0.06], [0.05, 0.02, 0.05], "#b9793f");
  for (const y of [1.75, 2.15]) {
    pieces.board([barWidth, 0.035, 0.2], [barX, floor + y, hall.front - 0.1], "#6d4c33");
    for (let x = bar.left + 0.12; x < bar.right - 0.05; x += 0.15) {
      pieces.can("gloss", [x, floor + y + 0.018, hall.front - 0.1], random.range(0.1, 0.26), 0.045, 0.035, pick(["#3f2a1d", "#54734a", "#b9764a", "#e8dcc0", "#8f3d2f"]), 14);
    }
  }
  const menu = createNeon("CAFÉ", 0.95, 0.4, "#ff7a3d");
  menu.position.set(barX, floor + 2.68, hall.front - 0.06);
  menu.rotation.y = Math.PI;
  root.add(menu);

  // The way down to the pastry shop, between both shops
  const way = (WELL.left + WELL.right) / 2;
  const signboard = createSign(materials, { text: "GORDA GAMARRA", width: 1.75, height: 0.42, board: "#6d2f3a", ink: "#ffe9c6" });
  signboard.position.set(way, floor + 2.3, hall.back + 0.13);
  const arrow = createNeon("tortas ↓", 1, 0.34, "#ff9ab0");
  arrow.position.set(way, floor + 1.85, hall.back + 0.14);
  root.add(signboard, arrow);
  for (const x of [WELL.left + 0.06, WELL.right - 0.06]) {
    pieces.log([x, floor, WELL.front], [x, floor + 1.05, WELL.front], 0.05, "#8a5f3b", 10);
    pieces.ball("metal", [x, floor + 1.09, WELL.front], 0.06, "#c9a24a");
  }

  // Rug at the entrance and another by the fire
  for (const [x, z, width, depth, base, stripes] of [
    [6.25, -7.3, 1.9, 2.6, "#7c2b22", "#e0c28a"], [9.35, -3, 1.5, 2.4, "#2f5a48", "#e0c28a"],
  ] as const) {
    const rug = picture(width, depth, (context, w, h) => {
      context.fillStyle = base;
      context.fillRect(0, 0, w, h);
      context.fillStyle = stripes;
      for (const y of [0.06, 0.1, 0.9, 0.94]) context.fillRect(0, h * y - 3, w, 6);
      for (let row = 0; row < 3; row++) {
        for (let i = 0; i < 5; i++) {
          const [cx, cy] = [w * (0.14 + i * 0.18), h * (0.28 + row * 0.22)];
          context.beginPath();
          context.moveTo(cx, cy - 22);
          context.lineTo(cx + 16, cy);
          context.lineTo(cx, cy + 22);
          context.lineTo(cx - 16, cy);
          context.fill();
        }
      }
      for (let i = 0; i < 5000; i++) {
        context.fillStyle = `rgb(${i % 2 ? "255 240 210" : "0 0 0"} / 7%)`;
        context.fillRect(random.next() * w, random.next() * h, 4, 1);
      }
    }, (map) => materials.lit(new MeshStandardMaterial({ map, roughness: 1 })));
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(x, floor + 0.012, z);
    root.add(rug);
  }

  // Canoe hanging from the beams, across the hall
  const hull = Array.from({ length: 13 }, (_, i) => {
    const t = i / 6 - 1;
    return { x: 5.2 + t * 2, y: 2.98 + t ** 4 * 0.17, girth: 0.33 * Math.sqrt(1 - t ** 4 * 0.985) };
  });
  for (let i = 1; i < hull.length; i++) {
    for (let k = 0; k < 9; k++) {
      const angle = Math.PI * (1 + (k + 0.5) / 9);
      const middle = (hull[i].girth + hull[i - 1].girth) / 2;
      pieces.board(
        [Math.abs(hull[i].x - hull[i - 1].x) + 0.01, 0.016, (Math.PI * middle) / 9 + 0.01],
        [(hull[i].x + hull[i - 1].x) / 2, (hull[i].y + hull[i - 1].y) / 2 + Math.sin(angle) * middle * 0.9, -8.9 + Math.cos(angle) * middle],
        k % 4 === 0 ? "#7d2f22" : "#9c4a30",
        [Math.PI / 2 - angle, 0, Math.atan2(hull[i].y - hull[i - 1].y, hull[i].x - hull[i - 1].x)],
      );
    }
  }
  for (const x of [3.9, 6.5]) {
    for (const z of [-9.22, -8.58]) metal.tube([new Vector3(x, 3, z), new Vector3(x, ceilingHeight(-8.9), z)], 0.008, 0.008, 6, "#c9b48a");
  }

  // Trophies on the wall that faces the entrance
  const time = { value: 0 };
  [[7, 1.05, -3.3, 1], [8, 0.8, -3.3, 2], [6, 0.7, 5.3, 3]].forEach(([species, length, , slot]) => {
    const spots: Record<number, [number, number, number, number]> = {
      1: [hall.left + 0.1, 2.35, -6.55, Math.PI / 2],
      2: [hall.left + 0.1, 2.35, -11.05, Math.PI / 2],
      3: [nook.left + 0.12, 2.3, -3, Math.PI / 2],
    };
    const [x, y, z, turn] = spots[slot];
    pieces.board([0.05, 0.46, length + 0.25], [x, y, z], "#4b3325");
    createFish(illustrationOf(SPECIES[species].id), time, materials.lit).then((fish) => {
      fish.scale.setScalar(length);
      fish.position.set(x + 0.09, y, z);
      fish.rotation.y = turn;
      root.add(fish);
    }, console.error);
  });

  // --- Lamps of the hall ----------------------------------------------------------
  const hallBox = inBox(hall).union(inBox(nook));
  const lamp = (position: Vector3, color: string, intensity: number, reach: number, room: Box3) =>
    lighting.add({ position, color: new Color(color), intensity, reach, room });
  lamp(pieces.pendant([6.25, 2.62, -7.2], ceilingHeight(-7.2), "#3a2f28"), "#ffc78c", 17, 11, hallBox);
  lamp(pieces.pendant([0.4, 2.62, -8.4], ceilingHeight(-8.4), "#3a2f28"), "#ffc78c", 15, 11, hallBox);
  const firelight = lamp(new Vector3(10.1, floor + 0.8, hearthZ), "#ff8a45", 9, 9, hallBox);

  pieces.finish(root, materials);

  // --- What can be seen from each place ---------------------------------------------
  const opening = (left: number, right: number, back: number, front: number, height: number) =>
    new Box3(new Vector3(left, floor, back), new Vector3(right, floor + height, front));
  const roomBox = ({ left, right, back, front }: Rect) =>
    new Box3(new Vector3(left, -2, back), new Vector3(right, 8, front));
  const doorway = opening(door.from, door.to, -5.4, -4.9, door.height);
  const rooms = new Rooms(doorway, [
    { box: roomBox(casino), opening: opening(casinoDoor.from, casinoDoor.to, casino.back - 0.15, casino.back + 0.15, casinoDoor.height) },
    { box: roomBox(club), opening: opening(club.right, hall.left, clubDoor.from, clubDoor.to, clubDoor.height) },
    { box: roomBox(secret), opening: opening(secretDoor.from, secretDoor.to, club.front - 0.05, secret.back + 0.05, secretDoor.height), parent: 1 },
  ]);
  rooms.add(root);

  // Light that comes out through the door. It is outside, so it belongs to no room.
  const spill = new Mesh(
    new PlaneGeometry(1.9, 2.6),
    new ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying vec2 vUv; void main() { float side = smoothstep(0.0, 0.3, vUv.x) * smoothstep(1.0, 0.7, vUv.x); gl_FragColor = vec4(1.0, 0.55, 0.22, 0.34 * side * vUv.y * vUv.y); }",
    }),
  );
  spill.rotation.x = -Math.PI / 2;
  spill.position.set(6.25, floor + 0.012, -3.68);
  root.add(spill);

  // --- Establishments ---------------------------------------------------------------
  const venues: VenueModel[] = [];
  const install = (venue: VenueModel, room: Box3, place: { x: number; z: number; flipped?: boolean }, sway: number) => {
    venues.push(venue);
    root.add(installVenue(venue, lighting, room, { ...place, y: floor }));
    rooms.add(venue.root, sway);
  };
  const overCounter = ceilingHeight(-13) - floor;
  install(createFishmonger(materials, overCounter), hallBox, VENUE_PLACES.fishmonger, 0.6);
  install(createTackleShop(materials, overCounter), hallBox, VENUE_PLACES.tackle, 0.6);
  const casinoModel = createCasino(materials, ceilingHeight(-5.25) - floor);
  install(casinoModel, inBox(casino), VENUE_PLACES.casino, 0.6);
  // Its beams of light sweep the dance floor.
  install(createClub(materials, ceilingHeight(-15.7) - floor, music), inBox(club), VENUE_PLACES.club, 2.5);

  lighting.update();

  const hidden = createSecretRoom(materials, wood, reflections);
  root.add(hidden.root, hidden.door);
  rooms.add(hidden.root, 0.3);

  const pastry = createPastryShop(wood, reflections);
  root.add(pastry.root);
  const skins = new Map<string, MeshStandardMaterial>();

  const flicker = (seconds: number, it: Lamp) => {
    it.intensity = 10 + Math.sin(seconds * 9.1) * 0.9 + Math.sin(seconds * 14.7) * 0.7 + Math.sin(seconds * 3.3) * 0.7;
  };
  return {
    root,
    spin: casinoModel.spin,
    celebrate: casinoModel.celebrate,
    lobo: createLobo(materials),
    pastry,
    dress(color) {
      const key = color.getHexString();
      let material = skins.get(key);
      if (!material) skins.set(key, (material = materials.lit(new MeshStandardMaterial({ color, roughness: 0.75 }))));
      return material;
    },
    isDoorSeen: (frustum) => frustum.intersectsBox(doorway),
    update(seconds, delta, frustum, eye, isInside, state, offering) {
      rooms.update(frustum, eye, isInside);
      // Nothing to draw behind a shut door, unless someone is in there.
      hidden.root.visible = state.isOpen || isBehindSecretDoor(eye.x, eye.z);
      hidden.update(seconds, delta, eye, state, offering);
      // Only seen from the back of the hall, down its stairs.
      pastry.root.visible = eye.z < -6 && eye.x > club.right;
      if (pastry.root.visible) pastry.update(seconds, delta, eye);
      fire.uniforms.time.value = seconds;
      flicker(seconds, firelight);
      for (const venue of venues) venue.update?.(seconds, delta);
      lighting.update();
    },
  };
}
