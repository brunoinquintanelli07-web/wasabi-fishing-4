import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Points,
  PointsMaterial,
  RingGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";

/** Red and white float. Its origin is at the waterline. */
export function createFloat(): Group {
  const float = new Group();
  const lathe = (profile: [number, number][], color: string) => {
    const mesh = new Mesh(
      new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 20),
      new MeshStandardMaterial({ color, roughness: 0.35 }),
    );
    float.add(mesh);
  };
  lathe([[0, -0.05], [0.006, -0.048], [0.02, -0.03], [0.029, -0.008], [0.031, 0.004]], "#f3efe4");
  lathe([[0.031, 0.004], [0.028, 0.02], [0.017, 0.036], [0.005, 0.044], [0.0035, 0.05]], "#e2402f");
  lathe([[0.0035, 0.05], [0.0032, 0.115], [0, 0.116]], "#ffb02e");
  float.scale.setScalar(1.5);
  return float;
}

/**
 * River lure: a small orange fish with a lip and two treble hooks. Its origin is
 * the nose, where the line is tied, and it looks towards +z.
 */
export function createLure(): Group {
  const lure = new Group();
  const back = new Color("#e2501f");
  const side = new Color("#ff8a3d");
  const belly = new Color("#fff0cf");
  const bar = new Color("#7c2410");

  const body = new SphereGeometry(0.5, 40, 28);
  const position = body.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  const color = new Color();
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i) * 2, position.getY(i) * 2, position.getZ(i) * 2];
    // Fuller at the head and thin at the tail.
    const girth = z > 0 ? 1 : 1 - 0.55 * z * z;
    position.setXYZ(i, x * 0.0085 * girth, y * 0.0125 * girth + z * z * 0.002, z * 0.046 - 0.046);
    color.copy(y > 0.35 ? back : y > -0.3 ? side : belly);
    if (y > -0.2 && z < 0.3 && Math.sin(z * 17) > 0.45) color.copy(bar);
    color.toArray(colors, i * 3);
  }
  body.setAttribute("color", new BufferAttribute(colors, 3));
  body.computeVertexNormals();
  lure.add(new Mesh(body, new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.25, clearcoat: 1 })));

  const white = new MeshStandardMaterial({ color: "#ffe672", roughness: 0.3 });
  const black = new MeshStandardMaterial({ color: "#0e1512", roughness: 0.2 });
  for (const x of [-1, 1]) {
    const eye = new Mesh(new SphereGeometry(0.0034, 14, 10), white);
    eye.position.set(x * 0.0058, 0.004, -0.018);
    const pupil = new Mesh(new SphereGeometry(0.002, 12, 8), black);
    pupil.position.set(x * 0.0082, 0.004, -0.0172);
    lure.add(eye, pupil);
  }
  const lip = new Mesh(
    new CircleGeometry(0.0085, 20),
    new MeshPhysicalMaterial({ color: "#dff3f0", transparent: true, opacity: 0.7, roughness: 0.1, side: DoubleSide }),
  );
  lip.position.set(0, -0.0095, 0.001);
  lip.rotation.x = -0.9;
  lure.add(lip);

  const steel = new MeshStandardMaterial({ color: "#aab4b8", roughness: 0.3, metalness: 0.9 });
  const bend = new TorusGeometry(0.0055, 0.0008, 6, 14, Math.PI * 1.1);
  const shank = new CylinderGeometry(0.0008, 0.0008, 0.013, 6);
  for (const z of [-0.034, -0.078]) {
    const treble = new Group();
    treble.position.set(0, z < -0.05 ? -0.006 : -0.012, z);
    for (let i = 0; i < 3; i++) {
      const hook = new Group();
      hook.rotation.y = (i / 3) * Math.PI * 2;
      const curve = new Mesh(bend, steel);
      curve.position.set(0.0055, -0.013, 0);
      curve.rotation.z = Math.PI;
      const stem = new Mesh(shank, steel);
      stem.position.y = -0.0065;
      hook.add(curve, stem);
      treble.add(hook);
    }
    lure.add(treble);
  }
  lure.scale.setScalar(2.3);
  return lure;
}

const POINTS = 26;

/** Fishing line that sags when it carries no tension. */
export class FishingLine extends Line<BufferGeometry, LineBasicMaterial> {
  constructor() {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(POINTS * 3), 3));
    super(geometry, new LineBasicMaterial({ color: "#f4f6ee", transparent: true, opacity: 0.75 }));
    this.frustumCulled = false;
  }

  stretch(from: Vector3, to: Vector3, sag: number) {
    const position = this.geometry.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < POINTS; i++) {
      const t = i / (POINTS - 1);
      const y = from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * sag;
      position.setXYZ(
        i,
        from.x + (to.x - from.x) * t,
        // The line floats: it never sags below the surface on its way.
        t < 0.98 ? Math.max(y, Math.min(0.012, to.y)) : y,
        from.z + (to.z - from.z) * t,
      );
    }
    position.needsUpdate = true;
  }
}

const DROPS = 90;

/** Drops of water thrown by splashes. */
export class Spray extends Points<BufferGeometry, PointsMaterial> {
  private readonly speed = new Float32Array(DROPS * 3);
  private next = 0;

  constructor() {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(DROPS * 3).fill(-9), 3));
    super(geometry, new PointsMaterial({ color: "#e9f1ee", size: 0.035, transparent: true, opacity: 0.8, depthWrite: false }));
    this.frustumCulled = false;
  }

  burst(x: number, z: number, strength: number) {
    const position = this.geometry.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < 6 + strength * 22; i++) {
      const drop = this.next++ % DROPS;
      const angle = Math.random() * Math.PI * 2;
      const out = Math.random() * 0.9 * strength;
      position.setXYZ(drop, x + Math.cos(angle) * 0.04, 0.01, z + Math.sin(angle) * 0.04);
      this.speed.set([Math.cos(angle) * out, (0.8 + Math.random() * 1.9) * strength, Math.sin(angle) * out], drop * 3);
    }
  }

  update(delta: number) {
    const position = this.geometry.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < DROPS; i++) {
      if (position.getY(i) < -0.5) continue;
      this.speed[i * 3 + 1] -= 9.8 * delta;
      const y = position.getY(i) + this.speed[i * 3 + 1] * delta;
      position.setXYZ(
        i,
        position.getX(i) + this.speed[i * 3] * delta,
        y < 0 ? -9 : y,
        position.getZ(i) + this.speed[i * 3 + 2] * delta,
      );
    }
    position.needsUpdate = true;
  }
}

/** Mark on the water where the cast will fall. */
export function createAimMark() {
  const mark = new Mesh(
    new RingGeometry(0.3, 0.38, 48),
    new MeshBasicMaterial({ transparent: true, opacity: 0.9, side: DoubleSide, depthWrite: false }),
  );
  mark.rotation.x = -Math.PI / 2;
  mark.position.y = 0.03;
  mark.visible = false;
  return mark;
}
