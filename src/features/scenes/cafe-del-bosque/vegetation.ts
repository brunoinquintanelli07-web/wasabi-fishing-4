import {
  Color,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type Camera,
  type Frustum,
  type InstancedBufferAttribute,
  type BufferGeometry,
  type Material,
} from "three";
import { GeometryBatch } from "@/components/three/GeometryBatch";
import {
  createRandom,
  smoothstep,
  type Random,
} from "@/components/three/noise";
import {
  DOCK,
  SPAWN,
  groundHeight,
  insideBuilding,
  shoreDistance,
} from "./layout";
import type { Materials } from "./materials";
import { SUN } from "./sun";

/** After what hides them, so the graphics card skips the covered pixels. */
const DRAWN = { bark: 1, leaves: 2 };
const UP = new Vector3(0, 1, 0);
const BARK = "#54463a";

interface Blob {
  centre: Vector3;
  radius: number;
}

function randomDirection(random: Random): Vector3 {
  const y = random.range(-1, 1);
  const angle = random.range(0, Math.PI * 2);
  const flat = Math.sqrt(1 - y * y);
  return new Vector3(Math.cos(angle) * flat, y, Math.sin(angle) * flat);
}

/**
 * Fills blobs with leaf cards. Normals point away from the centre of the crown,
 * so that hundreds of flat cards shade like one rounded volume. Inner cards are
 * darker and those facing the sun turn golden.
 */
function addLeaves(
  batch: GeometryBatch,
  blobs: Blob[],
  density: number,
  cardSize: number,
  random: Random,
) {
  const crown = new Vector3();
  for (const blob of blobs) crown.add(blob.centre);
  crown.divideScalar(blobs.length);

  const inner = new Color("#29361a");
  const outer = new Color("#7d8f3e");
  const golden = new Color("#dcae48");

  const cards: { away: number; corners: number[] }[] = [];
  for (const { centre, radius } of blobs) {
    const count = Math.round(density * radius * radius);
    for (let i = 0; i < count; i++) {
      const direction = randomDirection(random);
      const depth = Math.cbrt(random.range(0.12, 1));
      const point = centre
        .clone()
        .addScaledVector(direction, radius * depth)
        .setY(centre.y + direction.y * radius * depth * 0.78);

      const facing = direction.clone().lerp(randomDirection(random), 0.55).normalize();
      const across = facing.clone().cross(UP).normalize();
      if (across.lengthSq() < 0.5) across.set(1, 0, 0);
      const over = across.clone().cross(facing);
      const spin = random.range(0, Math.PI * 2);
      const size = cardSize * random.range(0.7, 1.25);
      const a = across
        .clone()
        .multiplyScalar(Math.cos(spin))
        .addScaledVector(over, Math.sin(spin))
        .multiplyScalar(size / 2);
      const b = across
        .clone()
        .multiplyScalar(-Math.sin(spin))
        .addScaledVector(over, Math.cos(spin))
        .multiplyScalar(size / 2);

      const outwards = point.clone().sub(crown).normalize();
      const normal = direction.clone().add(outwards).addScaledVector(UP, 0.35).normalize();
      const light = smoothstep(0.35, 1, depth) * smoothstep(-0.9, 0.5, normal.y);
      const color = inner.clone().lerp(outer, light);
      const sunlit = smoothstep(0.35, 1, normal.dot(SUN)) * light;
      color.lerp(golden, sunlit * random.range(0.25, 0.8));

      const corners = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([s, t]) =>
        batch.vertex(
          point.clone().addScaledVector(a, s).addScaledVector(b, t),
          normal,
          (s + 1) / 2,
          (t + 1) / 2,
          color,
        ),
      );
      cards.push({ away: point.distanceTo(crown), corners });
    }
  }
  // The outer leaves first: they cover the inner ones from any side.
  cards.sort((a, b) => b.away - a.away);
  for (const { corners } of cards) {
    batch.triangle(corners[0], corners[1], corners[2]);
    batch.triangle(corners[0], corners[2], corners[3]);
  }
}

function bend(from: Vector3, to: Vector3, wobble: number, random: Random, steps = 5) {
  const middle = from
    .clone()
    .lerp(to, 0.5)
    .add(randomDirection(random).multiplyScalar(wobble));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    return from
      .clone()
      .lerp(middle, t)
      .lerp(middle.clone().lerp(to, t), t);
  });
}

