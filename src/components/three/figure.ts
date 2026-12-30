import {
  Bone,
  BufferGeometry,
  Color,
  Euler,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  Uint16BufferAttribute,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GeometryBatch } from "./GeometryBatch";
import { skinLimbs, type Limb } from "./implicit";
import { smoothstep } from "./noise";

type Side = "Left" | "Right";
export type Joint =
  | "pelvis" | "waist" | "chest" | "head"
  | `${"arm" | "forearm" | "thigh" | "calf" | "foot"}${Side}`;

export interface Look {
  skin: string;
  hair: string;
  hairstyle: "long" | "bob" | "ponytail" | "short" | "waves";
  /** Lighter colour towards the ends of the hair. */
  tips?: string;
  /** Painted lips. */
  lips?: string;
  /** Shows the teeth. */
  smiles?: boolean;
  top: string;
  /** Sleeves to the wrist, pushed up the forearm or to the elbow. */
  sleeves: "long" | "pushed" | "short";
  /** How much the top stands out from the body, in metres: a hoodie, not a shirt. */
  loose?: number;
  bottom: string;
  shoes: string;
  /** Colour of an apron over the clothes. */
  apron?: string;
  hat?: string;
  beard?: boolean;
  build: "woman" | "man";
  /** How round: 0 is the usual body, 1 is very plump. */
  plump?: number;
}

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const THIGH = 0.415;
const CALF = 0.41;
const ANKLE = 0.085;

const JOINTS: Record<Joint, { at: Vector3; parent: Joint | null }> = {
  pelvis: { at: v(0, 0.91, 0), parent: null },
  waist: { at: v(0, 1.03, 0), parent: "pelvis" },
  chest: { at: v(0, 1.2, 0), parent: "waist" },
  head: { at: v(0, 1.46, -0.005), parent: "chest" },
  armLeft: { at: v(0.155, 1.385, 0), parent: "chest" },
  armRight: { at: v(-0.155, 1.385, 0), parent: "chest" },
  forearmLeft: { at: v(0.215, 1.12, 0), parent: "armLeft" },
  forearmRight: { at: v(-0.215, 1.12, 0), parent: "armRight" },
  thighLeft: { at: v(0.088, ANKLE + THIGH + CALF, 0), parent: "pelvis" },
  thighRight: { at: v(-0.088, ANKLE + THIGH + CALF, 0), parent: "pelvis" },
  calfLeft: { at: v(0.088, ANKLE + CALF, 0), parent: "thighLeft" },
  calfRight: { at: v(-0.088, ANKLE + CALF, 0), parent: "thighRight" },
  footLeft: { at: v(0.088, ANKLE, 0), parent: "calfLeft" },
  footRight: { at: v(-0.088, ANKLE, 0), parent: "calfRight" },
};
const NAMES = Object.keys(JOINTS) as Joint[];

type BodyLimb = Limb & { joint: Joint };

/** The torso from the hips to the shoulders: height, half width and depth. */
const TORSO: Record<Look["build"], [number, number, number][]> = {
  woman: [
    [0.9, 0.07, 0.106], [0.96, 0.068, 0.103], [1.03, 0.05, 0.092], [1.1, 0.04, 0.086],
    [1.18, 0.05, 0.09], [1.26, 0.066, 0.093], [1.32, 0.088, 0.08], [1.385, 0.112, 0.054],
  ],
  man: [
    [0.9, 0.066, 0.108], [0.96, 0.066, 0.108], [1.03, 0.064, 0.108], [1.1, 0.068, 0.108],
    [1.18, 0.082, 0.111], [1.26, 0.098, 0.112], [1.32, 0.116, 0.094], [1.385, 0.134, 0.066],
  ],
};
const TORSO_STEP = 0.03;

