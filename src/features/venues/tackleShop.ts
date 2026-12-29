import { Group, Vector3 } from "three";
import { Figure, idle } from "@/components/three/figure";
import { createRandom } from "@/components/three/noise";
import { BAITS } from "@/features/game/catalog";
import { GEAR } from "@/features/game/gear";
import { createLure } from "@/features/game/client/effects";
import { createSign, Pieces, type KitMaterials, type VenueModel } from "./kit";

const LURES = BAITS.filter((bait) => "isLure" in bait);
const LINES = ["#e8e4d4", "#7fc4b8", "#e0b04a", "#c0523f", "#3d6fa3", "#6b7f3a"];

/** Counter, rack of rods and shelves of tackle. It sells equipment. */
export function createTackleShop(materials: KitMaterials, ceiling: number): VenueModel {
  const root = new Group();
  const random = createRandom(733);
  const pieces = new Pieces(random);
  const { paint, gloss, metal } = pieces;
  const pick = (palette: string[]) => palette[Math.floor(random.next() * palette.length)];

  // Counter of upright boards with a thick top and a glass case
  for (let i = 0; i < 44; i++) {
    pieces.board([0.155, 0.9, 0.04], [-3.5 + (i + 0.5) * 0.159, 0.47, -0.08], pick(["#7a5236", "#6c4730", "#855c3d", "#74503a"]));
  }
  pieces.board([7, 0.9, 0.6], [0, 0.45, -0.42], "#3f2b1e");
  pieces.board([7.2, 0.07, 0.86], [0, 0.955, -0.42], "#a87444");
  pieces.board([7.05, 0.1, 0.06], [0, 0.07, -0.03], "#38261b");

  // On the counter: a till, a jar of floats, spools and an open tackle box
  metal.box({ size: [0.42, 0.2, 0.36], position: [2.6, 1.09, -0.45], color: "#7c5a2c" });
  metal.box({ size: [0.38, 0.22, 0.12], position: [2.6, 1.28, -0.56], rotation: [-0.25, 0, 0], color: "#94703a" });
  for (let i = 0; i < 12; i++) {
    gloss.box({ size: [0.032, 0.02, 0.032], position: [2.48 + (i % 4) * 0.08, 1.2, -0.42 + Math.floor(i / 4) * 0.055], color: "#f3ead0" });
  }
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    const [x, z] = [1.75 + Math.cos(angle) * 0.055, -0.4 + Math.sin(angle) * 0.055];
    pieces.ball("gloss", [x, 1.1 + (i % 3) * 0.05, z], [0.03, 0.04, 0.03], i % 2 ? "#e2402f" : "#f3efe4");
    gloss.tube([new Vector3(x, 1.12 + (i % 3) * 0.05, z), new Vector3(x + 0.01, 1.26 + (i % 3) * 0.04, z)], 0.004, 0.003, 6, "#ffb02e");
  }
  pieces.can("metal", [1.75, 0.99, -0.4], 0.12, 0.095, 0.1, "#9aa6a2", 24);
  for (let i = 0; i < 9; i++) {
    const [x, y] = [-2.95 + (i % 5) * 0.17 + (i > 4 ? 0.085 : 0), 0.995 + (i > 4 ? 0.09 : 0)];
    pieces.can("paint", [x, y, -0.35], 0.012, 0.07, 0.07, "#22282a", 20);
    pieces.can("gloss", [x, y + 0.012, -0.35], 0.06, 0.056, 0.056, LINES[i % LINES.length], 20);
    pieces.can("paint", [x, y + 0.072, -0.35], 0.012, 0.07, 0.07, "#22282a", 20);
  }
  gloss.box({ size: [0.62, 0.05, 0.34], position: [-1.45, 1.015, -0.4], color: "#3a6b57" });
  for (const x of [-1.75, -1.55, -1.35, -1.15]) gloss.box({ size: [0.012, 0.07, 0.34], position: [x, 1.05, -0.4], color: "#2f5646" });
  for (let i = 0; i < 22; i++) {
    pieces.ball("gloss", [random.range(-1.72, -1.18), 1.052, random.range(-0.54, -0.27)], [0.022, 0.012, 0.012], pick(["#ff8a3d", "#e2402f", "#ffe672", "#9ad1c5"]));
  }
  gloss.box({ size: [0.62, 0.34, 0.03], position: [-1.45, 1.2, -0.59], rotation: [-0.2, 0, 0], color: "#3a6b57" });

  // Back wall: boards, a rack with the real rods and shelves on both sides
  for (let i = 0; i < 44; i++) {
    pieces.board([0.158, 2.9, 0.03], [-3.5 + (i + 0.5) * 0.159, 1.45, -3.46], pick(["#6d4c36", "#7a573d", "#634431", "#725139"]));
  }
  for (const y of [0.42, 1.75]) pieces.board([3, 0.1, 0.1], [0, y, -3.36], "#4a3324");
  GEAR.rod.forEach((rod, i) => {
    for (const dx of [-0.14, 0.14]) {
      const x = -1.2 + i * 0.6 + dx;
      const top = 2.55 + random.range(-0.08, 0.1);
      gloss.tube([new Vector3(x, 0.72, -3.3), new Vector3(x, top, -3.32)], 0.0125, 0.004, 10, rod.color);
      gloss.tube([new Vector3(x, 0.38, -3.3), new Vector3(x, 0.72, -3.3)], 0.019, 0.017, 12, "#b98d5e", { capped: true });
      for (let ring = 1; ring < 5; ring++) {
        const y = 0.8 + ring * ((top - 0.8) / 5);
        metal.tube([new Vector3(x, y - 0.012, -3.29), new Vector3(x, y + 0.012, -3.29)], 0.0165, 0.0165, 10, "#d7b45a");
      }
      metal.tube([new Vector3(x, 0.66, -3.255), new Vector3(x, 0.72, -3.255)], 0.04, 0.034, 16, "#b7c0c2", { capped: true });
      paint.tube([new Vector3(x + 0.03, 0.69, -3.25), new Vector3(x + 0.1, 0.69, -3.23)], 0.008, 0.012, 8, "#1b1d20", { capped: true });
    }
  });

  for (const side of [-1, 1]) {
    const middle = side * 2.62;
    for (const x of [middle - 0.86, middle + 0.86]) pieces.board([0.05, 2.5, 0.36], [x, 1.25, -3.26], "#54392a");
    for (const [level, y] of [0.12, 0.72, 1.3, 1.86, 2.42].entries()) {
      pieces.board([1.72, 0.04, 0.36], [middle, y, -3.26], "#6d4c33");
      if (level === 4) continue;
      for (let x = middle - 0.72; x < middle + 0.76; x += 0.24) {
        const kind = (level + (side > 0 ? 2 : 0)) % 4;
        if (kind === 0) {
          // Boxes
          const height = random.range(0.16, 0.34);
          paint.box({ size: [0.2, height, 0.24], position: [x, y + 0.02 + height / 2, -3.24], color: pick(["#b9764a", "#3f6f63", "#8f3d2f", "#c8a45a"]) });
          paint.box({ size: [0.13, 0.05, 0.004], position: [x, y + 0.02 + height / 2, -3.118], color: "#f3ead0" });
        } else if (kind === 1) {
          // Spools
          for (const dy of [0, 0.09]) {
            pieces.can("paint", [x, y + 0.02 + dy, -3.2], 0.01, 0.075, 0.075, "#23282b", 18);
            pieces.can("gloss", [x, y + 0.03 + dy, -3.2], 0.066, 0.06, 0.06, pick(LINES), 18);
          }
        } else if (kind === 2) {
          // Reels
          pieces.can("metal", [x, y + 0.02, -3.2], 0.06, 0.05, 0.05, "#2f353c", 18);
          pieces.can("metal", [x, y + 0.08, -3.2], 0.06, 0.036, 0.036, "#d8c48a", 18);
          pieces.can("metal", [x, y + 0.14, -3.2], 0.014, 0.05, 0.05, pick(["#c0392b", "#aab0b7", "#e0ab3a", "#2f5a8c"]), 18);
          metal.tube([new Vector3(x + 0.05, y + 0.05, -3.2), new Vector3(x + 0.1, y + 0.05, -3.17)], 0.007, 0.007, 6, "#c3c8cd");
        } else {
          pieces.can("gloss", [x, y + 0.02, -3.2], 0.17, 0.06, 0.06, pick(["#7fa3a0", "#a8743d", "#8a9f5a"]), 16);
          pieces.can("paint", [x, y + 0.19, -3.2], 0.03, 0.064, 0.064, "#2f2a26", 16);
        }
      }
    }
  }

  // A landing net and a hat on the left post, lures hanging over the counter
  for (const x of [-3.52, 3.52]) pieces.log([x, 0, -0.1], [x, ceiling, -0.1], 0.085, "#5f4430");
  pieces.log([-3.5, 2.42, -0.1], [3.5, 2.42, -0.1], 0.06, "#6b4d36");
  const loop = Array.from({ length: 21 }, (_, i) => {
    const angle = (i / 20) * Math.PI * 2;
    return new Vector3(-3.4 + Math.cos(angle) * 0.2, 1.75 + Math.sin(angle) * 0.26, 0.02);
  });
  metal.tube(loop, 0.009, 0.009, 7, "#9aa6a2");
  pieces.log([-3.4, 1.49, 0.02], [-3.4, 1.05, 0.04], 0.016, "#a87444", 8);
  for (let i = 0; i < 9; i++) {
    const lure = createLure(LURES[i % LURES.length].id);
    const x = -2.6 + i * 0.65;
    const drop = 0.2 + ((i * 7) % 4) * 0.05;
    paint.tube([new Vector3(x, 2.4, -0.1), new Vector3(x, 2.4 - drop, -0.1)], 0.002, 0.002, 4, "#e8e4d4");
    lure.position.set(x, 2.4 - drop, -0.1);
    lure.rotation.set(-Math.PI / 2, 0, i * 1.3);
    lure.scale.multiplyScalar(0.72);
    lure.traverse((part) => {
      if (!("material" in part)) return;
      const { material } = part as { material: Parameters<KitMaterials["lit"]>[0] };
      materials.lit(material);
    });
    root.add(lure);
  }

  const sign = createSign(materials, { text: "TIENDA DE PESCA", width: 3.6, height: 0.56, board: "#8a2f22", ink: "#f6e7c1" });
  sign.position.set(0, 2.82, 0.03);
  root.add(sign);
  pieces.board([3.74, 0.68, 0.05], [0, 2.82, -0.01], "#3c2a1e");

  const lamps = [-2, 2].map((x) => ({
    position: pieces.pendant([x, 2.05, -0.95], ceiling, "#8a2f22"),
    color: "#ffd9ae", intensity: 12, reach: 8,
  }));

  const seller = new Figure(
    {
      build: "woman", skin: "#d8a27c", hair: "#5b2d18", hairstyle: "ponytail",
      top: "#a33b2c", sleeves: "long", bottom: "#3a4657", shoes: "#2a1c14", apron: "#5d4a34",
    },
    materials.skin,
  );
  seller.root.position.set(0.4, 0, -1.5);
  root.add(seller.root);

  pieces.finish(root, materials);
  return { root, lamps, update: (seconds) => idle(seller, seconds, 2.4) };
}
