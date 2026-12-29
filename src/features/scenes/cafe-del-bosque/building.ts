import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3,
  type Material,
} from "three";
import { GeometryBatch } from "@/components/three/GeometryBatch";
import { createRandom, fbm, noise, smoothstep } from "@/components/three/noise";
import { bake, canvasTexture, createCanvas } from "@/components/three/textures";
import { BUILDING, INTERIOR } from "./layout";
import type { Materials } from "./materials";
import { createSign } from "./sign";

const BLACK = "#050709";
const MINT = "#8fbf8c";
const MINT_GAP = "#1c2e25";
const DARK_WOOD = ["#4a413b", "#3d3632", "#574c45", "#34302d", "#62554b"];
const WARM_WOOD = ["#6b5647", "#7d6553", "#5a483d", "#735d4d", "#4f4037"];

const random = createRandom(1874);
const pick = (palette: string[]) =>
  palette[Math.floor(random.next() * palette.length)];
const uvOffset = (): [number, number] => [random.next(), random.next() * 4];

/** Vertical boards along x (facing z) or along z (facing x). */
function boards(
  batch: GeometryBatch,
  options: {
    along: "x" | "z";
    from: number;
    to: number;
    bottom: number;
    top: number | ((position: number) => number);
    /** Plane of the wall and direction it faces. */
    plane: number;
    facing: 1 | -1;
    pitch?: number;
    gap?: number;
    palette?: string[];
  },
) {
  const { along, from, to, bottom, top, plane, facing } = options;
  const { pitch = 0.165, gap = 0.045, palette = DARK_WOOD } = options;
  const count = Math.round((to - from) / pitch);
  const step = (to - from) / count;
  for (let i = 0; i < count; i++) {
    const centre = from + step * (i + 0.5);
    const end = typeof top === "number" ? top : top(centre);
    const depth = 0.045 + random.next() * 0.012;
    const out = plane + facing * (depth / 2);
    const height = end - bottom;
    batch.box({
      size:
        along === "x"
          ? [step - gap, height, depth]
          : [depth, height, step - gap],
      position:
        along === "x"
          ? [centre, bottom + height / 2, out]
          : [out, bottom + height / 2, centre],
      color: pick(palette),
      uvOffset: uvOffset(),
    });
  }
}

/**
 * Ribbed sheet facing +z, centred on the origin. Ribs are real geometry, so they
 * catch light and shade. UVs run from 0 to 1 when `metres` is false.
 */
function ribbedPanel(
  width: number,
  height: number,
  pitch: number,
  rib: number,
  depth: number,
  tint: { rib: string; gap: string },
  metres: boolean,
): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const ribColor = new Color(tint.rib);
  const gapColor = new Color(tint.gap);

  const strip = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    color: Color,
    light: number,
  ) => {
    const base = positions.length / 3;
    const length = Math.hypot(x1 - x0, z1 - z0) || 1;
    for (const [x, z] of [
      [x0, z0],
      [x1, z1],
    ]) {
      for (const y of [-height / 2, height / 2]) {
        positions.push(x - width / 2, y, z);
        normals.push(-(z1 - z0) / length, 0, (x1 - x0) / length);
        uvs.push(
          metres ? x : x / width,
          metres ? y + height : y / height + 0.5,
        );
        colors.push(color.r * light, color.g * light, color.b * light);
      }
    }
    indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  };

  const count = Math.round(width / pitch);
  const step = width / count;
  const slope = Math.min(0.012, (step - rib) / 3);
  for (let i = 0; i < count; i++) {
    const x = i * step;
    const gap = step - rib - slope * 2;
    const light = 0.92 + random.next() * 0.12;
    strip(x, 0, x + gap, 0, gapColor, light);
    strip(x + gap, 0, x + gap + slope, depth, ribColor, light * 0.9);
    strip(x + gap + slope, depth, x + step - slope, depth, ribColor, light);
    strip(x + step - slope, depth, x + step, 0, ribColor, light * 0.9);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}

