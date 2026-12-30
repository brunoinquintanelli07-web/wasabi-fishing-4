import {
  CanvasTexture,
  CapsuleGeometry,
  ConeGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector3,
  type Camera,
} from "three";
import { createCanvas, canvasTexture } from "@/components/three/textures";

const PUFFS = 22;
/** Where the hand is, seen from the eyes: below, at the mouth and at rest. */
const AWAY = new Vector3(0.26, -0.5, -0.5);
const MOUTH = new Vector3(0.04, -0.09, -0.34);
const REST = new Vector3(0.17, -0.15, -0.48);
/** Seconds: hand position at each moment. */
const PATH: [at: number, where: Vector3][] = [[0, AWAY], [0.8, MOUTH], [2, MOUTH], [2.8, REST], [5.6, REST], [7, AWAY]];

function puffTexture(): CanvasTexture {
  const { canvas, context } = createCanvas(64, 64);
  const fade = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, "rgb(232 240 226 / 90%)");
  fade.addColorStop(1, "rgb(232 240 226 / 0%)");
  context.fillStyle = fade;
  context.fillRect(0, 0, 64, 64);
  return canvasTexture(canvas);
}

/** A hand with a rolled paper, in front of the eyes, and the smoke. Make-believe. */
export class SmokeProp {
  readonly root = new Group();
  private readonly hand = new Group();
  private readonly ember: MeshBasicMaterial;
  private readonly puffs: Sprite[];

  constructor() {
    const skin = new MeshStandardMaterial({ color: "#c48a66", roughness: 0.7, emissive: "#3a2014" });
    const part = (radius: number, length: number, x: number, y: number, z: number, turn: [number, number, number]) => {
      const mesh = new Mesh(new CapsuleGeometry(radius, length, 6, 10), skin);
      mesh.position.set(x, y, z);
      mesh.rotation.set(...turn);
      this.hand.add(mesh);
    };
    // Palm, wrist, two fingers that hold it and the thumb.
    part(0.026, 0.03, 0.03, -0.045, 0.02, [0.2, 0, 0.5]);
    part(0.028, 0.16, 0.085, -0.13, 0.06, [0.35, 0, 0.55]);
    part(0.009, 0.05, 0.012, -0.008, 0, [0, 0, 1.25]);
    part(0.009, 0.045, 0.016, -0.028, 0.004, [0, 0, 1.3]);
    part(0.011, 0.035, 0.012, -0.05, -0.01, [0.3, 0, 1]);

    const paper = new Mesh(
      new ConeGeometry(0.011, 0.11, 14),
      new MeshStandardMaterial({ color: "#f1ead6", roughness: 0.9, emissive: "#4a4636" }),
    );
    // The thin end towards the mouth, the lit one away from it.
    paper.position.set(-0.012, -0.012, -0.012);
    paper.rotation.set(Math.PI / 2 - 0.25, 0, -0.5);
    this.ember = new MeshBasicMaterial({ color: "#ff7a2a" });
    const tip = new Mesh(new SphereGeometry(0.0115, 12, 8), this.ember);
    tip.position.set(0, -0.056, 0);
    paper.add(tip);
    this.hand.add(paper);

    const map = puffTexture();
    this.puffs = Array.from({ length: PUFFS }, () => {
      const sprite = new Sprite(new SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 }));
      this.root.add(sprite);
      return sprite;
    });
    this.root.add(this.hand);
    this.root.visible = false;
  }

  /** `seconds` since it was lit, or null. */
  update(camera: Camera, seconds: number | null) {
    this.root.visible = seconds !== null;
    if (seconds === null) return;
    this.root.position.copy(camera.position);
    this.root.quaternion.copy(camera.quaternion);

    const next = Math.max(1, PATH.findIndex(([at]) => at > seconds));
    const [from, start] = PATH[next - 1];
    const [to, end] = PATH[next];
    this.hand.position.lerpVectors(start, end, MathUtils.smoothstep(seconds, from, to));
    // Brightens while breathing in.
    const draw = seconds > 0.9 && seconds < 2 ? 1 : 0;
    this.ember.color.setRGB(1 + draw * 1.4, 0.2 + draw * 0.45, 0.03);

    this.puffs.forEach((puff, i) => {
      // The first ones rise from the tip; the rest are breathed out.
      const isTip = i < 8;
      const age = isTip ? (seconds - 0.8 - i * 0.55) : (seconds - 2.7 - (i - 8) * 0.11);
      const material = puff.material;
      material.opacity = 0;
      if (age < 0) return;
      const spread = Math.sin(i * 12.9);
      if (isTip) {
        if (age > 1.6) return;
        puff.position.copy(this.hand.position);
        puff.position.x += -0.04 + spread * 0.02 * age;
        puff.position.y += age * 0.11;
        puff.position.z -= 0.07;
        puff.scale.setScalar(0.03 + age * 0.06);
        material.opacity = 0.65 * (1 - age / 1.6);
      } else {
        if (age > 2.6) return;
        const drift = 1 - Math.exp(-age * 1.5);
        puff.position.set(spread * 0.22 * drift, -0.08 + drift * 0.12 + Math.cos(i * 7) * 0.07 * drift, -0.38 - drift * 0.75);
        puff.scale.setScalar(0.06 + age * 0.2);
        material.opacity = 0.55 * Math.min(1, age * 5) * (1 - age / 2.6);
      }
    });
  }
}