function bodyLimbs(build: Look["build"], plump: number): BodyLimb[] {
  const man = build === "man";
  const limb = (joint: Joint, from: Vector3, to: Vector3, startRadius: number, endRadius: number) =>
    ({ joint, from, to, startRadius, endRadius });
  const torso: BodyLimb[] = [];
  const profile = TORSO[build];
  for (let i = 1; i < profile.length; i++) {
    const [low, high] = [profile[i - 1], profile[i]];
    const steps = Math.round((high[0] - low[0]) / TORSO_STEP);
    for (let k = i === 1 ? 0 : 1; k <= steps; k++) {
      const [y, width, depth] = low.map((from, axis) => from + ((high[axis] - from) * k) / steps);
      const joint = y < 0.99 ? "pelvis" : y < 1.14 ? "waist" : "chest";
      // Roundest at the belly and the hips, less towards the shoulders.
      const round = plump * (0.09 - 0.062 * smoothstep(1.05, 1.38, y));
      const forward = -0.008 + round * 0.35;
      torso.push(limb(joint, v(-width - round * 0.7, y, forward), v(width + round * 0.7, y, forward), depth + round, depth + round));
    }
  }
  const limbs: BodyLimb[] = [
    ...torso,
    limb("head", v(0, 1.42, -0.012), v(0, 1.52, 0), (man ? 0.056 : 0.044) * (1 + plump * 0.25), (man ? 0.053 : 0.042) * (1 + plump * 0.2)),
    // Skull, jaw and nose
    limb("head", v(0, 1.618, -0.022), v(0, 1.625, 0.004), 0.089, 0.084),
    limb("head", v(0, 1.56, 0.022), v(0, 1.535, 0.042), 0.058, man ? 0.036 : 0.029),
    limb("head", v(0, 1.602, 0.082), v(0, 1.579, man ? 0.097 : 0.092), 0.006, man ? 0.0115 : 0.0085),
  ];
  if (!man) {
    const [apart, out, size] = [0.05 + plump * 0.02, plump * 0.065, plump * 0.02];
    for (const x of [-apart, apart]) limbs.push(limb("chest", v(x, 1.262 - plump * 0.015, 0.03 + out), v(x, 1.258 - plump * 0.015, 0.04 + out), 0.058 + size, 0.056 + size));
  }
  if (plump) {
    // A round face, with full cheeks and a soft chin.
    for (const x of [-0.047, 0.047]) limbs.push(limb("head", v(x, 1.572, 0.02), v(x * 0.9, 1.556, 0.032), 0.043 * plump, 0.038 * plump));
    limbs.push(limb("head", v(-0.022, 1.524, 0.022), v(0.022, 1.524, 0.022), 0.04 * plump, 0.04 * plump));
  }
  for (const [side, s] of [["Left", 1], ["Right", -1]] as const) {
    const thick = (man ? 1.22 : 1) * (1 + plump * 0.45);
    const at = (joint: "arm" | "forearm" | "thigh" | "calf" | "foot") => JOINTS[`${joint}${side}`].at;
    const wrist = v(s * 0.262, 0.885, 0.012);
    limbs.push(
      limb(`arm${side}`, at("arm"), at("forearm"), 0.043 * thick, 0.033 * thick),
      limb(`forearm${side}`, at("forearm"), wrist, 0.034 * thick, 0.022 * thick),
      limb(`forearm${side}`, wrist, v(s * 0.274, 0.815, 0.02), 0.024 * thick, 0.026 * thick),
      limb(`forearm${side}`, v(s * 0.274, 0.815, 0.02), v(s * 0.274, 0.75, 0.034), 0.022 * thick, 0.012 * thick),
      limb(`forearm${side}`, v(s * 0.262, 0.85, 0.03), v(s * 0.252, 0.8, 0.052), 0.012 * thick, 0.009 * thick),
    );
    // Heavier legs stand further apart, so that they do not melt together.
    const x = s * (0.088 + plump * 0.035);
    const wide = (radius: number, more: number) => radius * (1 + plump * more);
    const knee = v(x, ANKLE + CALF, 0);
    limbs.push(
      limb(`thigh${side}`, v(x * 0.92, at("thigh").y - 0.03, 0), knee, wide(0.086, 0.5), wide(0.054, 0.85)),
      limb(`calf${side}`, knee, v(x, 0.33, -0.012), wide(0.053, 0.85), wide(0.054, 0.75)),
      limb(`calf${side}`, v(x, 0.33, -0.012), v(x, ANKLE + 0.02, 0), wide(0.053, 0.7), wide(0.036, 0.9)),
      limb(`foot${side}`, v(x, 0.05, -0.025), v(x + s * 0.008, 0.036, 0.125), wide(0.042, 0.35), wide(0.033, 0.4)),
    );
    // Full hips, behind.
    if (plump) limbs.push(limb("pelvis", v(s * 0.075, 0.9, -0.07), v(s * 0.06, 0.95, -0.075), 0.11 * plump, 0.095 * plump));
  }
  return limbs;
}

