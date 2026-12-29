import { Group, Vector3 } from "three";
import { Figure, idle } from "@/components/three/figure";
import { createRandom } from "@/components/three/noise";
import { SPECIES, illustrationOf } from "@/features/game/catalog";
import { createFish } from "@/features/game/client/fishModel";
import { createSign, Pieces, type KitMaterials, type VenueModel } from "./kit";

const MINT = "#8fbf9c";
const TILE = ["#dfe7dd", "#d3ddd4", "#e6ece3"];

/** Counter with ice and fish. It buys what players catch. */
export function createFishmonger(materials: KitMaterials, ceiling: number): VenueModel {
  const root = new Group();
  const random = createRandom(311);
  const pieces = new Pieces(random);
  const { gloss, paint, metal } = pieces;
  const pick = (palette: string[]) => palette[Math.floor(random.next() * palette.length)];

  // Counter: tiled front, wooden plinth and a tray of ice that leans forward.
  pieces.board([5.7, 0.1, 0.84], [0, 0.05, -0.42], "#3b2a1f");
  paint.box({ size: [5.6, 0.72, 0.7], position: [0, 0.45, -0.42], color: "#8d9a90" });
  for (let column = 0; column < 35; column++) {
    for (let row = 0; row < 4; row++) {
      const x = -2.72 + column * 0.16;
      gloss.box({
        size: [0.152, 0.17, 0.02], position: [x, 0.2 + row * 0.178, -0.062],
        color: row === 3 || (column + row) % 6 === 0 ? MINT : pick(TILE),
      });
    }
  }
  metal.box({ size: [5.74, 0.05, 0.06], position: [0, 0.9, -0.03], color: "#b9c3c4" });
  metal.box({ size: [4, 0.04, 0.84], position: [-0.8, 0.93, -0.42], rotation: [0.2, 0, 0], color: "#a9b4b6" });
  // Crushed ice over a white bed
  paint.box({ size: [3.96, 0.03, 0.8], position: [-0.8, 0.952, -0.42], rotation: [0.2, 0, 0], color: "#dcebf2" });
  for (let i = 0; i < 1700; i++) {
    const size = random.range(0.012, 0.03);
    const z = random.range(-0.8, -0.05);
    gloss.box({
      size: [size, size * 0.8, size],
      position: [random.range(-2.76, 1.16), 0.972 - (z + 0.42) * 0.2 + random.range(-0.006, 0.008), z],
      rotation: [random.range(0, 3), random.range(0, 3), 0],
      color: pick(["#e6f4fa", "#d3e8f2", "#f4fbff", "#c4dfec"]),
    });
  }
  // Price tags stuck in the ice
  for (let i = 0; i < 6; i++) {
    paint.box({ size: [0.13, 0.085, 0.006], position: [-2.5 + i * 0.68, 0.98, -0.06], rotation: [-0.25, 0, 0], color: "#fff6da" });
    paint.box({ size: [0.09, 0.014, 0.008], position: [-2.5 + i * 0.68, 0.99, -0.056], rotation: [-0.25, 0, 0], color: "#c0392b" });
  }

  // Working end: board, knife, scale and paper roll
  pieces.board([1.55, 0.06, 0.84], [2.02, 0.93, -0.42], "#a9794a");
  pieces.board([0.62, 0.035, 0.36], [1.7, 0.975, -0.36], "#d5a86c");
  metal.box({ size: [0.26, 0.004, 0.045], position: [1.72, 0.998, -0.3], rotation: [0, 0.4, 0], color: "#d5dadb" });
  paint.box({ size: [0.13, 0.018, 0.024], position: [1.9, 1, -0.375], rotation: [0, 0.4, 0], color: "#2a1a12" });
  gloss.box({ size: [0.36, 0.13, 0.3], position: [2.45, 1.025, -0.44], color: "#c8452f" });
  metal.box({ size: [0.4, 0.018, 0.34], position: [2.45, 1.115, -0.44], color: "#cfd6d7" });
  gloss.box({ size: [0.2, 0.09, 0.012], position: [2.45, 1.03, -0.284], color: "#f7f1dd" });
  metal.tube([new Vector3(2.45, 1.11, -0.6), new Vector3(2.45, 1.42, -0.6)], 0.012, 0.012, 8, "#aab4b6");

  // Back wall: tiles, shelf with tins and jars, and a rail with hooks
  for (let column = 0; column < 29; column++) {
    for (let row = 0; row < 8; row++) {
      gloss.box({
        size: [0.192, 0.192, 0.015], position: [-2.8 + column * 0.2, 0.32 + row * 0.2, -3.44],
        color: row === 7 ? MINT : pick(TILE),
      });
    }
  }
  pieces.board([5.7, 0.05, 0.3], [0, 2.02, -3.3], "#6d4c33");
  for (let x = -2.7; x < 2.75; x += random.range(0.13, 0.24)) {
    const height = random.range(0.09, 0.22);
    if (random.next() < 0.45) {
      gloss.tube([new Vector3(x, 2.045, -3.28), new Vector3(x, 2.045 + height, -3.28)], 0.05, 0.05, 16,
        pick(["#b9483a", "#3a7f86", "#e0b04a", "#54734a"]), { capped: true });
      metal.tube([new Vector3(x, 2.045 + height, -3.28), new Vector3(x, 2.05 + height, -3.28)], 0.052, 0.052, 16, "#c9cfd0", { capped: true });
    } else {
      pieces.can("gloss", [x, 2.045, -3.28], height * 0.8, 0.046, 0.046, pick(["#8a9f5a", "#a8743d", "#7fa3a0"]), 16);
      pieces.can("paint", [x, 2.045 + height * 0.8, -3.28], 0.028, 0.049, 0.049, "#d8c7a0", 16);
    }
  }
  metal.tube([new Vector3(-2.7, 1.72, -3.25), new Vector3(1.1, 1.72, -3.25)], 0.013, 0.013, 8, "#a5afb0");
  // Stacked crates and a bucket
  for (const [x, y, z, turn] of [[2.25, 0, -2.95, 0.05], [2.25, 0.29, -2.95, -0.08], [1.5, 0, -3, 0.1]]) {
    for (const dy of [0.05, 0.15, 0.25]) {
      for (const dz of [-0.2, 0.2]) pieces.board([0.6, 0.07, 0.016], [x, y + dy, z + dz], "#a07a4c", [0, turn, 0]);
      for (const dx of [-0.29, 0.29]) pieces.board([0.016, 0.07, 0.4], [x + dx, y + dy, z], "#8d693f", [0, turn, 0]);
    }
    pieces.board([0.58, 0.015, 0.4], [x, y + 0.015, z], "#7d5c37", [0, turn, 0]);
  }

  // Striped awning on two posts
  for (const x of [-2.82, 2.82]) pieces.log([x, 0, -0.08], [x, 2.62, -0.08], 0.075, "#5f4430");
  for (let i = 0; i < 26; i++) {
    const x = -2.86 + (i + 0.5) * 0.22;
    const color = i % 2 ? "#e9e6d6" : "#5f9c7d";
    paint.box({ size: [0.22, 0.02, 1.02], position: [x, 2.52, 0.06], rotation: [0.36, 0, 0], color });
    pieces.ball("paint", [x, 2.335, 0.535], [0.11, 0.09, 0.012], color);
  }

  const sign = createSign(materials, { text: "PESCADERÍA", width: 2.9, height: 0.52, board: "#2f5a48", ink: "#f3ead0" });
  sign.position.set(0, 2.86, 0.02);
  sign.rotation.x = 0.06;
  root.add(sign);
  pieces.board([3.02, 0.64, 0.05], [0, 2.86, -0.015], "#3c2a1e", [0.06, 0, 0]);

  // Today's fish: one of each species on the ice, some hanging behind.
  const time = { value: 0 };
  const put = (id: string, length: number, place: (fish: Group) => void) => {
    const holder = new Group();
    place(holder);
    root.add(holder);
    createFish(illustrationOf(id), time, materials.lit).then((fish) => {
      fish.scale.setScalar(length);
      holder.add(fish);
    }, console.error);
  };
  const sizes = [0.2, 0.24, 0.36, 0.34, 0.42, 0.36, 0.46, 0.5, 0.62, 0.86];
  let x = -2.6;
  SPECIES.forEach(({ id }, i) => {
    if (i > 7) return;
    const z = i % 2 ? -0.25 : -0.55;
    put(id, sizes[i], (fish) => {
      fish.position.set(x + sizes[i] / 2, 1.0 - (z + 0.42) * 0.2, z);
      fish.rotation.set(-Math.PI / 2 + 0.2, 0, random.range(-0.18, 0.18));
    });
    x += sizes[i] * 0.62 + 0.18;
  });
  [SPECIES[8], SPECIES[7], SPECIES[9]].forEach(({ id }, i) =>
    put(id, [0.62, 0.52, 0.88][i], (fish) => {
      fish.position.set(-2.2 + i * 1.25, 1.72 - [0.33, 0.28, 0.46][i], -3.2);
      fish.rotation.set(0, 0, -Math.PI / 2);
    }),
  );

  const lamps = [-1.7, 1.3].map((lampX) => ({
    position: pieces.pendant([lampX, 2.1, -0.75], ceiling, "#2f5a48"),
    color: "#ffe6c8", intensity: 11, reach: 8,
  }));

  const seller = new Figure(
    {
      build: "man", skin: "#b9835e", hair: "#8f8a83", hairstyle: "short", beard: true,
      top: "#dfe3dc", sleeves: "short", bottom: "#33424a", shoes: "#1f1a17",
      apron: "#3f7d62", hat: "#e9e6d6",
    },
    materials.skin,
  );
  seller.root.position.set(0.95, 0, -1.35);
  root.add(seller.root);

  pieces.finish(root, materials);
  return { root, lamps, update: (seconds) => idle(seller, seconds, 0.7) };
}