interface TreeShape {
  height: number;
  spread: number;
  branches: number;
  density: number;
  cardSize: number;
}

function createTree(shape: TreeShape, random: Random) {
  const wood = new GeometryBatch();
  const leaves = new GeometryBatch();
  const { height, spread, branches } = shape;
  const fork = height * random.range(0.34, 0.44);
  const top = new Vector3(random.range(-0.6, 0.6), height * 0.8, random.range(-0.6, 0.6));
  const trunk = bend(new Vector3(0, -0.4, 0), top, 0.5, random, 7);
  const girth = height * 0.019;
  wood.tube(trunk, girth * 1.25, girth * 0.3, 8, BARK);

  const blobs: Blob[] = [{ centre: top.clone(), radius: spread * 0.52 }];
  for (let i = 0; i < branches; i++) {
    const angle = (i / branches) * Math.PI * 2 + random.range(-0.4, 0.4);
    const reach = spread * random.range(0.55, 0.95);
    const start = trunk[3].clone().lerp(trunk[5], random.next());
    const end = new Vector3(
      Math.cos(angle) * reach,
      fork + (height - fork) * random.range(0.2, 0.72),
      Math.sin(angle) * reach,
    );
    wood.tube(bend(start, end, 0.6, random), girth * 0.5, girth * 0.12, 5, BARK);
    blobs.push({ centre: end, radius: spread * random.range(0.36, 0.52) });
  }
  addLeaves(leaves, blobs, shape.density, shape.cardSize, random);
  return { wood: wood.build(), leaves: leaves.build() };
}

interface Placement {
  position: Vector3;
  scale: Vector3;
  turn: number;
  tint: Color;
}

function instances(
  geometry: BufferGeometry,
  material: Material,
  placements: Placement[],
  castShadow: boolean,
  tinted: boolean,
) {
  const mesh = new InstancedMesh(geometry, material, placements.length);
  const matrix = new Matrix4();
  const rotation = new Quaternion();
  placements.forEach((placement, i) => {
    rotation.setFromAxisAngle(UP, placement.turn);
    mesh.setMatrixAt(i, matrix.compose(placement.position, rotation, placement.scale));
    if (tinted) mesh.setColorAt(i, placement.tint);
  });
  mesh.castShadow = castShadow;
  mesh.receiveShadow = false;
  mesh.renderOrder = tinted ? DRAWN.leaves : DRAWN.bark;
  // Of the whole forest, before anything is left out.
  mesh.computeBoundingSphere();
  return mesh;
}

function place(x: number, z: number, scale: number, random: Random, sink = 0): Placement {
  const tint = new Color().setHSL(
    random.range(0.13, 0.25),
    random.range(0.12, 0.38),
    random.range(0.55, 0.9),
  );
  return {
    position: new Vector3(x, groundHeight(x, z) - sink, z),
    scale: new Vector3(
      scale * random.range(0.9, 1.12),
      scale * random.range(0.9, 1.15),
      scale * random.range(0.9, 1.12),
    ),
    turn: random.range(0, Math.PI * 2),
    tint,
  };
}

/** Some trees are of a darker species, as those behind the café. */
function darken(placement: Placement, random: Random): Placement {
  const { x, z } = placement.position;
  const chance = x > 2 && z < -14 ? 0.65 : 0.22;
  if (random.next() < chance) {
    placement.tint.setHSL(random.range(0.27, 0.36), 0.3, random.range(0.3, 0.42));
    placement.scale.y *= 1.2;
  }
  return placement;
}

/** Scatters points on land, at least `spacing` apart. */
function scatter(
  random: Random,
  attempts: number,
  spacing: number,
  accept: (x: number, z: number, shore: number) => boolean,
) {
  const points: [number, number][] = [];
  for (let i = 0; i < attempts; i++) {
    const x = random.range(-52, 58);
    const z = random.range(-50, 66);
    if (!accept(x, z, shoreDistance(x, z))) continue;
    if (points.some(([px, pz]) => Math.hypot(px - x, pz - z) < spacing)) continue;
    points.push([x, z]);
  }
  return points;
}

