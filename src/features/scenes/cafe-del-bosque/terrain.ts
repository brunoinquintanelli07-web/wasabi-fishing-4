import {
  Color,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
} from "three";
import { fbm, noise, smoothstep } from "@/components/three/noise";
import { bake } from "@/components/three/textures";
import { CELLAR, groundHeight, insideBuilding, shoreDistance } from "./layout";

/** The ground sinks where the pastry shop and its stairs are, so as not to cross them. */
const isDugOut = (x: number, z: number) =>
  x > CELLAR.room.left - 1 && x < CELLAR.room.right + 1 && z > CELLAR.room.back - 1 && z < CELLAR.stairs.top;

const SIZE = 150;
const SEGMENTS = 190;

/** Banks and pond bed: mud by the water, grass and fallen leaves further up. */
export function createTerrain(): Mesh {
  const geometry = new PlaneGeometry(SIZE, SIZE, SEGMENTS, SEGMENTS);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0, 8);

  const position = geometry.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  const mud = new Color("#4b4029");
  const grass = new Color("#66753a");
  const litter = new Color("#806540");
  const color = new Color();

  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const shore = shoreDistance(x, z);
    position.setY(i, isDugOut(x, z) ? CELLAR.floor - 1.5 : insideBuilding(x, z, -0.6) ? -1.5 : groundHeight(x, z));
    color.copy(mud).lerp(grass, smoothstep(0.1, 1.6, shore));
    color.lerp(
      litter,
      smoothstep(0.42, 0.66, fbm(x * 0.35, z * 0.35, 3)) * 0.75 +
        smoothstep(8, 20, shore) * 0.25,
    );
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const textures = bake(
    512,
    512,
    (u, v) => {
      const blades = noise(u * 170, v * 150, 170, 150);
      const clumps = fbm(u * 14, v * 14, 4, 14, 14);
      const leaf = smoothstep(0.76, 0.8, noise(u * 62, v * 58, 62, 58));
      const value = (0.42 + blades * 0.34 + clumps * 0.42) * 255;
      return [
        value * (1 + leaf * 0.5),
        value * (1 + leaf * 0.22),
        value * (0.9 - leaf * 0.1),
        clumps * 0.5 + blades * 0.3 + leaf * 0.2,
      ];
    },
    { srgb: false },
  );
  for (const texture of [textures.map, textures.bumpMap]) {
    texture.repeat.set(SIZE / 3.5, SIZE / 3.5);
  }

  const mesh = new Mesh(
    geometry,
    new MeshStandardMaterial({
      ...textures,
      bumpScale: 3,
      vertexColors: true,
      roughness: 1,
    }),
  );
  mesh.receiveShadow = true;
  return mesh;
}
