import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Points,
  PointsMaterial,
  RingGeometry,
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
