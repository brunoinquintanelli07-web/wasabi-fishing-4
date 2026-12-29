import {
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Path,
  Shape,
} from "three";

const STROKE = 0.2;

/** Letters are one unit tall. Each is a set of overlapping shapes. */
function polygon(...points: [number, number][]): Shape {
  const shape = new Shape();
  points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  shape.closePath();
  return shape;
}

const rect = (x: number, y: number, width: number, height: number) =>
  polygon([x, y], [x + width, y], [x + width, y + height], [x, y + height]);

/** Part of an elliptical ring, in degrees, counter-clockwise. */
function arc(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  from: number,
  to: number,
): Shape {
  const steps = Math.max(8, Math.round(Math.abs(to - from) / 9));
  const at = (i: number, inset: number): [number, number] => {
    const angle = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    return [
      cx + Math.cos(angle) * (rx - inset),
      cy + Math.sin(angle) * (ry - inset),
    ];
  };
  const outer = Array.from({ length: steps + 1 }, (_, i) => at(i, 0));
  const inner = Array.from({ length: steps + 1 }, (_, i) => at(steps - i, STROKE));
  return polygon(...outer, ...inner);
}

function ring(cx: number, cy: number, rx: number, ry: number): Shape {
  const shape = new Shape();
  shape.absellipse(cx, cy, rx, ry, 0, Math.PI * 2, false);
  const hole = new Path();
  hole.absellipse(cx, cy, rx - STROKE, ry - STROKE, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  return shape;
}

const S = STROKE;

const E_ARMS = (w: number) => [
  rect(0, 0, S, 1),
  rect(S, 0, w - S, S),
  rect(S, 0.4, w - S - 0.04, S),
  rect(S, 1 - S, w - S, S),
];

/** Horizontal position and width of each letter, measured on the photo. */
const LETTERS: { x: number; shapes: Shape[] }[] = [
  { x: 0, shapes: [arc(0.5, 0.5, 0.5, 0.51, 48, 312)] }, // C
  {
    x: 0.9,
    shapes: [
      polygon([0, 0], [0.21, 0], [0.49, 1], [0.3, 1]),
      polygon([0.58, 0], [0.79, 0], [0.49, 1], [0.3, 1]),
      rect(0.18, 0.2, 0.44, 0.17),
    ],
  }, // A
  {
    // The photo shows a diagonal cut where the stem meets the top arm.
    x: 1.75,
    shapes: [
      rect(0.02, 1 - S, 0.66, S),
      polygon([0.02, 1 - S], [0.24, 1 - S], [0.42, 0.42], [0.2, 0.52]),
      rect(0.04, 0, S, 0.56),
      rect(0.04, 0.38, 0.54, S - 0.02),
    ],
  }, // F
  {
    x: 2.54,
    shapes: [...E_ARMS(0.65), polygon([0.2, 1.12], [0.5, 1.2], [0.5, 1.36], [0.2, 1.25])],
  }, // É
  { x: 3.97, shapes: [rect(0, 0, S, 1), arc(0.2, 0.5, 0.6, 0.5, -90, 90)] }, // D
  { x: 4.9, shapes: E_ARMS(0.64) }, // E
  { x: 5.68, shapes: [rect(0, 0, S, 1), rect(S, 0, 0.38, S)] }, // L
  {
    // Same diagonal cut as the F.
    x: 7,
    shapes: [
      rect(0.03, 0, S, 0.58),
      polygon([0, 1], [0, 0.88], [0.2, 0.7], [0.03, 0.58], [0.26, 0.58], [0.3, 1]),
      arc(0.2, 0.29, 0.5, 0.29, -90, 90),
      arc(0.2, 0.76, 0.44, 0.24, -90, 90),
    ],
  }, // B
  { x: 7.79, shapes: [ring(0.49, 0.5, 0.49, 0.51)] }, // O
  {
    x: 8.88,
    shapes: [
      arc(0.35, 0.735, 0.31, 0.275, 25, 270),
      arc(0.35, 0.27, 0.34, 0.28, -155, 90),
    ],
  }, // S
  {
    x: 9.68,
    shapes: [
      ring(0.49, 0.5, 0.49, 0.51),
      polygon([0.5, 0.3], [0.65, 0.4], [0.95, 0.02], [0.78, -0.06]),
    ],
  }, // Q
  {
    x: 10.75,
    shapes: [
      rect(0, 0.36, S, 0.64),
      rect(0.56, 0.36, S, 0.64),
      arc(0.38, 0.38, 0.38, 0.39, 180, 360),
    ],
  }, // U
  { x: 11.61, shapes: E_ARMS(0.66) }, // E
];

const TOTAL_WIDTH = 12.27;

/** Raised red letters, centred on the origin and facing +z. */
export function createSign(width: number): Group {
  const scale = width / TOTAL_WIDTH;
  const materials = [
    new MeshStandardMaterial({
      color: "#cf1f2c",
      roughness: 0.38,
      emissive: "#5a0a10",
      emissiveIntensity: 0.35,
    }),
    new MeshStandardMaterial({ color: "#5b1a1c", roughness: 0.6 }),
  ];
  const sign = new Group();
  for (const letter of LETTERS) {
    const geometry = new ExtrudeGeometry(letter.shapes, {
      depth: 0.17,
      bevelEnabled: true,
      bevelSize: 0.012,
      bevelThickness: 0.02,
      bevelSegments: 1,
      curveSegments: 20,
    });
    const mesh = new Mesh(geometry, materials);
    mesh.position.x = letter.x - TOTAL_WIDTH / 2;
    mesh.castShadow = true;
    sign.add(mesh);
  }
  sign.scale.setScalar(scale);
  return sign;
}
