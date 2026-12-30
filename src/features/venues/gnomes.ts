import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  OctahedronGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  Color,
} from "three";
import type { Gnome, Gnomes, Point3 } from "../game/gnomes";

/** A material of a colour, lit by whatever lights the place where the gnome is. */
export type Dress = (color: Color) => MeshStandardMaterial;

const SKIN = "#6fbf3a";
const DARK_SKIN = "#4d9427";
const TUNIC = "#2f6b3a";
const HAT = "#c8392f";
const BOOT = "#5a3a22";
const PUFFS = 8;
const UP = new Vector3(0, 1, 0);

const ball = new SphereGeometry(1, 14, 10);
/** One metre long and thick, to stretch between two parts. */
const rod = new CylinderGeometry(1, 1, 1, 10, 1, true);
const cone = new ConeGeometry(1, 1, 16);
const star = new OctahedronGeometry(1);
const slab = new BoxGeometry(1, 1, 1);

interface Piece {
  mesh: Mesh;
  color: Color;
}

function createModel() {
  const root = new Group();
  const pieces: Piece[] = [];
  const add = (
    parent: Group, geometry: BufferGeometry, color: string,
    [x, y, z]: [number, number, number] = [0, 0, 0], [sx, sy, sz]: [number, number, number] = [1, 1, 1],
  ) => {
    const mesh = new Mesh(geometry);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    parent.add(mesh);
    pieces.push({ mesh, color: new Color(color) });
    return mesh;
  };
  const limbs = {
    torso: add(root, rod, TUNIC),
    armLeft: add(root, rod, SKIN),
    armRight: add(root, rod, SKIN),
    legLeft: add(root, rod, DARK_SKIN),
    legRight: add(root, rod, DARK_SKIN),
  };
  const hips = add(root, ball, TUNIC, [0, 0, 0], [0.12, 0.11, 0.11]);
  const shoulders = add(root, ball, TUNIC, [0, 0, 0], [0.11, 0.09, 0.09]);
  const hands = [add(root, ball, SKIN, [0, 0, 0], [0.05, 0.05, 0.05]), add(root, ball, SKIN, [0, 0, 0], [0.05, 0.05, 0.05])];
  const feet = [add(root, ball, BOOT, [0, 0, 0], [0.065, 0.05, 0.09]), add(root, ball, BOOT, [0, 0, 0], [0.065, 0.05, 0.09])];

  // The head looks towards +z.
  const head = new Group();
  root.add(head);
  add(head, ball, SKIN, [0, 0, 0], [0.135, 0.125, 0.125]);
  add(head, ball, DARK_SKIN, [0, -0.01, 0.13], [0.035, 0.035, 0.05]);
  for (const side of [-1, 1]) {
    add(head, ball, "#fdfbe8", [side * 0.048, 0.025, 0.108], [0.032, 0.032, 0.022]);
    add(head, ball, "#15120d", [side * 0.044, 0.022, 0.128], [0.013, 0.015, 0.008]);
    // Frowning brows
    add(head, slab, "#1f3d14", [side * 0.05, 0.07, 0.118], [0.065, 0.014, 0.014]).rotation.z = side * 0.42;
    const ear = add(head, cone, SKIN, [side * 0.17, 0.01, -0.01], [0.038, 0.13, 0.022]);
    ear.rotation.z = -side * 1.25;
  }
  add(head, slab, "#20150f", [0, -0.055, 0.108], [0.07, 0.014, 0.02]);
  add(head, slab, "#f6f1dc", [-0.018, -0.052, 0.12], [0.013, 0.016, 0.006]);
  const hat = add(head, cone, HAT, [0, 0.19, -0.025], [0.12, 0.24, 0.12]);
  hat.rotation.x = -0.22;

  const stars = new Group();
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2;
    add(stars, star, "#ffd93d", [Math.cos(angle) * 0.2, 0, Math.sin(angle) * 0.2], [0.035, 0.035, 0.035]);
  }
  root.add(stars);

  const cake = new Group();
  add(cake, rod, "#f7a8b8", [0, 0, 0], [0.08, 0.06, 0.08]);
  add(cake, ball, "#fff3e6", [0, 0.035, 0], [0.078, 0.02, 0.078]);
  add(cake, ball, "#c8243c", [0, 0.065, 0], [0.022, 0.022, 0.022]);
  root.add(cake);

  return { root, pieces, limbs, hips, shoulders, hands, feet, head, stars, cake };
}

type Model = ReturnType<typeof createModel>;

export interface GnomesModel {
  root: Group;
  /** `dressAt` says how to light whoever is at a place. */
  update: (gnomes: Gnomes, time: number, delta: number, dressAt: (at: Point3) => Dress, splash: (x: number, z: number, strength: number) => void) => void;
}

