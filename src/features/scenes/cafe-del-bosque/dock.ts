import { Mesh, Vector3 } from "three";
import { GeometryBatch } from "@/components/three/GeometryBatch";
import { createRandom } from "@/components/three/noise";
import { DOCK, OBSTACLES } from "./layout";
import type { Materials } from "./materials";

const PLANKS = ["#7f756c", "#6b625a", "#8f847a", "#5f5750", "#776c63", "#887c74"];
const LOGS = ["#6b5a4b", "#5b4b3f", "#786654"];
const BEAM = "#594a3f";

/** Log fence along the façade: x of each post, grouped by section. */
const RAILS = [
  [-7.75, -4.7],
  [-3.2, -1, 0.75],
  [2.15, 3.9, 5.1],
  [7.65, 9.3],
];

/** Dock, viewing platform and the log fence in front of the café. */
export function createDock(materials: Materials): Mesh {
  const random = createRandom(55);
  const batch = new GeometryBatch();
  const pick = (palette: string[]) =>
    palette[Math.floor(random.next() * palette.length)];

  const planks = (
    left: number,
    right: number,
    start: number,
    end: number,
    height: number,
  ) => {
    const count = Math.round((end - start) / 0.158);
    const step = (end - start) / count;
    for (let i = 0; i < count; i++) {
      const z = start + step * (i + 0.5);
      const overhang = random.range(0, 0.05);
      const y = height - 0.0225 + random.range(-0.004, 0.004);
      batch.box({
        size: [right - left + overhang, 0.045, step - random.range(0.008, 0.02)],
        position: [(left + right) / 2 + random.range(-0.015, 0.015), y, z],
        rotation: [random.range(-0.012, 0.012), random.range(-0.004, 0.004), 0],
        color: pick(PLANKS),
        grain: "x",
        uvOffset: [random.next(), random.next() * 4],
      });
      // Nail heads
      for (const x of [left + 0.12, right - 0.12]) {
        for (const dz of [-0.035, 0.035]) {
          batch.box({
            size: [0.009, 0.003, 0.009],
            position: [x + random.range(-0.01, 0.01), height + 0.003, z + dz],
            color: "#2c2725",
          });
        }
      }
    }
  };

  const post = (x: number, z: number, top: number, size: number) =>
    batch.box({
      size: [size, top + 1.6, size],
      position: [x, (top - 1.6) / 2, z],
      rotation: [0, random.range(-0.06, 0.06), 0],
      color: pick(LOGS),
      uvOffset: [random.next(), random.next() * 4],
    });

  // Walkway. It continues inside the right bay as its floor.
  planks(DOCK.left, DOCK.right, DOCK.start, DOCK.end, DOCK.height);
  planks(4.95, 7.6, -4.9, DOCK.start, DOCK.height - 0.02);
  for (const x of [DOCK.left + 0.08, DOCK.right - 0.08]) {
    batch.box({
      size: [0.1, 0.2, DOCK.end - DOCK.start],
      position: [x, DOCK.height - 0.15, (DOCK.start + DOCK.end) / 2],
      color: BEAM,
      grain: "z",
    });
    for (let z = 1.6; z < DOCK.end; z += 2.25) {
      post(x, z, DOCK.height - 0.05, 0.24);
    }
  }

  // Platform
  const { platform } = DOCK;
  planks(platform.left, platform.right, DOCK.end, platform.end, platform.height);
  const middleX = (platform.left + platform.right) / 2;
  const middleZ = (DOCK.end + platform.end) / 2;
  for (const z of [DOCK.end + 0.05, platform.end - 0.05]) {
    batch.box({
      size: [platform.right - platform.left, 0.22, 0.09],
      position: [middleX, platform.height - 0.155, z],
      color: BEAM,
      grain: "x",
    });
  }
  for (const x of [platform.left + 0.04, platform.right - 0.04]) {
    batch.box({
      size: [0.09, 0.22, platform.end - DOCK.end],
      position: [x, platform.height - 0.155, middleZ],
      color: BEAM,
      grain: "z",
    });
  }
  for (const x of [platform.left + 0.2, middleX, platform.right - 0.2]) {
    for (const z of [DOCK.end + 0.25, platform.end - 0.2]) {
      post(x, z, platform.height - 0.05, 0.3);
    }
  }

  // Tall posts where the walkway meets the café
  post(DOCK.left - 0.12, 0.95, 1.12, 0.26);
  post(DOCK.right + 0.14, 0.95, 1.12, 0.26);

  // Log fence
  for (const section of RAILS) {
    section.forEach((x, i) => {
      const points = [-1.2, 0.2, 0.74].map((y) => new Vector3(x, y, 1.05));
      batch.tube(points, 0.13, 0.12, 9, pick(LOGS), {
        capped: true,
        uvOffset: random.next(),
      });
      if (i === 0) return;
      const from = section[i - 1];
      const sag = random.range(-0.03, 0.02);
      const rail = [0, 0.5, 1].map(
        (t) =>
          new Vector3(
            from + (x - from) * t,
            0.52 + (t === 0.5 ? sag : 0),
            1.05,
          ),
      );
      batch.tube(rail, 0.085, 0.075, 9, pick(LOGS), {
        capped: true,
        uvOffset: random.next(),
      });
    });
  }

  // Tackle box and bucket on the platform. OBSTACLES keeps players off them.
  const floor = platform.height;
  const [box, bucket] = OBSTACLES;
  const turn: [number, number, number] = [0, -0.35, 0];
  batch.box({ size: [0.52, 0.26, 0.32], position: [box.x, floor + 0.13, box.z], rotation: turn, color: "#3f5a48", grain: "x" });
  batch.box({ size: [0.55, 0.06, 0.35], position: [box.x, floor + 0.29, box.z], rotation: turn, color: "#2f4537", grain: "x" });
  batch.box({ size: [0.16, 0.03, 0.03], position: [box.x, floor + 0.345, box.z], rotation: turn, color: "#1d1d1d" });
  const wall = [0, 0.28].map((y) => new Vector3(bucket.x, floor + y, bucket.z));
  batch.tube(wall, 0.12, 0.155, 18, "#8d979b");
  batch.tube([wall[1], wall[1].clone().setY(floor + 0.27)], 0.16, 0.16, 18, "#6f797d");
  batch.tube([wall[0], wall[0].clone().setY(floor + 0.24)], 0.12, 0.146, 18, "#26302c", { capped: true });

  // Picket fence on the right bank
  for (let x = 11.9; x < 19; x += 0.21) {
    batch.box({
      size: [0.14, 1.9 + random.range(-0.08, 0.08), 0.04],
      position: [x, 0.95, -2.4],
      rotation: [0, 0, random.range(-0.02, 0.02)],
      color: "#3c322c",
      uvOffset: [random.next(), random.next() * 4],
    });
  }

  const mesh = new Mesh(batch.build(), materials.wood);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