function segmentDistance(point: Vector3, { from, to, startRadius, endRadius }: Limb) {
  const [ax, ay, az] = [to.x - from.x, to.y - from.y, to.z - from.z];
  const [px, py, pz] = [point.x - from.x, point.y - from.y, point.z - from.z];
  const along = (px * ax + py * ay + pz * az) / (ax * ax + ay * ay + az * az);
  const t = Math.min(1, Math.max(0, along));
  const distance = Math.hypot(px - ax * t, py - ay * t, pz - az * t);
  return Math.max(0.002, distance - startRadius - (endRadius - startRadius) * t);
}

/** Binds every vertex to the two nearest joints. */
function addWeights(geometry: BufferGeometry, limbs: BodyLimb[]) {
  const position = geometry.getAttribute("position");
  const joints: number[] = [];
  const weights: number[] = [];
  const owners = limbs.map(({ joint }) => NAMES.indexOf(joint));
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    const nearest = new Map<number, number>();
    limbs.forEach((limb, k) => {
      const distance = segmentDistance(point, limb);
      if (distance < (nearest.get(owners[k]) ?? Infinity)) nearest.set(owners[k], distance);
    });
    const best = [...nearest].sort((a, b) => a[1] - b[1]).slice(0, 2);
    const shares = best.map(([, distance]) => 1 / (distance + 0.006) ** 2);
    const total = shares[0] + shares[1];
    joints.push(best[0][0], best[1][0], 0, 0);
    weights.push(shares[0] / total, shares[1] / total, 0, 0);
  }
  geometry.setAttribute("skinIndex", new Uint16BufferAttribute(joints, 4));
  geometry.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
}

const bodies = new Map<string, BufferGeometry>();

function skinBody(limbs: BodyLimb[]) {
  const white = new Color();
  const skin = skinLimbs(limbs, { cell: 0.0135, blend: 0.028, color: () => white });
  addWeights(skin, limbs);
  return skin;
}

/**
 * People of the same build share a body: only their clothes and colours change.
 * Arms and trunk are one skin, unless the top is loose: its cloth would stretch
 * between both like a cape, so there the arms are a skin of their own.
 */
function createBody(build: Look["build"], isLoose: boolean, plump = 0) {
  const key = `${build} ${isLoose} ${plump}`;
  let body = bodies.get(key);
  if (!body) {
    const limbs = bodyLimbs(build, plump);
    if (!isLoose) body = skinBody(limbs);
    else {
      const isArm = ({ joint }: BodyLimb) => joint.startsWith("arm") || joint.startsWith("forearm");
      const parts = [limbs.filter((limb) => !isArm(limb)), limbs.filter(isArm)].map((part, arm) => {
        const skin = skinBody(part);
        const count = skin.getAttribute("position").count;
        skin.setAttribute("arm", new Float32BufferAttribute(new Float32Array(count).fill(arm), 1));
        return skin;
      });
      body = mergeGeometries(parts);
    }
    bodies.set(key, body);
  }
  return body;
}

const HEM = { long: 0.905, pushed: 1.035, short: 1.225 };
/** How much a garment stands out from the body. */
const THICKNESS = 0.007;

/**
 * Dresses a body. Each vertex keeps how deep it is inside every garment, and the
 * shader cuts them where that is zero: hems are sharp whatever the size of the
 * triangles.
 */
