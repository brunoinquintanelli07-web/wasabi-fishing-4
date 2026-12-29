import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from "three";
import { dance, Figure, type Look } from "@/components/three/figure";
import type { Lamp } from "@/components/three/lamps";
import { createRandom } from "@/components/three/noise";
import { createNeon, Pieces, type KitMaterials, type VenueModel } from "./kit";
import { CLUB } from "./plans";

const COLORS = ["#ff2f7d", "#21d4c6", "#ffb01f", "#7a4dff"].map((it) => new Color(it));
const BEAMS = 4;

/** All of them adults, dressed for a night out. */
const DANCERS: Look[] = [
  { build: "woman", skin: "#c98f6b", hair: "#2a1710", hairstyle: "long", top: "#d8345f", sleeves: "short", bottom: "#1b1c22", shoes: "#101012" },
  { build: "woman", skin: "#7d4d35", hair: "#120c0a", hairstyle: "bob", top: "#e8c04a", sleeves: "short", bottom: "#27324a", shoes: "#f0ebe0" },
  { build: "woman", skin: "#e3b592", hair: "#a5522a", hairstyle: "ponytail", top: "#1f8f86", sleeves: "long", bottom: "#17181d", shoes: "#8a2430" },
  { build: "woman", skin: "#b67a56", hair: "#d0a45c", hairstyle: "long", top: "#e9e4f2", sleeves: "short", bottom: "#4a2f73", shoes: "#17181d" },
];

export interface Music {
  /** Beats since the song began, and how strongly it sounds: 0 is silence. */
  beat: number;
  level: number;
}

const GRID = /* glsl */ `
  uniform float beat, level;
  uniform vec3 colors[4];
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
`;
const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

