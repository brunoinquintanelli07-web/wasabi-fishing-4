import {
  Box3,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  Vector3,
  type ColorRepresentation,
  type Material,
  type Texture,
} from "three";
import { GeometryBatch } from "@/components/three/GeometryBatch";
import type { Lamp, LampLighting } from "@/components/three/lamps";
import type { Random } from "@/components/three/noise";
import { canvasTexture, createCanvas } from "@/components/three/textures";

type Triple = [number, number, number];

/** Materials of every interior. All of them are lit by its lamps. */
export function createKitMaterials(
  lighting: LampLighting,
  wood: { map: Texture; bumpMap: Texture },
  environment: Texture,
) {
  const lit = <T extends MeshStandardMaterial>(material: T) => {
    material.envMap = environment;
    return lighting.light(material);
  };
  return {
    lit,
    wood: lit(new MeshStandardMaterial({ ...wood, bumpScale: 1.8, vertexColors: true, roughness: 0.72 })),
    paint: lit(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })),
    /** Glazed or varnished things: tiles, bottles, plastic. */
    gloss: lit(new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.2 })),
    metal: lit(new MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.85 })),
    skin: lit(new MeshStandardMaterial({ vertexColors: true, roughness: 0.68 })),
    glow: new MeshBasicMaterial({ vertexColors: true }),
  };
}

export type KitMaterials = ReturnType<typeof createKitMaterials>;
const SURFACES = ["wood", "paint", "gloss", "metal", "glow"] as const;

/** Collects the pieces of one establishment: a single mesh per material. */
export class Pieces {
  readonly wood = new GeometryBatch();
  readonly paint = new GeometryBatch();
  readonly gloss = new GeometryBatch();
  readonly metal = new GeometryBatch();
  readonly glow = new GeometryBatch();
  readonly random: Random;

  constructor(random: Random) {
    this.random = random;
  }

  /** A board. Its grain follows the longest side. */
  board(size: Triple, position: Triple, color: ColorRepresentation, rotation?: Triple) {
    const longest = size.indexOf(Math.max(...size));
    this.wood.box({
      size, position, rotation, color, grain: (["x", "y", "z"] as const)[longest],
      uvOffset: [this.random.next(), this.random.next() * 4],
    });
  }

  /** A log between two points. */
  log(from: Triple, to: Triple, radius: number, color: ColorRepresentation, sides = 10) {
    this.wood.tube([new Vector3(...from), new Vector3(...to)], radius, radius, sides, color, {
      capped: true, uvOffset: this.random.next(),
    });
  }

  /** Upright cylinder or cone, standing on `position`. */
  can(
    surface: (typeof SURFACES)[number], position: Triple, height: number,
    bottom: number, top: number, color: ColorRepresentation, sides = 20,
  ) {
    const base = new Vector3(...position);
    this[surface].tube([base, base.clone().setY(base.y + height)], bottom, top, sides, color, { capped: true });
  }

  ball(surface: (typeof SURFACES)[number], position: Triple, radius: number | Triple, color: ColorRepresentation) {
    this[surface].add(new SphereGeometry(1, 20, 14), {
      position, scale: typeof radius === "number" ? [radius, radius, radius] : radius, color,
    });
  }

  /** Hanging lamp with a metal shade. Returns where its light comes from. */
  pendant(position: Triple, ceiling: number, shade: ColorRepresentation, light: ColorRepresentation = "#ffc27a"): Vector3 {
    const [x, y, z] = position;
    this.paint.tube([new Vector3(x, y + 0.1, z), new Vector3(x, ceiling, z)], 0.006, 0.006, 6, "#17120e");
    this.metal.tube([new Vector3(x, y + 0.02, z), new Vector3(x, y + 0.17, z)], 0.19, 0.045, 22, shade);
    this.metal.tube([new Vector3(x, y + 0.17, z), new Vector3(x, y + 0.021, z)], 0.04, 0.185, 22, "#e8d3ae");
    this.ball("glow", [x, y + 0.045, z], 0.048, new Color(light).multiplyScalar(2.4));
    return new Vector3(x, y - 0.12, z);
  }

  finish(root: Group, materials: KitMaterials) {
    for (const surface of SURFACES) {
      if (!this[surface].isEmpty) root.add(new Mesh(this[surface].build(), materials[surface]));
    }
  }
}

