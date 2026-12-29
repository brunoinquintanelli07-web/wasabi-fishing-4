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
  SplineCurve,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";

type Profile = [radius: number, y: number][];

function lathe(profile: Profile, material: MeshStandardMaterial) {
  const curve = new SplineCurve(profile.map(([x, y]) => new Vector2(x, y)));
  const outline = curve.getPoints(profile.length * 4).map(({ x, y }) => new Vector2(Math.max(0, x), y));
  return new Mesh(new LatheGeometry(outline, 36), material);
}

/** From the bottom up: colour, shape and light of each piece. The waterline is at zero. */
const FLOATS: Record<string, { color: string; profile: Profile; glow?: boolean }[]> = {
  redonda: [
    { color: "#f3efe4", profile: [[0, -0.05], [0.006, -0.048], [0.02, -0.03], [0.029, -0.008], [0.031, 0.004]] },
    { color: "#e2402f", profile: [[0.031, 0.004], [0.028, 0.02], [0.017, 0.036], [0.005, 0.044], [0.0035, 0.05]] },
    { color: "#ffb02e", profile: [[0.0035, 0.05], [0.0032, 0.115], [0, 0.116]] },
  ],
  pluma: [
    { color: "#1f2f2a", profile: [[0, -0.09], [0.003, -0.088], [0.009, -0.05], [0.012, -0.01]] },
    { color: "#f3efe4", profile: [[0.012, -0.01], [0.0115, 0.03], [0.009, 0.05]] },
    { color: "#f28a2e", profile: [[0.009, 0.05], [0.005, 0.1], [0.004, 0.165], [0, 0.167]] },
  ],
  plomada: [
    { color: "#6d7678", profile: [[0, -0.075], [0.012, -0.074], [0.014, -0.05], [0.006, -0.046]] },
    { color: "#2f5a8c", profile: [[0.006, -0.046], [0.026, -0.026], [0.035, 0]] },
    { color: "#f3efe4", profile: [[0.035, 0], [0.034, 0.012], [0.028, 0.026]] },
    { color: "#e2402f", profile: [[0.028, 0.026], [0.012, 0.042], [0.0045, 0.05], [0.004, 0.1], [0, 0.101]] },
  ],
  luminosa: [
    { color: "#1f2f2a", profile: [[0, -0.055], [0.008, -0.052], [0.023, -0.03], [0.03, -0.004]] },
    { color: "#c6f03a", glow: true, profile: [[0.03, -0.004], [0.031, 0.012], [0.024, 0.034], [0.009, 0.046]] },
    { color: "#c6f03a", glow: true, profile: [[0.005, 0.046], [0.005, 0.12], [0, 0.122]] },
  ],
  sonora: [
    { color: "#43298a", profile: [[0, -0.062], [0.012, -0.06], [0.026, -0.04], [0.031, -0.008]] },
    { color: "#ffcf4a", profile: [[0.031, -0.008], [0.033, 0], [0.031, 0.008]] },
    { color: "#7b4fd0", profile: [[0.031, 0.008], [0.027, 0.032], [0.014, 0.05], [0.005, 0.054]] },
    { color: "#ffcf4a", profile: [[0.0045, 0.054], [0.004, 0.11], [0.0035, 0.112]] },
    { color: "#ff6b4a", profile: [[0, 0.106], [0.0075, 0.112], [0.0075, 0.12], [0, 0.126]] },
  ],
};

/** Its origin is at the waterline. */
export function createFloat(id: string): Group {
  const float = new Group();
  for (const { color, profile, glow } of FLOATS[id] ?? FLOATS.redonda) {
    const light = glow ? { emissive: color, emissiveIntensity: 0.55 } : {};
    float.add(lathe(profile, new MeshStandardMaterial({ color, roughness: 0.35, ...light })));
  }
  float.scale.setScalar(1.5);
  return float;
}

/** A small orange fish with a lip. */
function addMinnow(lure: Group) {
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
}

function addPart(lure: Group, geometry: BufferGeometry, material: MeshStandardMaterial, position: [number, number, number], scale: [number, number, number] = [1, 1, 1]) {
  const part = new Mesh(geometry, material);
  part.position.set(...position);
  part.scale.set(...scale);
  lure.add(part);
  return part;
}

/** A golden blade that turns around a wire, with red beads. */
function addSpinner(lure: Group, steel: MeshStandardMaterial) {
  const gold = new MeshStandardMaterial({ color: "#f0c04a", roughness: 0.18, metalness: 0.95, side: DoubleSide });
  const red = new MeshStandardMaterial({ color: "#e2402f", roughness: 0.3 });
  const wire = addPart(lure, new CylinderGeometry(0.0008, 0.0008, 0.07, 6), steel, [0, 0, -0.035]);
  wire.rotation.x = Math.PI / 2;
  const blade = addPart(lure, new SphereGeometry(1, 24, 12, 0, Math.PI), gold, [0, 0.008, -0.026], [0.0095, 0.018, 0.004]);
  blade.rotation.set(-1.15, 0, 0);
  for (const z of [-0.036, -0.044, -0.052]) addPart(lure, new SphereGeometry(0.0048, 14, 10), z === -0.044 ? gold : red, [0, 0, z]);
}