/** Dance floor with lights, a mirror ball, a booth and people dancing. */
export function createClub(materials: KitMaterials, ceiling: number, music: Music): VenueModel {
  const root = new Group();
  const random = createRandom(1212);
  const pieces = new Pieces(random);
  const { paint, gloss, metal, glow } = pieces;
  const uniforms = {
    beat: { value: 0 }, level: { value: 1 }, colors: { value: COLORS },
  };

  // Floor of light tiles
  const tiles = new Mesh(
    new PlaneGeometry(4.6, 5),
    new ShaderMaterial({
      uniforms, vertexShader: VERTEX,
      fragmentShader: /* glsl */ `${GRID}
        void main() {
          vec2 cell = vUv * vec2(9.0, 10.0);
          vec2 id = floor(cell), f = fract(cell);
          float step = floor(beat);
          float now = hash(id + step * 3.7), before = hash(id + (step - 1.0) * 3.7);
          float on = mix(smoothstep(0.45, 0.6, before), smoothstep(0.45, 0.6, now), smoothstep(0.0, 0.25, fract(beat)));
          int tone = int(mod(hash(id * 1.7 + floor(beat / 4.0)) * 17.0, 4.0));
          vec3 color = colors[tone];
          vec2 edge = smoothstep(0.0, 0.05, f) * smoothstep(0.0, 0.05, 1.0 - f);
          float glow = 0.55 + 0.45 * smoothstep(0.75, 0.1, length(f - 0.5));
          vec3 lit = color * (0.07 + on * (0.5 + 0.35 * level)) * glow;
          gl_FragColor = vec4(mix(vec3(0.01), lit, edge.x * edge.y), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  tiles.rotation.x = -Math.PI / 2;
  tiles.position.set(0, 0.022, -1);
  root.add(tiles);
  metal.box({ size: [4.76, 0.02, 5.16], position: [0, 0.008, -1], color: "#4a4f55" });

  // Dark walls: acoustic panels with a strip of light
  const wall = (size: [number, number, number], position: [number, number, number]) => paint.box({ size, position, color: "#2b2639" });
  wall([5.8, ceiling, 0.04], [0, ceiling / 2, -5.2]);
  wall([0.04, ceiling, 10.4], [-2.86, ceiling / 2, 0]);
  for (let i = 0; i < 13; i++) {
    for (const y of [0.75, 1.55, 2.35]) {
      paint.box({ size: [0.05, 0.7, 0.7], position: [-2.82, y, -4.7 + i * 0.79], color: (i + y * 10) % 2 < 1 ? "#3f3856" : "#4b4366" });
    }
  }
  for (const y of [0.32, 2.8]) glow.box({ size: [0.02, 0.025, 10.3], position: [-2.82, y, 0], color: "#ff3f8b" });

  // Equaliser behind the booth
  const equaliser = new Mesh(
    new PlaneGeometry(4.4, 1.5),
    new ShaderMaterial({
      uniforms, vertexShader: VERTEX,
      fragmentShader: /* glsl */ `${GRID}
        void main() {
          vec2 cell = vUv * vec2(30.0, 12.0);
          vec2 id = floor(cell), f = fract(cell);
          float column = abs(id.x - 14.5);
          float kick = exp(-fract(beat) * 4.0) * smoothstep(12.0, 0.0, column);
          float wave = 0.5 + 0.5 * sin(id.x * 0.9 + beat * 2.1) * sin(id.x * 0.37 - beat * 1.3);
          float height = 1.0 + level * 11.0 * (0.25 + 0.4 * wave + 0.45 * kick) * (0.8 + 0.2 * hash(vec2(id.x, floor(beat * 4.0))));
          float on = step(id.y, height) * step(0.14, f.x) * step(0.2, f.y);
          vec3 color = mix(colors[1], colors[0], vUv.y);
          gl_FragColor = vec4(color * (0.03 + on * 0.5), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  equaliser.position.set(0, 2.05, -5.15);
  root.add(equaliser);

  // Booth, decks and speakers
  pieces.board([2.5, 1.02, 0.06], [0, 0.51, -3.92], "#2a1d18");
  for (let i = 0; i < 16; i++) pieces.board([0.09, 0.98, 0.05], [-1.17 + i * 0.156, 0.51, -3.88], i % 2 ? "#5a3c29" : "#6b4a33");
  glow.box({ size: [2.5, 0.03, 0.03], position: [0, 1.04, -3.87], color: "#21d4c6" });
  paint.box({ size: [2.56, 0.05, 0.78], position: [0, 1.05, -4.24], color: "#121217" });
  for (const x of [-0.72, 0.72]) {
    gloss.box({ size: [0.52, 0.07, 0.44], position: [x, 1.11, -4.22], color: "#24262c" });
    pieces.can("metal", [x, 1.145, -4.2], 0.014, 0.17, 0.17, "#0f1013", 30);
    pieces.can("metal", [x, 1.159, -4.2], 0.004, 0.05, 0.05, x < 0 ? "#ff6b4a" : "#bcd65f", 20);
  }
  gloss.box({ size: [0.5, 0.09, 0.42], position: [0, 1.12, -4.22], color: "#17181c" });
  for (let i = 0; i < 12; i++) pieces.can("metal", [-0.17 + (i % 4) * 0.113, 1.165, -4.34 + Math.floor(i / 4) * 0.1], 0.022, 0.014, 0.012, "#c9ced3", 12);
  const cones: Mesh[] = [];
  const cone = new MeshStandardMaterial({ color: "#2b2d33", roughness: 0.5 });
  materials.lit(cone);
  for (const x of [-2.15, 2.15]) {
    paint.box({ size: [0.95, 2, 0.78], position: [x, 1, -4.5], color: "#0f1013" });
    for (const [y, radius] of [[0.5, 0.33], [1.22, 0.26], [1.72, 0.12]]) {
      metal.tube([new Vector3(x, y, -4.12), new Vector3(x, y, -4.085)], radius + 0.035, radius + 0.03, 32, "#6a7077");
      const mesh = new Mesh(new CylinderGeometry(radius, radius * 0.35, 0.07, 32, 1, true).rotateX(Math.PI / 2), cone);
      mesh.position.set(x, y, -4.11);
      mesh.userData.y = y;
      root.add(mesh);
      cones.push(mesh);
      pieces.ball("gloss", [x, y, -4.13], radius * 0.36, "#17181c");
    }
  }

  // Sofa, table with drinks and a rail of bulbs
  gloss.box({ size: [3.2, 0.34, 0.8], position: [-0.95, 0.25, 4.72], color: "#4a1733" });
  gloss.box({ size: [3.2, 0.5, 0.2], position: [-0.95, 0.62, 5.05], color: "#5a1d3f" });
  for (const x of [-2.5, 0.6]) gloss.box({ size: [0.2, 0.42, 0.84], position: [x, 0.4, 4.72], color: "#5a1d3f" });
  for (const x of [-1.98, -0.95, 0.08]) gloss.box({ size: [0.98, 0.12, 0.6], position: [x, 0.45, 4.66], color: "#6b2549" });

  // Mirror ball: flat facets
  const ball = new Mesh(
    new IcosahedronGeometry(0.3, 7),
    materials.lit(new MeshStandardMaterial({ color: "#e6e9ee", metalness: 1, roughness: 0.12, flatShading: true })),
  );
  ball.position.set(0, ceiling - 0.68, -1);
  root.add(ball);
  metal.tube([new Vector3(0, ceiling - 0.4, -1), new Vector3(0, ceiling, -1)], 0.012, 0.012, 8, "#9aa0a6");

  // Truss with moving heads, and their beams
  for (const z of [-3, 1]) {
    for (const y of [ceiling - 0.24, ceiling - 0.42]) metal.tube([new Vector3(-2.7, y, z), new Vector3(2.7, y, z)], 0.022, 0.022, 8, "#8b9198");
    for (let i = 0; i < 18; i++) {
      metal.tube([new Vector3(-2.7 + i * 0.3, ceiling - (i % 2 ? 0.24 : 0.42), z), new Vector3(-2.4 + i * 0.3, ceiling - (i % 2 ? 0.42 : 0.24), z)], 0.01, 0.01, 6, "#8b9198");
    }
  }
  const beams = Array.from({ length: BEAMS }, (_, i) => {
    const source = new Vector3(i % 2 ? 1.7 : -1.7, ceiling - 0.5, i < 2 ? -3 : 1);
    pieces.can("paint", [source.x, source.y - 0.02, source.z], 0.16, 0.08, 0.06, "#121217", 16);
    const material = new MeshBasicMaterial({ transparent: true, opacity: 0.1, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, vertexColors: true });
    const geometry = new CylinderGeometry(0.06, 0.62, 1, 28, 1, true).translate(0, -0.5, 0);
    // Fades out towards the floor.
    const position = geometry.getAttribute("position");
    geometry.setAttribute("color", position.clone());
    const colors = geometry.getAttribute("color");
    for (let k = 0; k < position.count; k++) {
      const light = position.getY(k) > -0.5 ? 1 : 0.12;
      colors.setXYZ(k, light, light, light);
    }
    const beam = new Mesh(geometry, material);
    beam.position.copy(source);
    root.add(beam);
    return { beam, material, source };
  });

  const neon = createNeon("BOLICHE", 1.9, 0.6, "#ff3f8b");
  neon.position.set(3.3, 2.62, 1.7);
  neon.rotation.y = Math.PI / 2;
  root.add(neon);

  const dancers = DANCERS.map((look, i) => {
    const figure = new Figure(look, materials.skin);
    const { x, z } = CLUB.people[i];
    figure.root.position.set(x, 0.02, z);
    figure.root.rotation.y = Math.atan2(-x, -0.8 - z) + 0.25;
    figure.root.scale.multiplyScalar(0.97 + ((i * 7) % 5) * 0.012);
    root.add(figure.root);
    return figure;
  });
  const dj = new Figure(
    { build: "man", skin: "#a9714d", hair: "#1a1310", hairstyle: "short", beard: true, top: "#2c2f3a", sleeves: "short", bottom: "#1a1c22", shoes: "#101012", hat: "#bcd65f" },
    materials.skin,
  );
  dj.root.position.set(0, 0, -4.78);
  root.add(dj.root);

  pieces.finish(root, materials);

  let lights: Lamp[] = [];
  const aim = new Vector3();
  return {
    root,
    lamps: [
      ...beams.map(({ source }) => ({ position: source, color: "#ffffff", intensity: 5, reach: 5.2 })),
      { position: new Vector3(0, 2.4, -3.4), color: "#8f86ff", intensity: 8, reach: 8 },
      { position: new Vector3(-0.6, 2.5, 3.6), color: "#ff8f7a", intensity: 8, reach: 8 },
    ],
    onLit: (lamps) => {
      lights = lamps;
    },
    update(time) {
      const { beat, level } = music;
      uniforms.beat.value = beat;
      uniforms.level.value = level;
      const pulse = level * Math.exp(-(beat % 1) * 3.5);
      ball.rotation.y = time * 0.5;
      beams.forEach(({ beam, material, source }, i) => {
        const angle = beat * 0.39 + i * 1.7;
        aim.set(Math.sin(angle) * 1.7, 0, -1 + Math.cos(angle * 0.8) * 2);
        const color = COLORS[(i + Math.floor(beat / 8)) % COLORS.length];
        material.color.copy(color);
        material.opacity = 0.07 + pulse * 0.1;
        beam.scale.set(1, source.distanceTo(aim), 1);
        beam.quaternion.setFromUnitVectors(DOWN, aim.clone().sub(source).normalize());
        const lamp = lights[i];
        if (!lamp) return;
        // The light of a beam comes from half way down, over the dancers.
        root.localToWorld(lamp.position.copy(source).lerp(aim, 0.3));
        lamp.color.copy(color);
        lamp.intensity = 9 + pulse * 8;
      });
      for (const mesh of cones) mesh.position.z = -4.11 + pulse * 0.022;
      dancers.forEach((figure, i) => dance(figure, beat, i, 0.55 + level * 0.45));
      dance(dj, beat, 1, 0.35);
    },
  };
}

const DOWN = new Vector3(0, -1, 0);
