import {
  CanvasTexture,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from "three";
import { createRandom, fbm, noise, smoothstep } from "./noise";

/** RGB in 0..255, plus a height in 0..1 for the bump map. */
type Sample = [r: number, g: number, b: number, height: number];

function finish<T extends Texture>(texture: T, repeat: boolean, srgb: boolean) {
  if (repeat) texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** Bakes a colour map and its bump map from one function of (u, v). */
export function bake(
  width: number,
  height: number,
  sample: (u: number, v: number) => Sample,
  { repeat = true, srgb = true } = {},
) {
  const color = new Uint8Array(width * height * 4);
  const bump = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b, h] = sample(x / width, y / height);
      const i = (y * width + x) * 4;
      color[i] = Math.min(255, Math.max(0, r));
      color[i + 1] = Math.min(255, Math.max(0, g));
      color[i + 2] = Math.min(255, Math.max(0, b));
      const level = Math.min(255, Math.max(0, h * 255));
      bump[i] = bump[i + 1] = bump[i + 2] = level;
      color[i + 3] = bump[i + 3] = 255;
    }
  }
  return {
    map: finish(new DataTexture(color, width, height), repeat, srgb),
    bumpMap: finish(new DataTexture(bump, width, height), repeat, false),
  };
}

/**
 * Weathered wood grain, 1 m wide by 4 m long. Nearly neutral, so that the vertex
 * colour of each board sets its tone.
 */
export function createWoodTexture() {
  const random = createRandom(7);
  const knots = Array.from({ length: 9 }, () => ({
    u: random.next(),
    v: random.next(),
    size: random.range(0.012, 0.028),
  }));

  const textures = bake(
    512,
    1024,
    (u, v) => {
      let ring = 0;
      let bend = 0;
      for (const knot of knots) {
        const du = (((u - knot.u + 1.5) % 1) - 0.5) / knot.size;
        const dv = ((((v - knot.v + 1.5) % 1) - 0.5) * 4) / (knot.size * 2.2);
        const distance = Math.sqrt(du * du + dv * dv);
        if (distance < 5) {
          ring = Math.max(ring, 1 - smoothstep(0.5, 1.3, distance));
          bend += Math.exp(-distance * 0.8) * Math.sign(du) * 0.02;
        }
      }
      const warped = u + bend + (noise(u * 6, v * 4, 6, 4) - 0.5) * 0.03;
      const grain = fbm(warped * 48, v * 5, 3, 48, 5);
      const fibre = noise(warped * 200, v * 14, 200, 14);
      const stain = fbm(u * 4, v * 6, 3, 4, 6);
      const crackNoise = noise(warped * 22, v * 3, 22, 3);
      const crack =
        1 - smoothstep(0, 0.035, Math.abs(crackNoise - 0.5)) * 1;
      const cracked = crack * smoothstep(0.45, 0.7, noise(u * 9, v * 7, 9, 7));
      const light =
        0.5 +
        grain * 0.42 +
        fibre * 0.14 +
        (stain - 0.5) * 0.35 -
        ring * 0.4 -
        cracked * 0.45;
      const value = light * 255;
      return [
        value,
        value * 0.985,
        value * 0.96,
        0.35 + grain * 0.4 + fibre * 0.2 - cracked * 0.6 - ring * 0.2,
      ];
    },
    { srgb: false },
  );
  // UVs are in metres and the texture covers 1 x 4 m.
  textures.map.repeat.set(1, 0.25);
  textures.bumpMap.repeat.set(1, 0.25);
  return textures;
}

/** Concrete or cement, 2 x 2 m. */
export function createConcreteTexture() {
  const textures = bake(
    256,
    256,
    (u, v) => {
      const stain = fbm(u * 3, v * 3, 4, 3, 3);
      const grit = noise(u * 128, v * 128, 128, 128);
      const drip = noise(u * 24, v * 2, 24, 2);
      const value = (0.62 + stain * 0.4 + grit * 0.12 - drip * 0.14) * 255;
      return [value, value * 0.985, value * 0.96, stain * 0.5 + grit * 0.5];
    },
    { srgb: false },
  );
  textures.map.repeat.set(0.5, 0.5);
  textures.bumpMap.repeat.set(0.5, 0.5);
  return textures;
}

export function createCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D is not available");
  return { canvas, context };
}

export function canvasTexture(canvas: HTMLCanvasElement) {
  return finish(new CanvasTexture(canvas), false, true);
}

/**
 * Turns a drawing with transparent areas into a texture. Transparent pixels get
 * the average colour, otherwise mipmaps would add a dark outline.
 */
function cutoutTexture(
  context: CanvasRenderingContext2D,
  size: number,
  average: [number, number, number],
) {
  const { data } = context.getImageData(0, 0, size, size);
  const flipped = new Uint8Array(data.length);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const from = (y * size + x) * 4;
      const to = ((size - 1 - y) * size + x) * 4;
      const visible = data[from + 3] > 40;
      for (let c = 0; c < 3; c++) {
        flipped[to + c] = visible ? data[from + c] : average[c];
      }
      flipped[to + 3] = data[from + 3];
    }
  }
  return finish(new DataTexture(flipped, size, size), false, true);
}

/** A twig full of leaves, used on every tree and bush. */
export function createLeafTexture() {
  const size = 512;
  const { context } = createCanvas(size, size);
  const random = createRandom(21);
  const centre = size / 2;

  for (let i = 0; i < 85; i++) {
    const angle = random.range(0, Math.PI * 2);
    const distance = Math.sqrt(random.next()) * size * 0.41;
    const x = centre + Math.cos(angle) * distance;
    const y = centre + Math.sin(angle) * distance;
    const length = random.range(44, 78);
    const width = length * random.range(0.2, 0.28);
    const light = random.range(0.62, 1);

    context.save();
    context.translate(x, y);
    context.rotate(angle + random.range(-1.1, 1.1));
    context.fillStyle = `rgb(${215 * light}, ${235 * light}, ${165 * light})`;
    context.beginPath();
    context.moveTo(-length / 2, 0);
    context.quadraticCurveTo(0, -width * 1.5, length / 2, 0);
    context.quadraticCurveTo(0, width * 1.5, -length / 2, 0);
    context.fill();
    context.strokeStyle = `rgba(90, 105, 50, ${0.35 * light})`;
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(-length / 2, 0);
    context.lineTo(length / 2, 0);
    context.stroke();
    context.restore();
  }
  return cutoutTexture(context, size, [175, 192, 132]);
}

/** A tuft of grass blades growing from the bottom edge. */
export function createGrassTexture() {
  const size = 256;
  const { context } = createCanvas(size, size);
  const random = createRandom(33);

  for (let i = 0; i < 34; i++) {
    const x = random.range(size * 0.2, size * 0.8);
    const height = random.range(size * 0.4, size * 0.96);
    const lean = (x / size - 0.5) * random.range(40, 170);
    const width = random.range(3, 7);
    const light = random.range(0.55, 1);
    const gradient = context.createLinearGradient(0, size, 0, size - height);
    gradient.addColorStop(0, `rgb(${95 * light}, ${105 * light}, ${60 * light})`);
    gradient.addColorStop(1, `rgb(${220 * light}, ${230 * light}, ${140 * light})`);
    context.fillStyle = gradient;
    context.beginPath();
    context.moveTo(x - width, size);
    context.quadraticCurveTo(x, size - height * 0.6, x + lean, size - height);
    context.quadraticCurveTo(x + width, size - height * 0.5, x + width, size);
    context.fill();
  }
  return cutoutTexture(context, size, [150, 160, 95]);
}
