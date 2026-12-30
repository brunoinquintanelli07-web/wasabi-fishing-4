import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry, Vector3 } from "three";
import { Figure, idle, type Look } from "@/components/three/figure";
import { GeometryBatch } from "@/components/three/GeometryBatch";

/** A grown man, tall, thin and green. */
const LOOK: Look = {
  build: "man", skin: "#79b04c", hair: "#1f3d20", hairstyle: "short",
  top: "#26222f", sleeves: "short", loose: 0.006, bottom: "#6c5b3c", shoes: "#e6dfcd", hat: "#d9a23c",
};

export interface WasabiModel {
  root: Group;
  /** `offering` holds the flask out; `eye` is who he looks at. */
  update: (time: number, delta: number, eye: Vector3, offering: boolean) => void;
}

export function createWasabi(material: MeshStandardMaterial): WasabiModel {
  const figure = new Figure(LOOK, material);
  // Taller and narrower than the others.
  figure.root.scale.set(0.99, 1.15, 0.99);

  // A little flask without a label, in his right hand.
  const batch = new GeometryBatch();
  batch.add(new CylinderGeometry(0.026, 0.03, 0.07, 14), { position: [-0.275, 0.82, 0.045], color: "#7fe0b0" });
  batch.add(new CylinderGeometry(0.012, 0.022, 0.025, 12), { position: [-0.275, 0.867, 0.045], color: "#bfe8d6" });
  batch.add(new SphereGeometry(0.014, 10, 8), { position: [-0.275, 0.888, 0.045], color: "#8a5a34" });
  const flask = new Mesh(batch.build(), material);
  figure.attach("forearmRight", flask);

  const root = new Group();
  root.add(figure.root);
  let offer = 0;
  const look = new Vector3();
  return {
    root,
    update(time, delta, eye, offering) {
      offer += ((offering ? 1 : 0) - offer) * Math.min(1, delta * 6);
      // Turns towards whoever comes close, never his back to the plants.
      look.copy(eye).sub(root.position);
      const near = Math.hypot(look.x, look.z) < 3.5;
      const goal = near ? Math.atan2(look.x, look.z) : Math.PI;
      const turn = Math.atan2(Math.sin(goal - figure.root.rotation.y), Math.cos(goal - figure.root.rotation.y));
      figure.root.rotation.y += turn * Math.min(1, delta * 4);
      idle(figure, time, 1.3);
      if (near) figure.bend("head", 0.05, 0, Math.sin(time * 0.7) * 0.05);
      flask.visible = offer > 0.05;
      if (flask.visible) figure.arm("Right", 0.3 + offer * 0.08, 0.6 + offer * 0.1, 1.05 + offer * 0.8);
    },
  };
}
