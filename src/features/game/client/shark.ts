import {
  BufferAttribute,
  Color,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Vector2,
  ConeGeometry,
} from "three";

const BACK = new Color("#7d93a8");
const BELLY = new Color("#e3e7e6");

/** A flat fin from its outline: x runs towards the tail, y away from the body. */
function fin(material: MeshStandardMaterial, points: [number, number][]) {
  const shape = new Shape(points.map(([x, y]) => new Vector2(x, y)));
  const mesh = new Mesh(new ShapeGeometry(shape), material);
  // Its plane stands along the body: x of the outline becomes -z.
  mesh.rotation.y = Math.PI / 2;
  return mesh;
}

/** About four metres of shark, its nose towards +z: seen from far across the pond. */
export function createShark(): Group {
  // Radius along the body, from the tail to the nose.
  const profile = [[0.03, -1.15], [0.1, -0.85], [0.23, -0.4], [0.32, 0.1], [0.3, 0.5], [0.21, 0.85], [0.1, 1.1], [0.01, 1.22]];
  const body = new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 20);
  body.rotateX(Math.PI / 2);
  body.scale(0.8, 1, 1);
  const { position } = body.attributes;
  const colors = new Float32Array(position.count * 3);
  const color = new Color();
  for (let i = 0; i < position.count; i++) {
    const belly = Math.min(1, Math.max(0, (0.02 - position.getY(i)) * 7));
    color.lerpColors(BACK, BELLY, belly).toArray(colors, i * 3);
  }
  body.setAttribute("color", new BufferAttribute(colors, 3));
  body.computeVertexNormals();

  const skin = new MeshStandardMaterial({ vertexColors: true, roughness: 0.45 });
  const grey = new MeshStandardMaterial({ color: BACK, roughness: 0.45, side: DoubleSide });
  const black = new MeshStandardMaterial({ color: "#0b0d10", roughness: 0.2 });
  const white = new MeshStandardMaterial({ color: "#f4f1e8", roughness: 0.4 });

  const shark = new Group();
  shark.add(new Mesh(body, skin));

  const dorsal = fin(grey, [[-0.24, 0], [0.02, 0.3], [0.24, 0.55], [0.2, 0.22], [0.3, 0]]);
  dorsal.position.set(0, 0.27, 0.05);
  const tail = fin(grey, [[-0.05, 0], [0.34, 0.62], [0.24, 0.12], [0.2, 0], [0.24, -0.08], [0.3, -0.36], [-0.05, -0.04]]);
  tail.position.set(0, 0, -1.06);
  shark.add(dorsal, tail);

  for (const side of [-1, 1]) {
    const pectoral = fin(grey, [[-0.12, 0], [0.3, 0.55], [0.22, 0]]);
    pectoral.position.set(side * 0.2, -0.12, 0.38);
    pectoral.rotation.set(0, Math.PI / 2, side * 2);
    const eye = new Mesh(new SphereGeometry(0.035, 8, 6), black);
    eye.position.set(side * 0.155, 0.04, 0.86);
    shark.add(pectoral, eye);
    // A row of teeth under the nose.
    for (let i = 0; i < 4; i++) {
      const tooth = new Mesh(new ConeGeometry(0.02, 0.07, 4), white);
      tooth.rotation.x = Math.PI;
      tooth.position.set(side * (0.11 - i * 0.022), -0.14 + i * 0.012, 0.74 + i * 0.09);
      shark.add(tooth);
    }
  }
  shark.scale.setScalar(1.7);
  return shark;
}