/** A green frog that swims on the surface, legs behind. */
function addFrog(lure: Group) {
  const green = new MeshPhysicalMaterial({ color: "#5f9a34", roughness: 0.3, clearcoat: 0.8 });
  const cream = new MeshStandardMaterial({ color: "#f2e6b0", roughness: 0.4 });
  const black = new MeshStandardMaterial({ color: "#0e1512", roughness: 0.2 });
  const ball = new SphereGeometry(1, 24, 16);
  addPart(lure, ball, green, [0, 0.002, -0.026], [0.015, 0.01, 0.026]);
  addPart(lure, ball, cream, [0, -0.003, -0.026], [0.0135, 0.0085, 0.0245]);
  for (const x of [-1, 1]) {
    addPart(lure, ball, green, [x * 0.0075, 0.0105, -0.013], [0.0042, 0.0042, 0.0042]);
    addPart(lure, ball, black, [x * 0.0098, 0.0115, -0.0115], [0.0024, 0.0024, 0.0024]);
    addPart(lure, ball, green, [x * 0.015, -0.001, -0.049], [0.0042, 0.004, 0.013]).rotation.y = x * -0.7;
    addPart(lure, ball, green, [x * 0.014, -0.002, -0.068], [0.003, 0.0026, 0.014]).rotation.y = x * 0.5;
    addPart(lure, ball, cream, [x * 0.0095, -0.002, -0.083], [0.006, 0.0014, 0.006]);
  }
}

/** A painted lead head with a skirt of threads. */
function addJig(lure: Group) {
  const lead = new MeshPhysicalMaterial({ color: "#3c4a8c", roughness: 0.3, clearcoat: 0.9 });
  const white = new MeshStandardMaterial({ color: "#ffe672", roughness: 0.3 });
  const black = new MeshStandardMaterial({ color: "#0e1512", roughness: 0.2 });
  addPart(lure, new SphereGeometry(1, 24, 16), lead, [0, 0, -0.012], [0.0105, 0.012, 0.013]);
  for (const x of [-1, 1]) {
    addPart(lure, new SphereGeometry(0.0036, 14, 10), white, [x * 0.0085, 0.003, -0.008]);
    addPart(lure, new SphereGeometry(0.002, 12, 8), black, [x * 0.0112, 0.003, -0.007]);
  }
  const threads = ["#e2402f", "#3c4a8c", "#f3efe4"].map((color) => new MeshStandardMaterial({ color, roughness: 0.7 }));
  const thread = new CylinderGeometry(0.0007, 0.0014, 0.055, 5);
  for (let i = 0; i < 21; i++) {
    const angle = (i / 21) * Math.PI * 2;
    const strand = addPart(lure, thread, threads[i % 3], [Math.cos(angle) * 0.009, Math.sin(angle) * 0.009, -0.048]);
    strand.rotation.set(Math.PI / 2 + Math.sin(angle) * 0.16, 0, -Math.cos(angle) * 0.16);
  }
}

/** What each lure looks like, and how far behind its nose the hooks hang. */
const LURES: Record<string, { add: (lure: Group, steel: MeshStandardMaterial) => void; hooks: [y: number, z: number][] }> = {
  senuelo: { add: addMinnow, hooks: [[-0.012, -0.034], [-0.006, -0.078]] },
  cucharita: { add: addSpinner, hooks: [[0, -0.07]] },
  ranita: { add: addFrog, hooks: [[-0.009, -0.04]] },
  jig: { add: addJig, hooks: [[-0.004, -0.05]] },
};

/** Its origin is the nose, where the line is tied, and it looks towards +z. */
export function createLure(id: string): Group {
  const lure = new Group();
  const { add, hooks } = LURES[id] ?? LURES.senuelo;
  const steel = new MeshStandardMaterial({ color: "#aab4b8", roughness: 0.3, metalness: 0.9 });
  add(lure, steel);
  const bend = new TorusGeometry(0.0055, 0.0008, 6, 14, Math.PI * 1.1);
  const shank = new CylinderGeometry(0.0008, 0.0008, 0.013, 6);
  for (const [y, z] of hooks) {
    const treble = new Group();
    treble.position.set(0, y, z);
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
const WHITE = new Color("#f4f6ee");

/** Fishing line that sags when it carries no tension. */
export class FishingLine extends Line<BufferGeometry, LineBasicMaterial> {
  constructor() {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(POINTS * 3), 3));
    super(geometry, new LineBasicMaterial({ color: "#f4f6ee", transparent: true, opacity: 0.75 }));
    this.frustumCulled = false;
  }

  setColor(color: string) {
    // Lighter than the spool: a single thread lets the light through.
    this.material.color.set(color).lerp(WHITE, 0.45);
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