/**
 * Sections of the sign wall from left to right: where each one ends (0..1) and
 * how much pale paint is left on it. Read from the front photo.
 */
const PAINT_SECTIONS: [end: number, paint: number][] = [
  [0.1, 0.56],
  [0.197, 0.16],
  [0.285, 0.5],
  [0.383, 0.8],
  [0.474, 0.42],
  [0.57, 0.36],
  [0.675, 0.76],
  [0.763, 0.4],
  [0.885, 0.68],
  [1, 0.36],
];

function createPaintedWood() {
  const { map, bumpMap } = bake(
    1280,
    400,
    (u, v) => {
      const section = PAINT_SECTIONS.findIndex(([end]) => u <= end);
      const level = PAINT_SECTIONS[Math.max(0, section)][1];
      const x = u * 9.7;
      const y = v * 2.9;
      const board = Math.floor(x / 0.115);
      const tone = noise(board * 3.7, 11.5) - 0.5;
      const grain = fbm(x * 26, y * 2.2, 3);
      const fibre = noise(x * 90, y * 7);
      const wear =
        fbm(x * 3.1 + section * 13, y * 1.5 + section * 5, 4) * 0.5 +
        fbm(x * 15, y * 3.1, 3) * 0.5;
      const edge = level - 0.5 + (wear - 0.5) * 2.1 + (grain - 0.5) * 0.25 + tone * 0.22;
      // Paint flakes off in two layers: a thin faded one and a solid one.
      const paint =
        smoothstep(-0.1, 0.02, edge) * 0.42 + smoothstep(0.05, 0.12, edge) * 0.58;
      const shade = 0.72 + grain * 0.42 + fibre * 0.14 + tone * 0.28;
      const rust =
        smoothstep(0.7, 0.8, fbm(x * 6 + 70, y * 3 + 20, 3)) * (1 - paint);
      const mix = (dark: number, pale: number, orange: number) =>
        (dark + (pale - dark) * paint) * (1 - rust * 0.6) + orange * rust * 0.6;
      return [
        mix(66, 143, 138) * shade,
        mix(54, 127, 84) * shade,
        mix(48, 107, 56) * shade,
        0.25 + grain * 0.35 + paint * 0.3 + fibre * 0.1,
      ];
    },
    { repeat: false },
  );
  return new MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 1.6,
    vertexColors: true,
    roughness: 0.88,
  });
}

type Point = [x: number, y: number];

/** Heartbeat reliefs. Metres from the panel's left edge and vertical centre. */
const PULSE_LEFT: Point[][] = [
  [
    [0.74, 0.02], [1.82, 0.02], [1.92, 0.12], [2.03, 0.49], [2.1, 0.49],
    [2.16, -0.36], [2.22, -0.38], [2.34, 0.3], [2.42, 0.3], [2.6, -0.13],
    [2.67, -0.13], [2.7, 0.01], [3.28, 0.01], [3.42, -0.42], [3.49, -0.42],
    [3.6, 0.52], [3.65, 0.5], [3.82, -0.49], [3.87, -0.49], [3.92, 0],
    [4.64, 0], [4.66, -0.09], [4.76, -0.09], [4.76, 0.03],
  ],
  [[0.1, 0.28], [0.14, 0.1], [0.22, -0.14], [0.32, -0.12], [0.36, 0.06]],
  [[0.45, -0.24], [0.46, 0.2], [0.56, 0.2], [0.57, -0.05]],
  [[0.68, 0.2], [0.72, 0.02]],
];
const PULSE_RIGHT: Point[][] = [
  [
    [0.22, 0], [0.76, 0], [0.88, 0.28], [0.97, 0.47], [1.06, -0.36],
    [1.12, -0.3], [1.28, 0.18], [1.38, -0.21], [1.58, 0.3], [1.7, 0],
    [2.5, 0], [2.63, 0.4], [2.81, -0.33], [3.02, 0.18], [3.12, -0.14],
    [3.24, 0.36], [3.34, 0], [4.42, 0], [4.46, -0.1], [4.54, -0.1],
    [4.54, 0.02],
  ],
];
const GLYPH_RIGHT: Point[][] = [
  [[0, 0.22], [0.3, 0.22], [0.3, 0.12], [0, 0.12]],
  [[0.22, 0.12], [0.22, -0.12]],
  [[0, -0.12], [0.3, -0.12], [0.3, -0.22], [0, -0.22]],
  [[0.22, 0], [0.4, 0]],
];