/** Splits a limb into thinner ones and collects the tips, where leaves grow. */
function grow(
  wood: GeometryBatch,
  tips: Vector3[],
  from: Vector3,
  direction: Vector3,
  length: number,
  radius: number,
  levels: number,
  random: Random,
) {
  const to = from.clone().addScaledVector(direction, length);
  const path = bend(from, to, length * 0.16, random, 4);
  wood.tube(path, radius, radius * 0.55, levels > 1 ? 7 : 4, BARK);
  if (levels === 0) {
    tips.push(path[3], to);
    return;
  }
  for (let i = 0; i < 3; i++) {
    const next = direction
      .clone()
      .addScaledVector(randomDirection(random), 0.75)
      .addScaledVector(UP, 0.12)
      .normalize();
    grow(
      wood, tips, path[i === 0 ? 3 : 4], next,
      length * random.range(0.52, 0.74), radius * 0.52, levels - 1, random,
    );
  }
}

/** The old tree that leans over the water on the left bank. */
function createLeaningTree(materials: Materials) {
  const random = createRandom(404);
  const base = new Vector3(-14.2, 0, 7.4);
  base.y = groundHeight(base.x, base.z) - 0.5;
  const wood = new GeometryBatch();
  const leaves = new GeometryBatch();
  const at = (x: number, y: number, z: number) =>
    base.clone().add(new Vector3(x, y, z));

  const trunk = [
    at(0, 0, 0), at(0.25, 0.8, 0.05), at(0.8, 1.9, 0.15), at(1.7, 3.1, 0.2),
    at(2.7, 4.1, 0.05), at(3.9, 5, -0.25), at(5.1, 5.7, -0.4),
  ];
  wood.tube(trunk, 0.52, 0.2, 12, "#5a4f3a");
  // Roots gripping the bank
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + 0.3;
    const reach = random.range(0.9, 1.5);
    wood.tube(
      [
        at(0.1, 0.75, 0),
        at(Math.cos(angle) * reach * 0.5, 0.5, Math.sin(angle) * reach * 0.5),
        at(Math.cos(angle) * reach, 0.1, Math.sin(angle) * reach),
      ],
      0.26, 0.07, 6, "#51472f",
    );
  }

  const tips: Vector3[] = [];
  const limbs: [from: Vector3, to: [number, number, number], length: number, radius: number][] = [
    [trunk[2], [-0.55, 1, 0.3], 3, 0.26],
    [trunk[3], [0.1, 1, -0.45], 2.9, 0.22],
    [trunk[4], [0.35, 1, 0.5], 2.6, 0.18],
    [trunk[5], [1, 0.35, 0.45], 2.5, 0.16],
    [trunk[6], [1, 0.3, -0.25], 2.4, 0.17],
    [trunk[6], [0.45, 1, -0.1], 2.3, 0.15],
  ];
  for (const [from, to, length, radius] of limbs) {
    grow(wood, tips, from, new Vector3(...to).normalize(), length, radius, 2, random);
  }
  addLeaves(
    leaves,
    tips.map((centre) => ({ centre, radius: random.range(0.55, 0.85) })),
    34,
    0.6,
    random,
  );

  const [tree, crown] = [new Mesh(wood.build(), materials.bark), new Mesh(leaves.build(), materials.leaves)];
  tree.renderOrder = DRAWN.bark;
  crown.renderOrder = DRAWN.leaves;
  tree.castShadow = crown.castShadow = true;
  return [tree, crown];
}

function createForest(materials: Materials, group: Group) {
  const random = createRandom(812);
  const near = [
    { height: 11, spread: 3.7, branches: 7, density: 30, cardSize: 1.25 },
    { height: 13, spread: 4.1, branches: 8, density: 28, cardSize: 1.35 },
    { height: 9, spread: 3.3, branches: 6, density: 34, cardSize: 1.15 },
  ].map((shape) => createTree(shape, random));
  const far = createTree(
    { height: 13, spread: 4.6, branches: 6, density: 9, cardSize: 2.6 },
    random,
  );

  const clear = (x: number, z: number, shore: number) =>
    shore > 1.8 &&
    !insideBuilding(x, z, 3.4) &&
    // Leaves the façade in the sun.
    !(x < -10 && x > -22 && z > 9 && z < 26 && shore < 9) &&
    Math.hypot(x - SPAWN.x, z - SPAWN.z) > 9;

  const nearPoints = scatter(random, 1500, 4.4, (x, z, shore) =>
    clear(x, z, shore) && shore < 15,
  );
  near.forEach((tree, variant) => {
    const placements = nearPoints
      .filter((_, i) => i % near.length === variant)
      .map(([x, z]) =>
        darken(
          place(x, z, random.range(0.6, 0.98) * (z < -14 ? 0.82 : 1), random),
          random,
        ),
      );
    group.add(instances(tree.wood, materials.bark, placements, true, false));
    group.add(instances(tree.leaves, materials.leaves, placements, true, true));
  });

  const farPoints = scatter(random, 1400, 4.2, (x, z, shore) =>
    clear(x, z, shore) && shore >= 15 && shore < 40,
  );
  const placements = farPoints.map(([x, z]) =>
    darken(place(x, z, random.range(0.75, 1.05), random), random),
  );
  group.add(instances(far.wood, materials.bark, placements, false, false));
  group.add(instances(far.leaves, materials.leaves, placements, false, true));
}