/** Draws the green gnomes and the puffs of smoke that they come and go in. */
export function createGnomes(): GnomesModel {
  const root = new Group();
  const models = new Map<number, { model: Model; dress: Dress | null; state: Gnome["state"]; last: Vector3 }>();
  const puffs: { group: Group; age: number; dress: Dress }[] = [];
  const from = new Vector3();
  const to = new Vector3();
  const along = new Vector3();
  const forward = new Vector3();
  const side = new Vector3();
  const basis = new Matrix4();
  const turn = new Quaternion();

  const stretch = (mesh: Mesh, a: Point3, b: Point3, thick: number) => {
    from.set(a.x, a.y, a.z);
    to.set(b.x, b.y, b.z);
    const length = along.subVectors(to, from).length();
    mesh.position.addVectors(from, to).multiplyScalar(0.5);
    mesh.scale.set(thick, length, thick);
    mesh.quaternion.setFromUnitVectors(UP, along.normalize());
  };

  const puff = (at: Vector3, dress: Dress) => {
    const group = new Group();
    const material = dress(new Color("#e9f7d8"));
    for (let i = 0; i < PUFFS; i++) group.add(new Mesh(ball, material));
    group.position.copy(at);
    root.add(group);
    puffs.push({ group, age: 0, dress });
  };

  const place = (gnome: Gnome, model: Model, time: number) => {
    const { pelvis, chest, head, handLeft, handRight, footLeft, footRight } = gnome.parts;
    const { limbs } = model;
    stretch(limbs.torso, pelvis, chest, 0.1);
    stretch(limbs.armLeft, chest, handLeft, 0.032);
    stretch(limbs.armRight, chest, handRight, 0.032);
    stretch(limbs.legLeft, pelvis, footLeft, 0.045);
    stretch(limbs.legRight, pelvis, footRight, 0.045);
    model.hips.position.set(pelvis.x, pelvis.y, pelvis.z);
    model.shoulders.position.set(chest.x, chest.y, chest.z);
    [handLeft, handRight].forEach((it, i) => model.hands[i].position.set(it.x, it.y, it.z));
    [footLeft, footRight].forEach((it, i) => {
      model.feet[i].position.set(it.x, it.y, it.z);
      model.feet[i].rotation.y = gnome.heading;
    });
    // The head follows the neck, so that it tumbles with the body.
    along.set(head.x - chest.x, head.y - chest.y, head.z - chest.z).normalize();
    forward.set(Math.sin(gnome.heading), 0, Math.cos(gnome.heading));
    side.crossVectors(along, forward);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    forward.crossVectors(side, along);
    model.head.position.set(head.x, head.y, head.z);
    model.head.quaternion.copy(turn.setFromRotationMatrix(basis.makeBasis(side, along, forward)));
    model.stars.visible = gnome.state === "dazed";
    model.stars.position.set(head.x, head.y + 0.24, head.z);
    model.stars.rotation.y = time * 5;
    model.cake.visible = gnome.state === "eating";
    model.cake.position.set((handLeft.x + handRight.x) / 2, (handLeft.y + handRight.y) / 2, (handLeft.z + handRight.z) / 2);
  };

  return {
    root,
    update(gnomes, time, delta, dressAt, splash) {
      const here = new Set<number>();
      for (const gnome of gnomes.list) {
        here.add(gnome.id);
        let entry = models.get(gnome.id);
        const dress = dressAt(gnome.parts.pelvis);
        if (!entry) {
          entry = { model: createModel(), dress: null, state: gnome.state, last: new Vector3() };
          models.set(gnome.id, entry);
          root.add(entry.model.root);
          const { chest } = gnome.parts;
          puff(new Vector3(chest.x, chest.y, chest.z), dress);
        }
        if (entry.dress !== dress) {
          entry.dress = dress;
          for (const { mesh, color } of entry.model.pieces) mesh.material = dress(color);
        }
        if (gnome.state === "sinking" && entry.state !== "sinking") splash(gnome.x, gnome.z, 1.4);
        entry.state = gnome.state;
        place(gnome, entry.model, time);
        entry.last.set(gnome.parts.chest.x, gnome.parts.chest.y, gnome.parts.chest.z);
      }
      for (const [id, { model, dress, state, last }] of models) {
        if (here.has(id)) continue;
        root.remove(model.root);
        models.delete(id);
        if (state !== "sinking") puff(last, dress!);
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const it = puffs[i];
        it.age += delta;
        const t = it.age / 0.5;
        it.group.children.forEach((child, k) => {
          const angle = (k / PUFFS) * Math.PI * 2;
          child.position.set(Math.cos(angle) * t * 0.5, ((k % 3) - 0.6) * t * 0.35, Math.sin(angle) * t * 0.5);
          child.scale.setScalar(Math.max(0.001, 0.11 * (1 - t)));
        });
        if (t < 1) continue;
        root.remove(it.group);
        puffs.splice(i, 1);
      }
    },
  };
}