function addRelief(
  batch: GeometryBatch,
  lines: Point[][],
  place: (point: Point) => Vector3,
) {
  for (const line of lines) {
    batch.tube(line.map(place), 0.032, 0.032, 6, "#a9d3a2");
  }
}

function createParapetTexture() {
  const { canvas, context } = createCanvas(1024, 256);
  const image = context.createImageData(1024, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 1024; x++) {
      const stain = fbm(x / 60, y / 40, 4);
      const drip = noise(x / 9, y / 120);
      const value = 150 + stain * 85 - drip * 26 + noise(x / 2, y / 2) * 14;
      const i = (y * 1024 + x) * 4;
      image.data[i] = value;
      image.data[i + 1] = value * 0.955;
      image.data[i + 2] = value * 0.89;
      image.data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  // Worn engraving. 1024 px cover the 8.8 m of the wall.
  context.fillStyle = "rgba(52, 46, 42, 0.72)";
  context.textBaseline = "alphabetic";
  context.font = '600 52px "Times New Roman", Times, serif';
  context.letterSpacing = "9px";
  context.fillText("DE 1874", 84, 150);
  context.font = '700 118px "Times New Roman", Times, serif';
  context.letterSpacing = "26px";
  context.fillText("TI", 428, 128);
  // The rest of the lettering is unreadable in the photos: only traces remain.
  context.globalAlpha = 0.16;
  context.fillText("I I I I", 640, 128);
  return canvasTexture(canvas);
}

function createBlockTexture() {
  const { canvas, context } = createCanvas(512, 256);
  context.fillStyle = "#4d5563";
  context.fillRect(0, 0, 512, 256);
  const rows = 8;
  for (let row = 0; row < rows; row++) {
    for (let column = -1; column < 9; column++) {
      const light = 104 + random.next() * 22;
      context.fillStyle = `rgb(${light * 0.92}, ${light}, ${light * 1.18})`;
      context.fillRect(
        column * 64 + (row % 2) * 32 + 2,
        row * 32 + 2,
        60,
        28,
      );
    }
  }
  return canvasTexture(canvas);
}

export function createBuilding(materials: Materials): Group {
  const building = new Group();
  const wood = new GeometryBatch();
  const trim = new GeometryBatch();
  const mintRelief = new GeometryBatch();
  const metal = new GeometryBatch();
  const concrete = new GeometryBatch();

  const add = (geometry: BufferGeometry, material: Material, shadow = true) => {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    building.add(mesh);
    return mesh;
  };
  const black = (
    size: [number, number, number],
    position: [number, number, number],
    rotation?: [number, number, number],
    color = BLACK,
  ) => trim.box({ size, position, rotation, color });

  const { left, right, back, centre } = BUILDING;
  const wallTop = 4.25;
  /** Side roofs slope down towards the back. */
  const eave = (z: number) => wallTop + 0.05 + z * 0.045;

  // --- Central block with the sign -----------------------------------------
  black([centre * 2, 2.7, 0.1], [0, 0.55, -0.06], undefined, "#0d0c0c");
  boards(wood, {
    along: "x", from: -centre, to: centre, bottom: -0.8, top: 1.92,
    plane: 0, facing: 1,
  });
  const signWall = add(
    ribbedPanel(9.7, 2.9, 0.115, 0.088, 0.022, { rib: "#ffffff", gap: "#6e6660" }, false),
    createPaintedWood(),
  );
  signWall.position.set(0, 3.5, 0.42);
  black([9.7, 2.95, 0.5], [0, 3.5, 0.165], undefined, "#1a1614");
  black([9.86, 0.17, 0.62], [0, 1.99, 0.19]);
  black([9.92, 0.24, 0.72], [0, 5.06, 0.2]);

  const sign = createSign(6.95);
  sign.position.set(0.05, 3.2, 0.5);
  building.add(sign);

  // Sides of the central block rise above the wings, with a sloping fascia.
  for (const side of [-1, 1] as const) {
    const x = side * centre;
    boards(wood, {
      along: "z", from: -4.2, to: 0.4, bottom: 1.9,
      top: (z) => 4.96 + (z - 0.4) * 0.17, plane: x, facing: side,
      pitch: 0.15, gap: 0.012, palette: WARM_WOOD,
    });
    black([0.16, 0.2, 4.8], [x + side * 0.04, 4.65, -1.92], [-0.168, 0, 0]);
  }
  metal.box({
    size: [9.7, 0.06, 4.7], position: [0, 4.68, -1.95],
    rotation: [-0.168, 0, 0], color: "#737b86",
  });

  // --- Wings: mint canopies over the two open bays --------------------------
  const wings = [
    {
      side: -1 as const,
      canopy: [-9.7, -centre], corner: [left, -8.8], inner: -8.8,
      post: -7.75, windows: 4,
    },
    {
      side: 1 as const,
      canopy: [centre, 10.2], corner: [8.2, right], inner: 7.65,
      post: 9.3, windows: 5,
    },
  ];
  const mintTint = { rib: MINT, gap: MINT_GAP };

  for (const wing of wings) {
    const { side } = wing;
    const outer = side < 0 ? left : right;

    // Canopy
    const width = wing.canopy[1] - wing.canopy[0];
    const middle = (wing.canopy[0] + wing.canopy[1]) / 2;
    const canopy = add(
      ribbedPanel(width, 1.52, 0.118, 0.078, 0.034, mintTint, true),
      materials.mint,
    );
    canopy.position.set(middle, 3.5, 0.34);
    black([width, 1.55, 0.4], [middle, 3.5, 0.13], undefined, "#121412");
    black([width + 0.06, 0.2, 0.62], [middle, 2.65, 0.12]);
    black([width + 0.08, 0.2, 0.7], [middle, 4.34, 0.12]);

    // Corner: a lower mint band over dark boards, wrapping round the side.
    const cornerWidth = wing.corner[1] - wing.corner[0];
    const cornerMiddle = (wing.corner[0] + wing.corner[1]) / 2;
    const cornerPanel = add(
      ribbedPanel(cornerWidth, 2.05, 0.118, 0.098, 0.02, { rib: MINT, gap: "#5f8a70" }, true),
      materials.mint,
    );
    cornerPanel.position.set(cornerMiddle, 3.22, -0.06);
    black([cornerWidth + 0.08, 0.17, 0.2], [cornerMiddle, 2.12, -0.05]);
    black([cornerWidth + 0.1, 0.2, 0.3], [cornerMiddle, 4.33, -0.06]);
    boards(wood, {
      along: "x", from: wing.corner[0], to: wing.corner[1], bottom: -0.8,
      top: 2.05, plane: -0.1, facing: 1,
    });
    black([cornerWidth, 5, 0.1], [cornerMiddle, 1.7, -0.16], undefined, "#0d0c0c");

    const sidePanel = add(
      ribbedPanel(2.5, 2.05, 0.118, 0.098, 0.02, { rib: MINT, gap: "#5f8a70" }, true),
      materials.mint,
    );
    sidePanel.position.set(outer, 3.22, -1.32);
    sidePanel.rotation.y = (side * Math.PI) / 2;
    black([0.2, 0.17, 2.56], [outer, 2.12, -1.3]);

    // Long side wall with windows over a concrete base.
    black([0.1, 5, -back - 0.3], [outer - side * 0.07, 1.6, back / 2 - 0.15], undefined, "#0d0c0c");
    boards(wood, {
      along: "z", from: -2.55, to: -0.05, bottom: -0.8, top: 2.05,
      plane: outer, facing: side, palette: WARM_WOOD, gap: 0.02,
    });
    boards(wood, {
      along: "z", from: back, to: -2.58, bottom: 0.35, top: eave,
      plane: outer, facing: side, palette: WARM_WOOD, gap: 0.012,
    });
    concrete.box({
      size: [0.12, 1.4, -back - 2.6],
      position: [outer + side * 0.01, -0.33, (back - 2.6) / 2],
      color: "#a59a8c",
    });
    for (let i = 0; i < wing.windows; i++) {
      const z = -4 - i * 2.35;
      const x = outer + side * 0.06;
      black([0.12, 1.36, 0.72], [x, 2.55, z]);
      black([0.13, 1.12, 0.5], [x + side * 0.004, 2.55, z], undefined, "#26313a");
    }
    black(
      [0.22, 0.22, -back + 0.2],
      [outer + side * 0.05, eave(back / 2) + 0.06, back / 2],
      [-0.045, 0, 0],
    );

    // Roof of the wing
    const roofInner = side * centre;
    metal.box({
      size: [Math.abs(outer - roofInner) + 0.2, 0.08, -back],
      position: [(outer + roofInner) / 2, eave(back / 2) + 0.08, back / 2],
      rotation: [-0.045, 0, 0],
      color: "#666d76",
    });

    // Open bay: dark boards on every side.
    const [bayLeft, bayRight] =
      side < 0 ? [wing.inner, -centre] : [centre, wing.inner];
    const shade = ["#1d1815", "#181412", "#221c19"];
    // The right bay leads into the café through a door in this wall.
    const { from, to, height } = INTERIOR.door;
    const lintel = INTERIOR.floor + height;
    const panels =
      side < 0
        ? [[bayLeft, bayRight, -0.8]]
        : [[bayLeft, from, -0.8], [to, bayRight, -0.8], [from, to, lintel]];
    for (const [start, end, bottom] of panels) {
      const outer = 0.2;
      const x0 = start === bayLeft ? start - outer : start;
      const x1 = end === bayRight ? end + outer : end;
      black([x1 - x0, 2.9 - bottom, 0.1], [(x0 + x1) / 2, (2.9 + bottom) / 2, -5.1], undefined, "#080707");
      boards(wood, {
        along: "x", from: start, to: end, bottom, top: 2.7,
        plane: -5, facing: 1, palette: shade, gap: 0.015,
      });
    }
    boards(wood, {
      along: "z", from: -5, to: -0.1, bottom: -0.8, top: 2.7,
      plane: bayLeft, facing: 1, palette: side < 0 ? shade : WARM_WOOD.map(() => "#332a25"), gap: 0.015,
    });
    boards(wood, {
      along: "z", from: -5, to: -0.1, bottom: -0.8, top: 2.7,
      plane: bayRight, facing: -1, palette: shade, gap: 0.015,
    });
    black(
      [bayRight - bayLeft + 0.6, 0.1, 5.2],
      [(bayLeft + bayRight) / 2, 2.72, -2.5],
      undefined,
      "#0c0b0b",
    );
    if (side > 0) {
      // Between the bay and the corner there is a narrow strip of boards.
      boards(wood, {
        along: "x", from: wing.inner, to: wing.corner[0], bottom: -0.8,
        top: 2.65, plane: -0.5, facing: 1,
      });
      black(
        [wing.corner[0] - wing.inner + 0.1, 3.5, 0.1],
        [(wing.inner + wing.corner[0]) / 2, 0.95, -0.56],
        undefined,
        "#0d0c0c",
      );
    }

    // Post that holds the canopy
    wood.box({
      size: [0.24, 3.6, 0.24], position: [wing.post, 0.75, 0.28],
      color: "#5e4e43", uvOffset: uvOffset(),
    });
  }

  // Spotlight under the left canopy
  black([0.14, 0.12, 0.16], [-7.38, 2.44, 0.3], [0.3, 0, 0], "#3b3a38");

  addRelief(mintRelief, PULSE_LEFT, ([x, y]) => new Vector3(-9.7 + x, 3.5 + y, 0.4));
  addRelief(mintRelief, PULSE_RIGHT, ([x, y]) => new Vector3(centre + x, 3.5 + y, 0.4));
  addRelief(mintRelief, GLYPH_RIGHT, ([x, y]) => new Vector3(10.32 + x, 3.55 + y, -0.02));
  addRelief(
    mintRelief,
    [
      [[0.5, 0.1], [1.2, -0.05], [1.5, -0.08], [1.55, 0.2]],
      [[1.5, -0.08], [1.48, -0.4]],
      [[0.5, 0.25], [0.5, -0.05]],
    ],
    ([x, y]) => new Vector3(right + 0.04, 3.4 + y, -x),
  );

  // --- Roofs and walls behind the façade ------------------------------------
  const parapet = createParapetTexture();
  const parapetMaterial = new MeshStandardMaterial({ map: parapet, roughness: 0.95 });
  for (const [x0, x1, height] of [
    [-9.6, -6.1, 1.62],
    [-6.1, -0.8, 2.1],
  ]) {
    const geometry = new PlaneGeometry(x1 - x0, height);
    const uv = geometry.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(
        i,
        (x0 + 9.6 + uv.getX(i) * (x1 - x0)) / 8.8,
        (uv.getY(i) * height) / 2.1,
      );
    }
    const wall = add(geometry, parapetMaterial);
    wall.position.set((x0 + x1) / 2, 4.45 + height / 2, -4.2);
    concrete.box({
      size: [x1 - x0, height, 0.3],
      position: [(x0 + x1) / 2, 4.45 + height / 2, -4.36],
      color: "#cfc3b4",
    });
  }

  // Main corrugated roof, higher at the back.
  const roof = add(
    ribbedPanel(8.4, 5.6, 0.21, 0.09, 0.05, { rib: "#aab6ca", gap: "#76839a" }, true),
    materials.metal,
  );
  roof.rotation.x = -Math.PI / 2 + 0.2;
  roof.position.set(3.1, 6.1, -5.4);
  black([8.5, 0.24, 0.12], [3.1, 5.47, -2.66]);
  black([0.14, 0.24, 5.7], [7.32, 6.02, -5.4], [0.2, 0, 0]);
  boards(wood, {
    along: "x", from: -0.8, to: 7.2, bottom: 4, top: 5.42, plane: -3.2,
    facing: 1, palette: ["#231f1d", "#2b2624"],
  });
  black([8, 1.5, 0.1], [3.2, 4.7, -3.28], undefined, "#0c0b0b");
  boards(wood, {
    along: "z", from: -8, to: -3.2, bottom: 4, top: (z) => 5.4 - (z + 2.8) * 0.2,
    plane: 7.2, facing: 1, palette: WARM_WOOD, gap: 0.012,
  });

  // Grey block wall running to the pillar on the right
  const blocks = add(
    new PlaneGeometry(3.6, 1.7),
    new MeshStandardMaterial({ map: createBlockTexture(), roughness: 0.9 }),
  );
  blocks.position.set(8.9, 5.05, -2.5);
  blocks.rotation.y = -0.3;
  concrete.box({
    size: [0.72, 2, 0.72], position: [10.75, 5.3, -1.95], color: "#cdb39c",
  });
  concrete.box({
    size: [0.4, 1.7, 0.5], position: [10.25, 5.125, -2.15], color: "#a7a19c",
  });

  add(wood.build(), materials.wood);
  add(trim.build(), materials.trim);
  add(mintRelief.build(), materials.mint);
  add(metal.build(), materials.metal);
  add(concrete.build(), materials.concrete);
  return building;
}
