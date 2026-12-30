import {
  BoxGeometry,
  CanvasTexture,
  Color,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Shape,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
} from "three";
import { dance, Figure, idle, type Joint, type Look, type Pose } from "@/components/three/figure";
import { GeometryBatch } from "@/components/three/GeometryBatch";
import { createRandom, smoothstep } from "@/components/three/noise";
import { canvasTexture, createCanvas } from "@/components/three/textures";
import type { Lobo, LoboState } from "@/features/game/lobo";
import { gameFont, type KitMaterials } from "./kit";

const LOOK: Look = {
  build: "man", skin: "#c48a66", hair: "#21140d", hairstyle: "short",
  top: "#6b2032", sleeves: "pushed", loose: 0.009, bottom: "#565d33", shoes: "#1f2c4a",
};
const MAROON = "#5d1a2a";
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** One mesh made of pieces with their own colours. */
function piece(material: Material, add: (batch: GeometryBatch) => void): Mesh {
  const batch = new GeometryBatch();
  add(batch);
  return new Mesh(batch.build(), material);
}

/** His curls, eyebrows, hoodie, wristband and sneakers over an ordinary figure. */
function createFigure(material: MeshStandardMaterial) {
  const figure = new Figure(LOOK, material);
  const hang = (joint: Joint, add: (batch: GeometryBatch) => void) => {
    const mesh = piece(material, add);
    figure.attach(joint, mesh);
    return mesh;
  };
  const shape = (batch: GeometryBatch, geometry: BufferGeometry, position: [number, number, number], color: string, scale?: [number, number, number]) =>
    batch.add(geometry, { position, scale, color });

  hang("head", (batch) => {
    const random = createRandom(77);
    // Curls over the skull, leaving the face and the ears free.
    for (let i = 0; i < 230; i++) {
      const up = random.next() * 1.15 - 0.15;
      const around = random.next() * Math.PI * 2;
      const flat = Math.sqrt(Math.max(0, 1 - up * up));
      const [x, y, z] = [Math.sin(around) * flat * 0.093, 1.632 + up * 0.098, -0.018 + Math.cos(around) * flat * 0.1];
      if (z > 0.035 && y < 1.685) continue;
      if (z > -0.03 && y < 1.64) continue;
      const tone = ["#2b1a11", "#1c100a", "#38241a"][i % 3];
      shape(batch, new SphereGeometry(0.017 + random.next() * 0.01, 8, 6), [x, y + (up > 0.6 ? 0.008 : 0), z], tone);
    }
    // Thick eyebrows
    for (const s of [-1, 1]) {
      batch.tube([v(s * 0.014, 1.633, 0.0865), v(s * 0.033, 1.642, 0.0855), v(s * 0.052, 1.636, 0.0745)], 0.0052, 0.0036, 6, "#1c100a");
    }
  });
  const mouth = hang("head", (batch) => shape(batch, new SphereGeometry(1, 14, 10), [0, 1.5515, 0.079], "#3b1210", [0.015, 0.019, 0.007]));

  // Hood down on his back and the collar of a blue shirt
  hang("chest", (batch) => {
    batch.add(new TorusGeometry(0.078, 0.028, 10, 28), { position: [0, 1.418, -0.028], rotation: [Math.PI / 2 - 0.22, 0, 0], scale: [1.12, 1, 1], color: MAROON });
    shape(batch, new SphereGeometry(1, 18, 12), [0, 1.355, -0.108], MAROON, [0.11, 0.085, 0.048]);
    batch.add(new TorusGeometry(0.056, 0.008, 8, 24), { position: [0, 1.445, 0], rotation: [Math.PI / 2 - 0.3, 0, 0], color: "#3f70a8" });
  });
  const strings = hang("chest", (batch) => {
    for (const s of [-1, 1]) {
      batch.tube([v(s * 0.028, 1.405, 0.082), v(s * 0.034, 1.33, 0.129), v(s * 0.037, 1.225, 0.137)], 0.0045, 0.0045, 6, "#d9cdb8");
      batch.tube([v(s * 0.037, 1.228, 0.137), v(s * 0.0375, 1.2, 0.137)], 0.007, 0.006, 8, "#2a2427");
    }
  });
  // Kangaroo pocket
  const pocket = new Shape();
  pocket.moveTo(-0.092, -0.052).lineTo(0.092, -0.052).lineTo(0.092, -0.012).lineTo(0.052, 0.052).lineTo(-0.052, 0.052).lineTo(-0.092, -0.012);
  const front = hang("waist", (batch) => {
    batch.add(new ExtrudeGeometry(pocket, { depth: 0.006, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }), { position: [0, 1.065, 0.113], color: MAROON });
  });
  // Black wristband, around the left wrist
  const along = v(0.047, -0.235, 0.012).normalize();
  const band = new Mesh(new TorusGeometry(0.0295, 0.0085, 10, 24), new MeshStandardMaterial({ color: "#141418", roughness: 0.6 }));
  band.position.set(0.257, 0.913, 0.0105);
  band.quaternion.copy(new Quaternion().setFromUnitVectors(v(0, 0, 1), along));
  figure.attach("forearmLeft", band);
  // Sneakers: white soles, laces and an orange tab at the heel
  for (const [joint, s] of [["footLeft", 1], ["footRight", -1]] as const) {
    hang(joint, (batch) => {
      shape(batch, new BoxGeometry(0.102, 0.032, 0.225), [s * 0.092, 0.014, 0.048], "#f2efe7");
      shape(batch, new SphereGeometry(1, 16, 8), [s * 0.096, 0.015, 0.16], "#f2efe7", [0.051, 0.017, 0.032]);
      shape(batch, new BoxGeometry(0.036, 0.048, 0.014), [s * 0.089, 0.085, -0.068], "#ee7d2b");
      for (const z of [0.042, 0.066, 0.09]) batch.tube([v(s * 0.068, 0.076 - z * 0.16, z), v(s * 0.116, 0.076 - z * 0.16, z)], 0.004, 0.004, 5, "#e9e6dd");
    });
  }
  figure.root.traverse((part) => {
    part.receiveShadow = true;
  });
  // Stiff pieces on his front: on all fours they would stick out of him.
  return { figure, mouth, stiff: [strings, front] };
}

