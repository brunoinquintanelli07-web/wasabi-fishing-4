import { CircleGeometry, Group, Mesh, MeshStandardMaterial, Vector3, DoubleSide } from "three";
import { GeometryBatch } from "@/components/three/GeometryBatch";
import { createRandom } from "@/components/three/noise";
import { FISHING_SPOTS } from "./layout";
import type { Materials } from "./materials";

/** What tells each fishing spot apart: lily pads, a sunken tree, reeds and rocks. */
export function createFishingSpots(materials: Materials): Group {
  const group = new Group();
  const random = createRandom(640);
  const wood = new GeometryBatch();
  const plants = new GeometryBatch();
  const [lilies, trunk, reeds, deep] = FISHING_SPOTS;
  const at = (spot: { x: number; z: number }, x: number, y: number, z: number) => new Vector3(spot.x + x, y, spot.z + z);
  const around = (radius: number) => {
    const angle = random.range(0, Math.PI * 2);
    const distance = Math.sqrt(random.next()) * radius;
    return [Math.cos(angle) * distance, Math.sin(angle) * distance] as const;
  };

  // Los Camalotes: pads with a notch and lilac flowers
  for (let i = 0; i < 95; i++) {
    const [x, z] = around(lilies.radius * 0.95);
    const radius = random.range(0.1, 0.24);
    const start = random.range(0, Math.PI * 2);
    plants.add(new CircleGeometry(radius, 20, start, Math.PI * 1.86), {
      position: [lilies.x + x, 0.012 + i * 0.0001, lilies.z + z],
      rotation: [-Math.PI / 2 + random.range(-0.05, 0.05), random.range(-0.05, 0.05), 0],
      color: ["#5f7d2f", "#6f8b38", "#4e6b2a", "#83963f"][i % 4],
    });
    if (i % 9 !== 0) continue;
    for (let petal = 0; petal < 9; petal++) {
      const turn = (petal / 9) * Math.PI * 2;
      const lean = petal % 2 ? 0.05 : 0.075;
      const base = at(lilies, x, 0.03, z);
      const tip = base.clone().add(new Vector3(Math.cos(turn) * lean, 0.09, Math.sin(turn) * lean));
      plants.tube([base, base.clone().lerp(tip, 0.6).setY(0.07), tip], 0.016, 0.004, 5, petal % 2 ? "#b79be0" : "#d8c5f0");
    }
    const middle = at(lilies, x, 0.05, z);
    plants.tube([middle, middle.clone().setY(0.085)], 0.014, 0.018, 8, "#f0c545", { capped: true });
  }

  // El Tronco Hundido: a fallen tree that comes out of the water
  const spine = [at(trunk, 2.9, -0.5, -1.2), at(trunk, 1.5, 0.08, -0.6), at(trunk, 0, 0.3, 0), at(trunk, -1.3, 0.5, 0.35), at(trunk, -2.2, 0.82, 0.5)];
  wood.tube(spine, 0.34, 0.15, 12, "#5a4a39", { capped: true });
  for (const [from, to, radius] of [
    [2, [-0.4, 1.35, -0.9], 0.1], [3, [-1.1, 1.5, 1.2], 0.09], [3, [-2, 1.7, -0.5], 0.07], [1, [1.9, 1, 0.7], 0.09], [4, [-3, 1.5, 0.9], 0.07],
  ] as const) {
    const end = at(trunk, ...(to as [number, number, number]));
    const middle = spine[from].clone().lerp(end, 0.55).add(new Vector3(0, 0.12, 0.1));
    wood.tube([spine[from], middle, end], radius, radius * 0.28, 7, "#64533f", { capped: true });
    wood.tube([middle, middle.clone().add(new Vector3(random.range(-0.5, 0.5), 0.45, random.range(-0.4, 0.4)))], radius * 0.4, 0.012, 5, "#64533f");
  }

  // El Juncal: bulrushes with brown heads
  for (let i = 0; i < 210; i++) {
    const [x, z] = around(reeds.radius * 0.92);
    if (Math.hypot(x, z) < 0.8) continue;
    const height = random.range(0.7, 1.75);
    const [leanX, leanZ] = [random.range(-0.16, 0.16), random.range(-0.16, 0.16)];
    const base = at(reeds, x, -0.4, z);
    const top = at(reeds, x + leanX, height, z + leanZ);
    const tone = ["#6d7d38", "#7f8c42", "#5b6c30", "#938c4c"][i % 4];
    plants.tube([base, base.clone().lerp(top, 0.5), top], 0.014, 0.005, 5, tone);
    if (i % 4 === 0) {
      const head = base.clone().lerp(top, 0.93);
      plants.tube([head, head.clone().setY(head.y + 0.2)], 0.026, 0.024, 8, "#5a3a22", { capped: true });
    }
  }

  // El Pozo: dark rocks around the deepest water
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2 + 0.3;
    if (Math.sin(angle) < -0.35) continue;
    const radius = deep.radius * random.range(0.86, 1.02);
    const size = random.range(0.35, 0.75);
    const middle = at(deep, Math.cos(angle) * radius, -0.12, Math.sin(angle) * radius);
    for (let k = 0; k < 4; k++) {
      const [dx, dz] = around(size * 0.45);
      const top = middle.clone().add(new Vector3(dx, size * random.range(0.35, 0.8), dz));
      plants.tube(
        [middle.clone().add(new Vector3(dx, -0.4, dz)), middle.clone().add(new Vector3(dx, size * 0.12, dz)), top],
        size * random.range(0.5, 0.75), size * 0.16, 7, ["#5b5a50", "#6a685c", "#4d4d45"][k % 3], { capped: true },
      );
    }
  }

  const leaf = new MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: DoubleSide });
  group.add(new Mesh(plants.build(), leaf), new Mesh(wood.build(), materials.bark));
  for (const mesh of group.children) mesh.castShadow = mesh.receiveShadow = true;
  return group;
}