function createUndergrowth(materials: Materials, group: Group) {
  const random = createRandom(97);

  const bush = new GeometryBatch();
  addLeaves(
    bush,
    [
      { centre: new Vector3(0, 0.55, 0), radius: 0.95 },
      { centre: new Vector3(0.75, 0.4, 0.3), radius: 0.7 },
      { centre: new Vector3(-0.6, 0.45, -0.35), radius: 0.75 },
    ],
    38,
    0.62,
    random,
  );
  const bushes = scatter(random, 4200, 1.7, (x, z, shore) =>
    shore > 0.9 && shore < 34 && !insideBuilding(x, z, 1.4) &&
    (shore < 5 ? random.next() < 0.5 : true),
  ).map(([x, z]) => {
    // Bigger towards the back, where they close the gaps between trunks.
    const depth = smoothstep(4, 20, shoreDistance(x, z));
    return place(x, z, random.range(0.6, 1.5) * (1 + depth * 1.6), random, 0.1);
  });
  group.add(instances(bush.build(), materials.leaves, bushes, false, true));

  const tuft = new GeometryBatch();
  const white = new Color("#ffffff");
  for (const angle of [0, Math.PI / 3, (Math.PI * 2) / 3]) {
    const side = new Vector3(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(0.5);
    const corners = [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 1],
    ].map(([s, t]) =>
      tuft.vertex(side.clone().multiplyScalar(s).setY(t), UP, (s + 1) / 2, t, white),
    );
    tuft.triangle(corners[0], corners[1], corners[2]);
    tuft.triangle(corners[0], corners[2], corners[3]);
  }

  const grass: Placement[] = [];
  for (let i = 0; i < 26000 && grass.length < 3200; i++) {
    const x = random.range(-34, 40);
    const z = random.range(-26, 48);
    const shore = shoreDistance(x, z);
    if (shore < -0.25 || shore > 12 || insideBuilding(x, z, 0.3)) continue;
    // Dense and tall by the water, thin further up the bank.
    if (random.next() > 0.12 + 0.88 * (1 - smoothstep(0.5, 5, shore))) continue;
    const reeds = shore < 0.7;
    const tuftAt = place(x, z, random.range(0.45, 0.8) * (reeds ? 1.45 : 1), random, 0.06);
    tuftAt.tint.setHSL(random.range(0.15, 0.24), random.range(0.25, 0.45), random.range(0.2, 0.46));
    grass.push(tuftAt);
  }
  group.add(instances(tuft.build(), materials.grass, grass, false, true));
}

/** Fallen leaves floating near the banks and beside the dock. */
function createFloatingLeaves(materials: Materials) {
  const random = createRandom(5);
  const batch = new GeometryBatch();
  const tones = ["#b08a3a", "#8d6a2c", "#a7a04a", "#7a5a2c"];
  for (let i = 0; i < 900; i++) {
    const x = random.range(-15, 12);
    const z = random.range(1.5, 17);
    const shore = shoreDistance(x, z);
    const byDock = Math.abs(x - DOCK.left) < 1.1 && random.next() < 0.25;
    if (shore > -0.05 || (shore < -1.8 && !byDock && random.next() > 0.05)) continue;
    const size = random.range(0.025, 0.055);
    batch.box({
      size: [size, 0.002, size * 1.7],
      position: [x, 0.008, z],
      rotation: [0, random.range(0, Math.PI), 0],
      color: tones[Math.floor(random.next() * tones.length)],
    });
  }
  return new Mesh(batch.build(), materials.trim);
}