const DOWN_LEFT = v(0.1, -1, 0.05);
const DOWN_RIGHT = v(-0.1, -1, 0.05);

/**
 * On all fours like a wolf. `howl`, from 0 to 1, sits him back on his heels,
 * arches his back and raises the muzzle: the bend is shared so that no joint
 * turns enough to tear his clothes.
 */
function fours(figure: Figure, howl: number, time: number) {
  const mix = (from: number, to: number) => from + (to - from) * howl;
  const pitch = mix(1.34, 1.1);
  figure.crouch(mix(0.5, 0.36), -0.12, pitch);
  figure.bend("waist", mix(0, -0.18), 0, 0);
  figure.bend("chest", mix(-0.08, -0.32), 0, 0);
  const trembles = Math.sin(time * 24) * 0.022 * howl;
  figure.bend("head", mix(-0.92, -1.2) + trembles, trembles, 0);
  // Angles from the vertical: thighs forward, shins back along the floor.
  const [thigh, shin] = [mix(-0.14, -0.8), mix(1.71, 1.62)];
  for (const [side, s] of [["Left", 1], ["Right", -1]] as const) {
    figure.bend(`thigh${side}`, thigh - pitch, 0, s * 0.07);
    figure.bend(`calf${side}`, shin - thigh, 0, 0);
    figure.bend(`foot${side}`, 2.75 - shin, 0, 0);
  }
  figure.point("Left", DOWN_LEFT, 0.04);
  figure.point("Right", DOWN_RIGHT, 0.04);
}

/** Running: the legs take turns and the arms swing against them. */
function run(figure: Figure, metres: number) {
  const step = (metres / 0.8) * Math.PI;
  const [swing, other] = [Math.sin(step), Math.sin(step + Math.PI)];
  const foot = (x: number, phase: number) => ({ x, y: Math.max(0, Math.cos(phase)) * 0.26, z: Math.sin(phase) * 0.36 });
  figure.stand(
    { x: 0, y: -0.09 + Math.abs(Math.cos(step)) * 0.05, z: 0.02 },
    { Left: foot(0.09, step), Right: foot(-0.09, step + Math.PI) },
  );
  figure.bend("waist", 0.2, swing * 0.1, 0);
  figure.bend("chest", 0.08, -swing * 0.14, 0);
  figure.bend("head", -0.18, swing * 0.05, 0);
  figure.arm("Left", other * 0.6, 1, 1.45 + Math.max(0, other) * 0.3);
  figure.arm("Right", swing * 0.6, 1, 1.45 + Math.max(0, swing) * 0.3);
}

