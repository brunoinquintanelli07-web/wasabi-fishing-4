import { Group, Mesh, MeshStandardMaterial, Vector3, type Camera } from "three";
import { GeometryBatch } from "@/components/three/GeometryBatch";
import { PLAYER_LAYER } from "./Rig";

/** Seconds that a kick takes, out and back. */
const SECONDS = 0.45;
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** The player's own leg, seen from their eyes while they kick. */
export class KickLeg {
  readonly root = new Group();
  private readonly leg = new Group();

  constructor() {
    // Drawn along -z from the hip, with the foot at the far end.
    const batch = new GeometryBatch();
    batch.tube([v(0, 0, 0), v(0, 0.04, -0.42)], 0.11, 0.085, 14, "#35506b", { capped: true });
    batch.tube([v(0, 0.04, -0.42), v(0, 0, -0.82)], 0.085, 0.062, 14, "#2f4860", { capped: true });
    batch.box({ size: [0.14, 0.24, 0.1], position: [0, 0.05, -0.87], rotation: [0.15, 0, 0], color: "#d9b98a" });
    batch.box({ size: [0.155, 0.255, 0.035], position: [0, 0.055, -0.93], rotation: [0.15, 0, 0], color: "#4a3a2c" });
    this.leg.add(new Mesh(batch.build(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })));
    this.root.add(this.leg);
    this.root.traverse((child) => {
      child.layers.set(PLAYER_LAYER);
      child.frustumCulled = false;
    });
    this.root.visible = false;
  }

  /** `kickedAt` is when it started, as performance.now() counts. */
  update(camera: Camera, kickedAt: number) {
    const t = (performance.now() - kickedAt) / (SECONDS * 1000);
    this.root.visible = kickedAt > 0 && t < 1;
    if (!this.root.visible) return;
    this.root.position.copy(camera.position);
    this.root.quaternion.copy(camera.quaternion);
    // Fast on the way out, slower on the way back.
    const out = Math.sin(Math.PI * Math.min(1, t) ** 0.7);
    this.leg.position.set(0.17 - out * 0.09, -0.92 + out * 0.42, 0.08 - out * 0.34);
    this.leg.rotation.set(-0.55 + out * 0.72, 0.12, 0);
  }
}