function addClothes(geometry: BufferGeometry, look: Look) {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  // Only bodies with separate arms know which vertex is which.
  const arms = geometry.getAttribute("arm");
  const clothes = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [Math.abs(position.getX(i)), position.getY(i), position.getZ(i)];
    // Below the elbows the arms hang far from the body: the sides of the hips are not arm.
    const isArm = arms
      ? arms.getX(i) === 1
      : x > 0.125 + (1.4 - y) * 0.13 && (y >= 1.04 || x > 0.188) && y > 0.7 && y < 1.44;
    // A loose top, such as a hoodie, also covers the slope of the shoulders.
    // Round shoulders rise higher, and the shirt with them.
    const collar = 1.425 + (look.loose ?? 0) * 3 * smoothstep(0.03, 0.08, x) + (look.plump ?? 0) * 0.048;
    const dip = look.build === "woman" && !look.plump ? 0.75 : 0.3;
    const neckline = collar - Math.max(0, z) * dip - Math.max(0, 0.08 - x) * 0.25;
    const trousers = isArm ? -1 : 1 - y;
    const top = isArm ? y - HEM[look.sleeves] : Math.min(y - 0.945, neckline - y);
    const width = 0.1 + 0.085 * smoothstep(1.16, 1.02, y);
    const apron = look.apron && !isArm ? Math.min(z - 0.01, y - 0.5, 1.33 - y, width - x) : -1;
    const shoes = 0.075 + 0.045 * smoothstep(0, 0.05, z) - y;
    clothes.set([trousers, top, apron, shoes], i * 4);
    const cover = smoothstep(-0.004, 0.012, Math.max(trousers, top)) + smoothstep(-0.004, 0.012, apron) * 0.8;
    const out = THICKNESS * cover + (look.loose ?? 0) * smoothstep(-0.004, 0.02, top);
    position.setXYZ(
      i,
      position.getX(i) + normal.getX(i) * out,
      y + normal.getY(i) * out,
      z + normal.getZ(i) * out,
    );
  }
  geometry.setAttribute("clothes", new Float32BufferAttribute(clothes, 4));
}