/** Turning or walking less than this keeps the plants already chosen. */
const STEP = 0.4;
const TURN = Math.cos(0.07);

/** All the plants of one kind, from which the visible ones are chosen. */
class Patch {
  private readonly mesh: InstancedMesh;
  private readonly matrices: Float32Array;
  private readonly tints: Float32Array | null;
  /** Centre and radius of each plant. */
  private readonly spheres: Float32Array;
  private readonly distances: Float32Array;
  private readonly chosen: number[] = [];

  constructor(mesh: InstancedMesh) {
    this.mesh = mesh;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.instanceColor?.setUsage(DynamicDrawUsage);
    this.matrices = Float32Array.from(mesh.instanceMatrix.array);
    this.tints = mesh.instanceColor && Float32Array.from(mesh.instanceColor.array);
    this.spheres = new Float32Array(mesh.count * 4);
    this.distances = new Float32Array(mesh.count);
    mesh.geometry.computeBoundingSphere();
    const matrix = new Matrix4();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      const { center, radius } = mesh.geometry.boundingSphere!.clone().applyMatrix4(matrix);
      this.spheres.set([center.x, center.y, center.z, radius], i * 4);
    }
  }

  /** Keeps what the camera or the water can show, from near to far. */
  choose({ planes }: Frustum, eye: Vector3, isInside: boolean) {
    const { spheres, distances, chosen, mesh } = this;
    chosen.length = 0;
    for (let i = 0; i < distances.length; i++) {
      const [x, y, z, radius] = [spheres[i * 4], spheres[i * 4 + 1], spheres[i * 4 + 2], spheres[i * 4 + 3]];
      // From inside the café only the plants in front of it can be seen.
      if (isInside && this.matrices[i * 16 + 14] <= -3) continue;
      const distance = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
      const reach = -radius - STEP - distance * 0.08;
      let isSeen = true;
      let isReflected = true;
      for (const { normal, constant } of planes) {
        const flat = normal.x * x + normal.z * z + constant;
        if (flat + normal.y * y < reach) isSeen = false;
        // The surface of the water is at zero.
        if (flat - normal.y * y < reach) isReflected = false;
      }
      if (!isSeen && !isReflected) continue;
      distances[i] = distance;
      chosen.push(i);
    }
    chosen.sort((a, b) => distances[a] - distances[b]);
    mesh.count = chosen.length;
    this.copy(mesh.instanceMatrix, this.matrices);
    if (mesh.instanceColor && this.tints) this.copy(mesh.instanceColor, this.tints);
  }

  private copy(attribute: InstancedBufferAttribute, from: Float32Array) {
    const { itemSize } = attribute;
    this.chosen.forEach((plant, i) => {
      for (let k = 0; k < itemSize; k++) attribute.array[i * itemSize + k] = from[plant * itemSize + k];
    });
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, this.chosen.length * itemSize);
    attribute.needsUpdate = true;
  }
}

export class Vegetation extends Group {
  private readonly patches: Patch[];
  private readonly eye = new Vector3(Infinity, 0, 0);
  private readonly heading = new Vector3();
  private readonly ahead = new Vector3();
  private projection = 0;
  private wasInside = false;

  constructor(materials: Materials) {
    super();
    createForest(materials, this);
    createUndergrowth(materials, this);
    this.patches = this.children.filter((child) => child instanceof InstancedMesh).map((mesh) => new Patch(mesh));
    this.add(...createLeaningTree(materials), createFloatingLeaves(materials));
  }

  /** Leaves out the plants behind the player. The forest surrounds the pond, so they are most of it. */
  update(camera: Camera, frustum: Frustum, isInside: boolean) {
    const ahead = camera.getWorldDirection(this.ahead);
    const projection = camera.projectionMatrix.elements[0] + camera.projectionMatrix.elements[5];
    const isSame =
      isInside === this.wasInside && projection === this.projection &&
      ahead.dot(this.heading) > TURN && camera.position.distanceTo(this.eye) < STEP;
    if (isSame) return;
    this.wasInside = isInside;
    this.projection = projection;
    this.heading.copy(ahead);
    this.eye.copy(camera.position);
    for (const patch of this.patches) patch.choose(frustum, this.eye, isInside);
  }
}
