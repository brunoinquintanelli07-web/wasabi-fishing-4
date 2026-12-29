import {
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Vector3,
} from "three";
import { skinLimbs, type Limb } from "@/components/three/implicit";
import { fbm, noise, smoothstep } from "@/components/three/noise";

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Point around the grip, whose axis is y. 0° is the palm side, -90° is below. */
function around(degrees: number, radius: number, y: number) {
  const angle = (degrees * Math.PI) / 180;
  return v(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
}

const WRIST = v(0.056, -0.088, -0.006);
const ELBOW = v(0.15, -0.36, -0.13);

/** Right hand closed around a grip at the origin, up to the forearm. */
function handLimbs(): Limb[] {
  const limbs: Limb[] = [];
  const chain = (points: Vector3[], radii: number[]) => {
    for (let i = 1; i < points.length; i++) {
      limbs.push({
        from: points[i - 1], to: points[i],
        startRadius: radii[i - 1], endRadius: radii[i],
      });
    }
  };
  // Index, middle, ring and little finger.
  [
    { y: 0.034, size: 0.97, open: 14 },
    { y: 0.0125, size: 1.04, open: 5 },
    { y: -0.009, size: 1, open: 0 },
    { y: -0.029, size: 0.84, open: -2 },
  ].forEach(({ y, size, open }) => {
    const knuckle = around(24, 0.041 * size, y - 0.004);
    chain(
      [
        knuckle,
        around(-42, 0.041 * size, y),
        around(-112 + open, 0.032 * size, y + 0.001),
        around(-176 + open, 0.0275, y + 0.002),
      ],
      [0.0112, 0.0098, 0.0088, 0.0076].map((radius) => radius * size),
    );
    chain([WRIST, knuckle], [0.0185, 0.0125 * size]);
  });
  // Thumb along the top of the grip, and the muscle at its base.
  chain(
    [v(0.045, -0.066, 0.012), v(0.021, -0.03, 0.031), v(0.0, 0.004, 0.0295), v(-0.0135, 0.031, 0.0225)],
    [0.0165, 0.0145, 0.0108, 0.0088],
  );
  chain([v(0.045, -0.06, 0.006), v(0.028, -0.008, 0.018)], [0.017, 0.011]);
  chain([WRIST, WRIST.clone().lerp(ELBOW, 0.45)], [0.0235, 0.031]);
  return limbs;
}

const SKIN = new Color("#ab7656");
const FLUSH = new Color("#a05a43");
const PALE = new Color("#c3946f");

function skinColor(point: Vector3, normal: Vector3) {
  const blotch = fbm(point.x * 90 + 7, point.y * 90 + point.z * 60, 3);
  const color = SKIN.clone().lerp(PALE, blotch * 0.5);
  // Redder on knuckles and fingertips.
  const radius = Math.hypot(point.x, point.z);
  const knuckles = smoothstep(0.044, 0.052, radius) * smoothstep(-0.05, -0.03, point.y);
  const tips = smoothstep(-0.01, -0.03, point.x);
  color.lerp(FLUSH, Math.min(0.55, knuckles * 0.5 + tips * 0.35));
  // Creases gather a little shade.
  return color.multiplyScalar(0.86 + 0.14 * smoothstep(-1, 0.3, normal.z));
}

/** Jacket sleeve with folds, over the forearm. */
function createSleeve(): BufferGeometry {
  const direction = ELBOW.clone().sub(WRIST).normalize();
  const start = WRIST.clone().addScaledVector(direction, 0.02);
  const curve = new CatmullRomCurve3([
    start,
    start.clone().addScaledVector(direction, 0.17).add(v(0.004, 0, -0.006)),
    start.clone().addScaledVector(direction, 0.4).add(v(0.02, -0.03, -0.03)),
    start.clone().addScaledVector(direction, 0.72).add(v(0.05, -0.1, -0.1)),
  ]);
  const rings = 90;
  const sides = 40;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const cloth = new Color("#3d4a37");
  const cuff = new Color("#26302a");
  const tint = new Color();
  const reference = v(0.2, 0.1, 1).normalize();
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const centre = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const across = reference.clone().cross(tangent).normalize();
    const over = tangent.clone().cross(across);
    const isCuff = t < 0.075;
    for (let s = 0; s <= sides; s++) {
      const turn = s / sides;
      const angle = turn * Math.PI * 2;
      const folds =
        (noise(turn * 5, t * 24 + turn * 3, 5, 256) - 0.5) * 0.011 +
        (noise(turn * 3 + 9, t * 9, 3, 256) - 0.5) * 0.014;
      const rib = Math.sin(angle * 20) * 0.0011;
      // The first ring closes towards the wrist, so the sleeve looks thick.
      const radius =
        i === 0 ? 0.027
        : isCuff ? 0.0385 + rib
        : 0.044 + t * 0.03 + folds * smoothstep(0.07, 0.2, t);
      const point = centre
        .clone()
        .addScaledVector(across, Math.cos(angle) * radius)
        .addScaledVector(over, Math.sin(angle) * radius);
      positions.push(point.x, point.y, point.z);
      const weave = 0.86 + noise(turn * 160, t * 260) * 0.24 + folds * 14;
      tint.copy(isCuff ? cuff : cloth).multiplyScalar(isCuff ? 0.9 + rib * 160 : weave);
      colors.push(tint.r, tint.g, tint.b);
      if (i < rings && s < sides) {
        const a = i * (sides + 1) + s;
        const b = a + sides + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Mirrors a geometry across x, for the other arm. */
function mirror(source: BufferGeometry): BufferGeometry {
  const geometry = source.clone();
  for (const name of ["position", "normal"]) {
    const attribute = geometry.getAttribute(name);
    for (let i = 0; i < attribute.count; i++) attribute.setX(i, -attribute.getX(i));
  }
  const index = geometry.getIndex()!;
  for (let i = 0; i < index.count; i += 3) {
    const b = index.getX(i + 1);
    index.setX(i + 1, index.getX(i + 2));
    index.setX(i + 2, b);
  }
  return geometry;
}

/** Both arms. Each one closes its hand around its own origin, along y. */
export function createArms(): { right: Group; left: Group } {
  const skin = new MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.66,
    sheen: 0.35,
    sheenRoughness: 0.5,
    sheenColor: new Color("#ff9c78"),
  });
  const cloth = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const hand = skinLimbs(handLimbs(), { cell: 0.0024, blend: 0.0085, color: skinColor });
  const sleeve = createSleeve();

  const right = new Group();
  right.add(new Mesh(hand, skin), new Mesh(sleeve, cloth));
  const left = new Group();
  left.add(new Mesh(mirror(hand), skin), new Mesh(mirror(sleeve), cloth));
  return { right, left };
}