/** How long the body takes to get into the pose of each state. */
const ENTRY: Partial<Record<LoboState, number>> = { crouching: 1, rising: 0.85 };

function pose(figure: Figure, { state, time: since, travelled }: Lobo, time: number, beat: number) {
  if (state === "dancing") dance(figure, beat, Math.floor(beat / 8), 1.2);
  // In front of the radio, to his own song.
  else if (state === "playing") dance(figure, time * (124 / 60), Math.floor(time / 4), 0.9);
  else if (state === "crouching") fours(figure, 0, time);
  else if (state === "howling") fours(figure, smoothstep(0, 0.7, since) * smoothstep(5.2, 4.4, since), time);
  else if (state === "running" || state === "returning") run(figure, travelled);
  else {
    idle(figure, time, 1);
    if (state === "tuning") {
      // Bends down to press the button.
      const reach = smoothstep(0, 0.4, since) * smoothstep(1.6, 1.1, since);
      figure.bend("waist", 0.55 * reach, 0, 0);
      figure.bend("head", 0.2 * reach, 0, 0);
      figure.arm("Right", 0.3 + 0.55 * reach, 1, 0.9 - 0.7 * reach);
    }
  }
}

/** His name, that floats over his head and is hidden by walls. */
function createName(name: string) {
  const { canvas, context } = createCanvas(256, 96);
  context.fillStyle = "rgb(14 47 39 / 85%)";
  context.beginPath();
  context.roundRect(8, 8, 240, 80, 40);
  context.fill();
  context.fillStyle = "#f5f8ec";
  context.font = `400 52px ${gameFont("display")}`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(name, 128, 52);
  const sprite = new Sprite(new SpriteMaterial({ map: canvasTexture(canvas), depthWrite: false, toneMapped: false, fog: false }));
  sprite.scale.set(0.4, 0.15, 1);
  return sprite;
}

/** A soft round shadow: he moves, and the shadows of the scene are drawn once. */
function createShade() {
  const { canvas, context } = createCanvas(128, 128);
  const gradient = context.createRadialGradient(64, 64, 6, 64, 64, 62);
  gradient.addColorStop(0, "rgb(0 0 0 / 55%)");
  gradient.addColorStop(1, "rgb(0 0 0 / 0%)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const shade = new Mesh(
    new PlaneGeometry(0.95, 0.95),
    new MeshBasicMaterial({ map: new CanvasTexture(canvas), color: new Color("#000000"), transparent: true, depthWrite: false }),
  );
  shade.rotation.x = -Math.PI / 2;
  shade.position.y = 0.035;
  return shade;
}

export interface LoboModel {
  root: Group;
  /** Follows what `lobo` is doing. Indoors he is lit by the lamps, outside by the sun. */
  update: (time: number, lobo: Lobo, floor: number, isIndoors: boolean, beat: number) => void;
}

export function createLobo(materials: KitMaterials): LoboModel {
  const outdoors = new MeshStandardMaterial({ vertexColors: true, roughness: 0.68 });
  const figures = [createFigure(materials.skin), createFigure(outdoors)];
  const root = new Group();
  const name = createName("Jere");
  const head = new Vector3();
  root.add(createShade(), name, ...figures.map(({ figure }) => figure.root));

  let last: LoboState = "dancing";
  let from: Pose[] = [];
  let changedAt = -Infinity;
  return {
    root,
    update(time, lobo, floor, isIndoors, beat) {
      root.position.set(lobo.x, floor, lobo.z);
      root.rotation.y = lobo.heading;
      if (lobo.state !== last) {
        last = lobo.state;
        from = figures.map(({ figure }) => figure.snapshot());
        changedAt = time;
      }
      const share = smoothstep(0, ENTRY[last] ?? 0.35, time - changedAt);
      const isDown = lobo.state === "crouching" || lobo.state === "howling";
      figures.forEach(({ figure, mouth, stiff }, i) => {
        for (const part of stiff) part.visible = !isDown;
        figure.root.visible = (i === 0) === isIndoors;
        pose(figure, lobo, time, beat);
        if (share < 1) figure.blend(from[i], share);
        mouth.visible = lobo.state === "howling";
      });
      // Follows the head, down on all fours too.
      root.worldToLocal(figures[isIndoors ? 0 : 1].figure.headPosition(head));
      name.position.set(head.x, head.y + 0.46, head.z);
    },
  };
}