export interface LocalLamp {
  position: Vector3;
  color: string;
  intensity: number;
  reach: number;
}

/** An establishment built around its own origin, ready to be placed. */
export interface VenueModel {
  root: Group;
  /** Lights that it brings. The scene adds them to its lighting. */
  lamps: LocalLamp[];
  update?: (time: number, delta: number) => void;
  /** The lamps once in the scene, for the establishments that move them. */
  onLit?: (lamps: Lamp[]) => void;
}

/** Puts an establishment in a scene and lights it. */
export function installVenue(
  venue: VenueModel, lighting: LampLighting, room: Box3,
  { x, y, z, flipped }: { x: number; y: number; z: number; flipped?: boolean },
) {
  const { root } = venue;
  root.position.set(x, y, z);
  if (flipped) root.rotation.y = Math.PI;
  root.updateMatrixWorld(true);
  const lamps = venue.lamps.map(({ position, color, intensity, reach }) =>
    lighting.add({ position: root.localToWorld(position.clone()), color: new Color(color), intensity, reach, room }),
  );
  venue.onLit?.(lamps);
  return root;
}

/** The two typefaces of the game, for canvases. */
export function gameFont(kind: "display" | "body") {
  const name = getComputedStyle(document.documentElement).getPropertyValue(`--font-${kind}`);
  return name || "sans-serif";
}

/** Flat drawing on a plane. `draw` gets a canvas of 200 pixels per metre. */
export function picture(
  width: number, height: number,
  draw: (context: CanvasRenderingContext2D, width: number, height: number) => void,
  material: (map: Texture) => Material,
  density = 200,
) {
  const { canvas, context } = createCanvas(Math.round(width * density), Math.round(height * density));
  draw(context, canvas.width, canvas.height);
  return new Mesh(new PlaneGeometry(width, height), material(canvasTexture(canvas)));
}

interface SignOptions {
  text: string;
  width: number;
  height: number;
  board: string;
  ink: string;
}

/** Hand-painted wooden sign. */
export function createSign(materials: KitMaterials, { text, width, height, board, ink }: SignOptions) {
  return picture(width, height, (context, w, h) => {
    context.fillStyle = board;
    context.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += h / 4) {
      context.fillStyle = `rgb(0 0 0 / ${6 + ((y * 7) % 9)}%)`;
      context.fillRect(0, y, w, h / 4 - 2);
      context.fillStyle = "rgb(0 0 0 / 35%)";
      context.fillRect(0, y - 1, w, 2);
    }
    context.strokeStyle = ink;
    context.lineWidth = h * 0.035;
    context.strokeRect(h * 0.09, h * 0.09, w - h * 0.18, h * 0.82);
    context.fillStyle = ink;
    context.textAlign = "center";
    context.textBaseline = "middle";
    let size = h * 0.52;
    do {
      context.font = `400 ${size}px ${gameFont("display")}`;
      size *= 0.95;
    } while (context.measureText(text).width > w * 0.86);
    context.fillText(text, w / 2, h * 0.52);
  }, (map) => materials.lit(new MeshStandardMaterial({ map, roughness: 0.8 })), 260);
}

/** Letters of light tube, with their halo. */
export function createNeon(text: string, width: number, height: number, color: string) {
  return picture(width, height, (context, w, h) => {
    context.textAlign = "center";
    context.textBaseline = "middle";
    let size = h * 0.6;
    do {
      context.font = `400 ${size}px ${gameFont("display")}`;
      size *= 0.95;
    } while (context.measureText(text).width > w * 0.84);
    context.lineJoin = "round";
    context.shadowColor = color;
    context.strokeStyle = color;
    for (const [blur, line] of [[h * 0.22, size * 0.09], [h * 0.1, size * 0.07]]) {
      context.shadowBlur = blur;
      context.lineWidth = line;
      context.strokeText(text, w / 2, h / 2);
    }
    context.shadowBlur = 0;
    context.strokeStyle = "#fff";
    context.lineWidth = size * 0.028;
    context.strokeText(text, w / 2, h / 2);
  }, (map) => new MeshBasicMaterial({ map, transparent: true, depthWrite: false, color: new Color(1.5, 1.5, 1.5) }), 260);
}
