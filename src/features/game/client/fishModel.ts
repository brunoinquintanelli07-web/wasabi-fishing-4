import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshPhysicalMaterial,
  SRGBColorSpace,
  CanvasTexture,
  type IUniform,
} from "three";

const COLUMNS = 72;
const ROWS = 30;
/** Height over width of the drawings. */
const RATIO = 280 / 480;

async function loadDrawing(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = Math.round(1024 * RATIO);
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { canvas, context };
}

/**
 * Turns the drawing of a species into a solid fish: its body is inflated and the
 * fins stay flat. Length is 1, head towards -x. `prepare` may adapt the material.
 */
export async function createFish(
  src: string,
  time: IUniform<number>,
  prepare: (material: MeshPhysicalMaterial) => void = () => {},
): Promise<Mesh> {
  const { canvas, context } = await loadDrawing(src);
  const { width, height } = canvas;
  const { data } = context.getImageData(0, 0, width, height);
  // Fins are slightly transparent in the drawings, so opaque means body.
  const body = Array.from({ length: COLUMNS + 1 }, (_, i) => {
    const x = Math.min(width - 1, Math.round((i / COLUMNS) * width));
    let top = -1;
    let bottom = -1;
    for (let y = 0; y < height; y++) {
      if (data[(y * width + x) * 4 + 3] < 252) continue;
      if (top < 0) top = y;
      bottom = y;
    }
    return { centre: (top + bottom) / 2 / height, half: Math.max(1, bottom - top) / 2 / height };
  });

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (const side of [1, -1]) {
    const base = positions.length / 3;
    for (let i = 0; i <= COLUMNS; i++) {
      const u = i / COLUMNS;
      // The tail fin is opaque too: flatten everything behind the body.
      const thickness = Math.max(0, Math.min(1, (0.8 - u) / 0.45)) ** 0.7;
      const { centre, half } = body[i];
      for (let j = 0; j <= ROWS; j++) {
        const w = j / ROWS;
        const offset = (w - centre) / half;
        const swell = Math.sqrt(Math.max(0, 1 - offset * offset));
        positions.push(u - 0.5, (0.5 - w) * RATIO, side * (0.001 + swell * thickness * half * RATIO * 0.52));
        uvs.push(u, 1 - w);
        if (i === COLUMNS || j === ROWS) continue;
        const a = base + i * (ROWS + 1) + j;
        const b = a + ROWS + 1;
        if (side > 0) indices.push(a, a + 1, b, b, a + 1, b + 1);
        else indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const material = new MeshPhysicalMaterial({
    map,
    alphaTest: 0.5,
    side: DoubleSide,
    roughness: 0.34,
    clearcoat: 0.8,
    clearcoatRoughness: 0.2,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.time = time;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float time;")
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        float back = max(0.0, position.x + 0.25);
        transformed.z += sin(time * 9.0 - position.x * 5.0) * back * back * 0.22;`,
      );
  };
  prepare(material);
  const mesh = new Mesh(geometry, material);
  mesh.addEventListener("removed", () => {
    geometry.dispose();
    map.dispose();
    material.dispose();
  });
  return mesh;
}

/** Metres, from the weight. A one-kilogram fish measures about 45 cm. */
export const fishLength = (grams: number) => 0.45 * Math.cbrt(grams / 1000);
