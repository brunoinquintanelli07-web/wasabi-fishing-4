import {
  BufferGeometry,
  CatmullRomCurve3,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  type ColorRepresentation,
  type MeshStandardMaterial,
} from "three";
import { Figure, type Joint, type Look } from "../../components/three/figure";
import { GeometryBatch } from "../../components/three/GeometryBatch";

/** The woman who runs the pastry shop, after the picture that the owner of the game gave. */
export const VENDOR: Look = {
  build: "woman", plump: 1,
  skin: "#eeba9a", hair: "#33211a", tips: "#9a6a42", hairstyle: "waves", lips: "#b3232f", smiles: true,
  top: "#d6bd98", sleeves: "long", loose: 0.008, bottom: "#5d4a42", shoes: "#e3d0ac",
};

const APRON = "#7a564a";
const SEAM = "#553a31";
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Builds her: the body, and on it what a body does not have. */
export function createVendor(material: MeshStandardMaterial, double: MeshStandardMaterial): Figure {
  const figure = new Figure(VENDOR, material);
  // To find where the surface of the body is, so that nothing sinks into it.
  const probe = new Mesh(figure.body, new MeshBasicMaterial({ side: DoubleSide }));
  const ray = new Raycaster();
  /** How far the surface is from the middle of the body, towards an angle from the front. */
  const reach = (angle: number, y: number) => {
    ray.set(v(0, y, 0), v(Math.sin(angle), 0, Math.cos(angle)));
    return ray.intersectObject(probe)[0]?.distance ?? 0;
  };
  const front = (x: number, y: number) => {
    ray.set(v(x, y, 1), v(0, 0, -1));
    return ray.intersectObject(probe)[0]?.point.z ?? 0;
  };
  const around = (angle: number, y: number, distance: number) => v(Math.sin(angle) * distance, y, Math.cos(angle) * distance);
  const wear = (joint: Joint, geometry: BufferGeometry, color: ColorRepresentation) => {
    const batch = new GeometryBatch();
    batch.add(geometry, { color });
    figure.attach(joint, new Mesh(batch.build(), material));
  };
  const cord = (joint: Joint, points: Vector3[], radius: number, color: ColorRepresentation, isClosed = false) =>
    wear(joint, new TubeGeometry(new CatmullRomCurve3(points, isClosed), points.length * 4, radius, 6, isClosed), color);

  // --- The apron: a cloth from the waist that falls straight from where she is widest.
  const [columns, rows, waist, hem] = [28, 9, 1.03, 0.6];
  const angles = Array.from({ length: columns + 1 }, (_, i) => -1.75 + (3.5 * i) / columns);
  const drape = angles.map(() => 0);
  const positions: number[] = [];
  const indices: number[] = [];
  const spots: Vector3[][] = [];
  for (let row = 0; row <= rows; row++) {
    const y = waist + ((hem - waist) * row) / rows;
    spots.push(angles.map((angle, i) => {
      drape[i] = Math.max(drape[i], reach(angle, y) + 0.012);
      const spot = around(angle, y, drape[i]);
      positions.push(spot.x, spot.y, spot.z);
      return spot;
    }));
  }
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < columns; i++) {
      const a = row * (columns + 1) + i;
      const b = a + columns + 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const cloth = new BufferGeometry();
  cloth.setAttribute("position", new Float32BufferAttribute(positions, 3));
  cloth.setIndex(indices);
  cloth.computeVertexNormals();
  const painted = new GeometryBatch();
  cloth.setAttribute("uv", new Float32BufferAttribute(new Float32Array((positions.length / 3) * 2), 2));
  painted.add(cloth, { color: APRON });
  figure.attach("pelvis", new Mesh(painted.build(), double));
  // Its hem, its two pockets, the band around the waist and the bow behind.
  cord("pelvis", spots[rows], 0.005, SEAM);
  for (const [from, to] of [[8, 12], [16, 20]]) {
    const pocket = (row: number, i: number) => spots[row][i].clone().multiply(v(1.02, 1, 1.02));
    cord("pelvis", [pocket(3, from), pocket(3, (from + to) / 2), pocket(3, to), pocket(6, to), pocket(6, (from + to) / 2), pocket(6, from)], 0.004, SEAM, true);
  }
  cord("waist", Array.from({ length: 20 }, (_, i) => {
    const angle = (i / 20) * Math.PI * 2;
    return around(angle, waist, reach(angle, waist) + 0.008);
  }), 0.016, APRON, true);
  const back = -reach(Math.PI, waist) - 0.02;
  for (const side of [-1, 1]) {
    const loop = new TorusGeometry(0.032, 0.008, 8, 16);
    loop.scale(1.2, 0.65, 1).rotateZ(side * 0.3).translate(side * 0.04, waist, back);
    wear("waist", loop, APRON);
    cord("pelvis", [v(side * 0.008, waist, back), v(side * 0.03, waist - 0.09, -reach(Math.PI, waist - 0.09) - 0.02), v(side * 0.045, waist - 0.19, -reach(Math.PI, waist - 0.19) - 0.02)], 0.009, APRON);
  }

  // --- The shirt: the strip of buttons and the two points of the collar.
  const placket = Array.from({ length: 10 }, (_, i) => 1.06 + i * 0.038);
  cord("chest", placket.map((y) => v(0, y, front(0, y) + 0.001)), 0.004, "#bfa079");
  for (const y of placket.filter((_, i) => i % 2)) wear("chest", new SphereGeometry(0.008, 8, 6).translate(0, y, front(0, y) + 0.006), "#e8d5ae");
  for (const side of [-1, 1]) {
    const point = (x: number, y: number) => v(side * x, y, front(side * x, y) + 0.004);
    cord("chest", [point(0.008, 1.4), point(0.055, 1.418), point(0.078, 1.455)], 0.007, "#e4cda8");
  }

  // --- A black cord at the neck, with its little gold medal.
  const neck = Array.from({ length: 16 }, (_, i) => {
    const angle = (i / 16) * Math.PI * 2;
    const y = 1.492 - Math.cos(angle) * 0.018;
    return around(angle, y, reach(angle, y) + 0.003);
  });
  cord("head", neck, 0.0034, "#141012", true);
  const knot = neck[0];
  wear("chest", new SphereGeometry(0.011, 10, 8).scale(1, 1.2, 0.5).translate(0, knot.y - 0.018, front(0, knot.y - 0.018) + 0.008), "#d9ac4a");
  for (const side of [-1, 1]) cord("chest", [knot, v(side * 0.008, knot.y - 0.05, front(side * 0.008, knot.y - 0.05) + 0.008)], 0.0025, "#141012");

  probe.material.dispose();
  return figure;
}