/** The material of a body, with the colours of its clothes. */
function createClothMaterial(base: MeshStandardMaterial, look: Look) {
  const material = base.clone();
  const garments = [look.bottom, look.top, look.apron ?? look.top, look.shoes].map((it) => new Color(it));
  material.onBeforeCompile = (shader, renderer) => {
    base.onBeforeCompile(shader, renderer);
    shader.uniforms.garments = { value: garments };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 clothes;\nvarying vec4 vClothes;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvClothes = clothes;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 garments[4];\nvarying vec4 vClothes;")
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        vec4 hem = fwidth(vClothes) * 0.75 + 0.0003;
        vec4 worn = smoothstep(-hem, hem, vClothes);
        // A darker line where each garment ends
        vec4 seam = 1.0 - 0.35 * smoothstep(0.012, 0.004, vClothes) * worn;
        for (int i = 0; i < 4; i++) diffuseColor.rgb = mix(diffuseColor.rgb, garments[i] * seam[i], worn[i]);`,
      );
  };
  material.customProgramCacheKey = () => `clothes ${base.customProgramCacheKey()}`;
  return material;
}

function createHair(look: Look): BufferGeometry {
  const hair = new Color(look.hair);
  const strand = (from: Vector3, to: Vector3, startRadius: number, endRadius: number): Limb =>
    ({ from, to, startRadius, endRadius });
  const limbs: Limb[] = [strand(v(0, 1.645, -0.045), v(0, 1.66, -0.012), 0.092, 0.085)];
  /** A lock that follows a line of points, thinner at its end. */
  const lock = (points: [number, number, number][], start: number, end: number) => {
    for (let i = 1; i < points.length; i++) {
      const radius = (k: number) => start + ((end - start) * k) / (points.length - 1);
      limbs.push(strand(v(...points[i - 1]), v(...points[i]), radius(i - 1), radius(i)));
    }
  };
  if (look.hairstyle === "waves") {
    // A parted fringe that reaches the brows
    for (const x of [-0.062, -0.045, -0.027, -0.011, 0.012, 0.028, 0.046, 0.063]) {
      lock([[x * 0.35, 1.714, 0.026], [x * 0.85, 1.684, 0.074], [x * 1.18, 1.646, 0.082]], 0.021, 0.008);
    }
    for (const s of [-1, 1]) {
      // Over the shoulders and down the front
      lock([[s * 0.045, 1.705, 0.02], [s * 0.092, 1.635, 0.028], [s * 0.102, 1.54, 0.012], [s * 0.09, 1.47, 0.055], [s * 0.128, 1.42, 0.1], [s * 0.108, 1.34, 0.165], [s * 0.122, 1.27, 0.195]], 0.044, 0.02);
      lock([[s * 0.075, 1.65, 0.0], [s * 0.118, 1.57, 0.0], [s * 0.098, 1.5, 0.04], [s * 0.142, 1.43, 0.065], [s * 0.128, 1.35, 0.135], [s * 0.15, 1.29, 0.16]], 0.036, 0.014);
      lock([[s * 0.08, 1.6, -0.03], [s * 0.115, 1.5, -0.045], [s * 0.1, 1.42, -0.05], [s * 0.145, 1.33, -0.02]], 0.035, 0.014);
    }
    // And all down the back
    for (const x of [-0.078, -0.027, 0.027, 0.078]) {
      lock([[x, 1.63, -0.065], [x * 1.25 + 0.016, 1.52, -0.09], [x * 1.15 - 0.014, 1.42, -0.105], [x * 1.45 + 0.014, 1.32, -0.14], [x * 1.35, 1.2, -0.15]], 0.045, 0.022);
    }
  } else if (look.hairstyle !== "short") {
    for (const s of [-1, 1]) limbs.push(strand(v(s * 0.03, 1.7, 0.03), v(s * 0.084, 1.61, 0.02), 0.03, 0.02));
  }
  if (look.hairstyle === "long") {
    for (const [x, end] of [[-0.075, 1.24], [-0.03, 1.2], [0.03, 1.2], [0.075, 1.24]]) {
      limbs.push(strand(v(x, 1.62, -0.055), v(x * 1.15, end + 0.18, -0.075), 0.045, 0.042));
      limbs.push(strand(v(x * 1.15, end + 0.18, -0.075), v(x * 1.25, end, -0.09), 0.042, 0.036));
    }
  } else if (look.hairstyle === "bob") {
    for (const x of [-0.085, -0.04, 0.04, 0.085]) {
      limbs.push(strand(v(x, 1.62, x * x > 0.005 ? -0.015 : -0.06), v(x * 1.08, 1.49, x * x > 0.005 ? -0.005 : -0.06), 0.034, 0.028));
    }
  } else if (look.hairstyle === "ponytail") {
    limbs.push(strand(v(0, 1.69, -0.1), v(0, 1.67, -0.155), 0.028, 0.034));
    limbs.push(strand(v(0, 1.67, -0.155), v(0, 1.42, -0.16), 0.036, 0.012));
  }
  const tips = new Color(look.tips ?? look.hair);
  return skinLimbs(limbs, {
    cell: 0.011,
    blend: look.hairstyle === "waves" ? 0.024 : 0.022,
    color: (point, normal) => {
      const shine = 0.78 + 0.3 * Math.abs(Math.sin(point.x * 130 + point.y * 9)) + normal.y * 0.12;
      return hair.clone().lerp(tips, smoothstep(1.6, 1.3, point.y)).multiplyScalar(shine);
    },
  });
}

function createFace(look: Look): BufferGeometry {
  const face = new GeometryBatch();
  const brow = new Color(look.hair).multiplyScalar(0.7);
  for (const s of [-1, 1]) {
    const x = s * 0.031;
    face.add(new SphereGeometry(0.0125, 14, 10), { position: [x, 1.613, 0.073], scale: [1.25, 0.86, 0.6], color: "#f4f1ea" });
    face.add(new SphereGeometry(0.0074, 12, 8), { position: [x, 1.613, 0.0796], scale: [1, 1.1, 0.4], color: "#33241a" });
    face.tube([v(x - s * 0.015, 1.632, 0.082), v(x, 1.6385, 0.081), v(x + s * 0.018, 1.635, 0.072)], 0.0026, 0.0016, 5, brow);
    // Upper lashes
    face.tube([v(x - s * 0.014, 1.617, 0.08), v(x, 1.6225, 0.0825), v(x + s * 0.016, 1.616, 0.074)], 0.0019, 0.0016, 5, "#1b1310");
  }
  // Lips, with the corners a little up
  const lips = new Color(look.skin).lerp(new Color("#a02c35"), look.build === "woman" ? 0.65 : 0.25);
  if (look.lips) lips.set(look.lips);
  // A wide smile parts them to show the teeth.
  const open = look.smiles ? 0.0032 : 0;
  const out = look.plump ? 0.004 : 0;
  for (const [y, radius] of [[1.5555 + open, 0.0032], [1.5505 - open, 0.0038]]) {
    face.tube([-0.023, -0.012, 0, 0.012, 0.023].map((x) => v(x, y + x * x * (look.smiles ? 16 : 9), 0.0785 + out - x * x * 22)), radius, radius, 6, lips);
  }
  if (look.smiles) face.tube([-0.017, -0.009, 0, 0.009, 0.017].map((x) => v(x, 1.553 + x * x * 16, 0.0772 + out - x * x * 22)), 0.0036, 0.0036, 6, "#f6f1e8");
  if (look.hat) {
    face.add(
      new LatheGeometry([[0.108, -0.004], [0.115, 0], [0.112, 0.035], [0.097, 0.07], [0.06, 0.095], [0, 0.102]].map(([x, y]) => new Vector2(x, y)), 28),
      { position: [0, 1.662, -0.03], color: look.hat },
    );
    face.add(new SphereGeometry(0.085, 20, 10), { position: [0, 1.664, 0.08], scale: [1, 0.07, 0.85], color: look.hat });
  }
  return face.build();
}

function createBeard(look: Look): BufferGeometry {
  const hair = new Color(look.hair);
  return skinLimbs(
    [
      { from: v(-0.062, 1.575, 0.02), to: v(-0.02, 1.522, 0.058), startRadius: 0.016, endRadius: 0.026 },
      { from: v(0.062, 1.575, 0.02), to: v(0.02, 1.522, 0.058), startRadius: 0.016, endRadius: 0.026 },
      { from: v(-0.02, 1.522, 0.058), to: v(0.02, 1.522, 0.058), startRadius: 0.027, endRadius: 0.027 },
      { from: v(-0.028, 1.562, 0.072), to: v(0.028, 1.562, 0.072), startRadius: 0.0075, endRadius: 0.0075 },
    ],
    { cell: 0.007, blend: 0.012, color: () => hair },
  );
}

const DOWN = v(0, -1, 0);

/** How every joint is turned and where the hips are, to move from one pose to another. */
export interface Pose {
  turns: Quaternion[];
  hips: Vector3;
}

/** A person with joints. Its origin is on the floor and it looks towards +z. */
export class Figure {
  readonly root = new Group();
  /** The skin of the body at rest, to fit things onto it. */
  readonly body: BufferGeometry;
  private readonly bones = {} as Record<Joint, Bone>;
  private readonly turn = new Quaternion();
  private readonly helper = new Vector3();

  constructor(look: Look, material: MeshStandardMaterial) {
    // A round body would melt into its arms, as a loose top would.
    const body = createBody(look.build, Boolean(look.loose) || Boolean(look.plump), look.plump).clone();
    const skin = new Color(look.skin);
    const colors = body.getAttribute("color");
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, skin.r, skin.g, skin.b);
    addClothes(body, look);
    for (const name of NAMES) {
      const { at, parent } = JOINTS[name];
      const bone = new Bone();
      bone.position.copy(at);
      if (parent) {
        bone.position.sub(JOINTS[parent].at);
        this.bones[parent].add(bone);
      }
      this.bones[name] = bone;
    }
    const inverses = NAMES.map((name) => {
      const { x, y, z } = JOINTS[name].at;
      return new Matrix4().makeTranslation(-x, -y, -z);
    });
    this.body = body;
    const mesh = new SkinnedMesh(body, createClothMaterial(material, look));
    mesh.add(this.bones.pelvis);
    mesh.bind(new Skeleton(NAMES.map((name) => this.bones[name]), inverses), new Matrix4());
    mesh.frustumCulled = false;
    this.root.add(mesh);

    const head = [createHair(look), createFace(look)];
    if (look.beard) head.push(createBeard(look));
    for (const geometry of head) {
      const { x, y, z } = JOINTS.head.at;
      this.bones.head.add(new Mesh(geometry.translate(-x, -y, -z), material));
    }
    if (look.build === "man") this.root.scale.setScalar(1.06);
  }

  /** Where the head is in the world, for what floats over it. */
  headPosition(target: Vector3) {
    return this.bones.head.getWorldPosition(target);
  }

  /** Radians: forward, turn and lean. */
  bend(joint: Joint, x: number, y: number, z: number) {
    this.bones[joint].rotation.set(x, y, z);
  }

  /** Puts the hips at a height over the floor, tipped forward: to crouch. */
  crouch(height: number, back: number, pitch: number) {
    this.bones.pelvis.position.set(0, height, back);
    this.bones.pelvis.rotation.set(pitch, 0, 0);
  }

  /** Points an arm in a direction of the figure, however the body is bent. */
  point(side: Side, direction: Vector3, elbow: number) {
    const s = side === "Left" ? 1 : -1;
    const { pelvis, waist, chest } = this.bones;
    const torso = this.turn.copy(pelvis.quaternion).multiply(waist.quaternion).multiply(chest.quaternion).invert();
    this.bones[`arm${side}`].quaternion
      .setFromUnitVectors(this.rest.set(s * 0.22, -0.975, 0).normalize(), this.helper.copy(direction).normalize())
      .premultiply(torso);
    this.bones[`forearm${side}`].rotation.set(-elbow, 0, 0);
  }

  /** Hangs something from a joint. It is given where it goes on a figure at rest. */
  attach(joint: Joint, mesh: Mesh) {
    const { x, y, z } = JOINTS[joint].at;
    mesh.position.x -= x;
    mesh.position.y -= y;
    mesh.position.z -= z;
    this.bones[joint].add(mesh);
  }

  snapshot(): Pose {
    return {
      turns: NAMES.map((name) => this.bones[name].quaternion.clone()),
      hips: this.bones.pelvis.position.clone(),
    };
  }

  /** Mixes a pose taken before with the current one: 0 is the old one. */
  blend({ turns, hips }: Pose, share: number) {
    NAMES.forEach((name, i) => {
      const { quaternion } = this.bones[name];
      this.turn.copy(quaternion);
      quaternion.copy(turns[i]).slerp(this.turn, share);
    });
    this.bones.pelvis.position.lerpVectors(hips, this.helper.copy(this.bones.pelvis.position), share);
  }

  /** Raises an arm: 0 hangs, 1 is horizontal, 2 points up. */
  arm(side: Side, raise: number, forward: number, elbow: number, twist = 0) {
    const s = side === "Left" ? 1 : -1;
    const direction = this.helper
      .set(s * Math.sin(raise * 1.57) * (1 - forward), -Math.cos(raise * 1.57), Math.sin(raise * 1.57) * forward + 0.02)
      .normalize();
    this.bones[`arm${side}`].quaternion.setFromUnitVectors(
      this.rest.set(s * 0.22, -0.975, 0).normalize(), direction,
    );
    // The elbow folds the forearm up and inwards.
    this.bones[`forearm${side}`].quaternion.setFromEuler(this.angles.set(-elbow, twist * s, elbow * 0.35 * s));
  }
  private readonly rest = new Vector3();
  private readonly angles = new Euler();

  /** Moves the hips and keeps each foot where it is told, bending the knees. */
  stand(hips: { x: number; y: number; z: number; turn?: number }, feet: Record<Side, { x: number; y: number; z: number }>) {
    const { pelvis } = this.bones;
    pelvis.position.set(hips.x, JOINTS.pelvis.at.y + hips.y, hips.z);
    pelvis.rotation.set(0, hips.turn ?? 0, 0);
    for (const side of ["Left", "Right"] as const) {
      const thigh = this.bones[`thigh${side}`];
      const to = this.helper.set(feet[side].x, feet[side].y + ANKLE, feet[side].z);
      to.sub(pelvis.position).applyAxisAngle(UP, -pelvis.rotation.y).sub(thigh.position);
      const length = Math.min(THIGH + CALF - 0.004, to.length());
      const bend = Math.acos((THIGH ** 2 + length ** 2 - CALF ** 2) / (2 * THIGH * length));
      const knee = Math.PI - Math.acos((THIGH ** 2 + CALF ** 2 - length ** 2) / (2 * THIGH * CALF));
      thigh.quaternion.setFromUnitVectors(DOWN, to.normalize());
      thigh.quaternion.multiply(this.turn.setFromAxisAngle(RIGHT, -bend));
      this.bones[`calf${side}`].rotation.x = knee;
      // Keeps the sole flat.
      this.bones[`foot${side}`].quaternion.copy(thigh.quaternion)
        .multiply(this.turn.setFromAxisAngle(RIGHT, knee)).invert();
    }
  }
}

const UP = v(0, 1, 0);
const RIGHT = v(1, 0, 0);

/** Quiet movement of someone who waits behind a counter. */
export function idle(figure: Figure, time: number, phase: number) {
  const breath = Math.sin(time * 1.4 + phase);
  const sway = Math.sin(time * 0.45 + phase * 2);
  figure.stand(
    { x: sway * 0.018, y: -0.012, z: 0 },
    { Left: { x: 0.11, y: 0, z: 0.02 }, Right: { x: -0.11, y: 0, z: -0.02 } },
  );
  figure.bend("waist", 0.02, sway * 0.05, -sway * 0.02);
  figure.bend("chest", breath * 0.012, sway * 0.06, 0);
  figure.bend("head", 0.03 + Math.sin(time * 0.6 + phase) * 0.03, Math.sin(time * 0.33 + phase) * 0.28, 0);
  figure.arm("Left", 0.34 + breath * 0.01, 0.55, 0.95);
  figure.arm("Right", 0.3 - breath * 0.01, 0.6, 1.05);
}

/** Dance steps. `beat` counts beats of the music. */
export function dance(figure: Figure, beat: number, style: number, energy = 1) {
  const swing = Math.sin(beat * Math.PI);
  const slow = Math.sin((beat * Math.PI) / 4 + style);
  const bounce = Math.abs(Math.sin(beat * Math.PI));
  const hips = { x: swing * 0.055 * energy, y: -0.045 - bounce * 0.03 * energy, z: slow * 0.03, turn: swing * 0.16 * energy };
  const lift = (up: number) => Math.max(0, up) * 0.07 * energy;
  figure.stand(hips, {
    Left: { x: 0.13, y: lift(-swing), z: 0.03 + slow * 0.03 },
    Right: { x: -0.13, y: lift(swing), z: -0.03 - slow * 0.03 },
  });
  figure.bend("waist", 0.03, -hips.turn * 0.8, -swing * 0.1 * energy);
  figure.bend("chest", bounce * 0.05, -hips.turn * 0.7, swing * 0.07 * energy);
  figure.bend("head", 0.04 + bounce * 0.07, slow * 0.35, -swing * 0.09);
  const pulse = Math.sin(beat * Math.PI * 2) * 0.09;
  if (style % 4 === 0) {
    // Both arms up, waving
    figure.arm("Left", 1.62 + swing * 0.12, 0.25, 0.55 + pulse);
    figure.arm("Right", 1.62 - swing * 0.12, 0.25, 0.55 - pulse);
  } else if (style % 4 === 1) {
    // Elbows close, hands alternating
    figure.arm("Left", 0.42 + swing * 0.12, 0.45, 1.75 + swing * 0.35);
    figure.arm("Right", 0.42 - swing * 0.12, 0.45, 1.75 - swing * 0.35);
  } else if (style % 4 === 2) {
    // One arm up, the other to the side
    const up = slow > 0;
    figure.arm("Left", up ? 1.7 + pulse : 0.6, 0.3, up ? 0.35 : 1.2 + pulse);
    figure.arm("Right", up ? 0.6 : 1.7 + pulse, 0.3, up ? 1.2 - pulse : 0.35);
  } else {
    // Arms open, rolling
    figure.arm("Left", 0.85 + Math.sin(beat * Math.PI) * 0.18, 0.3, 0.8 + pulse);
    figure.arm("Right", 0.85 + Math.cos(beat * Math.PI) * 0.18, 0.3, 0.8 - pulse);
  }
}
