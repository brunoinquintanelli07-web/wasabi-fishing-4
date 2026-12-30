import {
  Color,
  Matrix4,
  PlaneGeometry,
  Vector3,
  Vector4,
  type IUniform,
  type Object3D,
} from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";

/** Splashes that can spread at the same time. */
const RINGS = 5;

const SHADER = {
  name: "PondWater",
  uniforms: {
    // Reflector fills these three.
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    time: { value: 0 },
    sun: { value: new Vector3(0, 1, 0) },
    // x, z, start time and strength of each splash.
    rings: { value: Array.from({ length: RINGS }, () => new Vector4(0, 0, -99, 0)) },
    sunColor: { value: new Color("#ffe2b0") },
    // Left, back, right and front of where there is no water. None by default.
    dry: { value: new Vector4(1, 1, 0, 0) },
  } as Record<string, IUniform>,
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vProjected;
    varying vec3 vWorld;
    void main() {
      vProjected = textureMatrix * vec4(position, 1.0);
      vec4 world = modelMatrix * vec4(position, 1.0);
      vWorld = world.xyz;
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `,
  fragmentShader: /* glsl */ `
    #define RINGS ${RINGS}
    uniform sampler2D tDiffuse;
    uniform vec3 color, sun, sunColor;
    uniform vec4 rings[RINGS];
    uniform vec4 dry;
    uniform float time;
    varying vec4 vProjected;
    varying vec3 vWorld;

    vec2 hash(vec2 p) {
      p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
      return fract(sin(p) * 43758.5453) * 2.0 - 1.0;
    }
    // Gradient noise with its analytical slope in yz.
    vec3 noised(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
      vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
      vec2 ga = hash(i), gb = hash(i + vec2(1, 0));
      vec2 gc = hash(i + vec2(0, 1)), gd = hash(i + vec2(1, 1));
      float a = dot(ga, f), b = dot(gb, f - vec2(1, 0));
      float c = dot(gc, f - vec2(0, 1)), d = dot(gd, f - vec2(1, 1));
      return vec3(
        a + u.x * (b - a) + u.y * (c - a) + u.x * u.y * (a - b - c + d),
        ga + u.x * (gb - ga) + u.y * (gc - ga) + u.x * u.y * (ga - gb - gc + gd)
          + du * (u.yx * (a - b - c + d) + vec2(b, c) - a));
    }

    void main() {
      if (vWorld.x > dry.x && vWorld.x < dry.z && vWorld.z > dry.y && vWorld.z < dry.w) discard;
      vec3 toEye = cameraPosition - vWorld;
      float distance = length(toEye);
      vec3 view = toEye / distance;

      vec2 p = vWorld.xz;
      // Calm and rippled patches drift slowly across the pond.
      float patches = smoothstep(-0.35, 0.45, noised(p * 0.09 + time * 0.012).x);
      vec2 slope = 0.22 * noised(p * vec2(0.6, 0.85) + vec2(time * 0.08, time * 0.14)).yz;
      slope += 0.36 * noised(p * vec2(1.7, 2.5) + vec2(-time * 0.13, time * 0.34)).yz;
      slope += 0.42 * noised(p * vec2(4.3, 6.4) + vec2(time * 0.27, -time * 0.62)).yz
        * smoothstep(34.0, 5.0, distance);
      slope *= mix(0.03, 0.105, patches);
      for (int i = 0; i < RINGS; i++) {
        float age = time - rings[i].z;
        if (age > 3.5) continue;
        vec2 away = p - rings[i].xy;
        float radius = length(away) + 0.0001;
        float front = radius - age * 0.75;
        float wave = sin(front * 22.0) * exp(-front * front * 9.0) * (1.0 - age / 3.5);
        slope += away / radius * wave * rings[i].w * 0.3;
      }
      vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));

      vec2 uv = vProjected.xy / vProjected.w;
      vec2 ahead = -normalize(view.xz + 0.0001);
      vec2 seen = vec2(dot(slope, vec2(-ahead.y, ahead.x)), dot(slope, ahead));
      vec2 offset = seen * vec2(0.12, 0.62) * mix(1.0, 0.45, smoothstep(5.0, 40.0, distance));
      // Ripples too small to draw stretch the reflection vertically.
      float blur = 0.0025 + 0.0045 * patches;
      vec3 reflection = vec3(0.0);
      for (int i = -2; i <= 2; i++) {
        vec2 tap = clamp(uv + offset + vec2(0.0, float(i) * blur), 0.001, 0.999);
        reflection += texture2D(tDiffuse, tap).rgb * (i == 0 ? 0.3 : abs(i) == 1 ? 0.22 : 0.13);
      }

      float facing = max(dot(view, normal), 0.0);
      float fresnel = 0.10 + 0.90 * pow(1.0 - facing, 3.2);
      vec3 result = mix(color, reflection * vec3(0.93, 0.95, 0.88), clamp(fresnel, 0.0, 0.94));

      vec3 halfway = normalize(view + sun);
      result += sunColor * pow(max(dot(normal, halfway), 0.0), 420.0) * 1.2;

      gl_FragColor = vec4(result, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

interface PondWaterOptions {
  size: number;
  color: string;
  sunDirection: Vector3;
  /** Side of the reflection texture, in pixels. */
  resolution: number;
}

/**
 * Still water with planar reflections. The reflected image is redrawn only every
 * few frames, more often while the camera moves. It keeps the projection it was
 * drawn with, so it stays in place in between. Ripples animate on every frame.
 */
export class PondWater extends Reflector {
  /** Objects that are too far inside to be reflected. */
  readonly unreflected: Object3D[] = [];

  constructor(options: PondWaterOptions) {
    super(new PlaneGeometry(options.size, options.size), {
      color: options.color,
      textureWidth: options.resolution,
      textureHeight: options.resolution,
      multisample: 2,
      clipBias: 0.002,
      shader: SHADER,
    });
    this.rotation.x = -Math.PI / 2;
    this.uniforms.sun.value.copy(options.sunDirection).normalize();

    const drawReflection = this.onBeforeRender;
    const lastView = new Matrix4();
    let frame = 0;
    let lastAspect = 0;
    this.onBeforeRender = (...args) => {
      const camera = args[2];
      const aspect = camera.projectionMatrix.elements[0];
      const resized = aspect !== lastAspect;
      lastAspect = aspect;
      const interval = lastView.equals(camera.matrixWorld) ? 3 : 2;
      lastView.copy(camera.matrixWorld);
      if (++frame >= interval || resized) {
        frame = 0;
        const shown = this.unreflected.filter(({ visible }) => visible);
        for (const object of shown) object.visible = false;
        drawReflection.apply(this, args);
        for (const object of shown) object.visible = true;
      }
    };
  }

  private get uniforms() {
    return (this.material as unknown as { uniforms: Record<string, IUniform> })
      .uniforms;
  }

  /** A stairwell that goes below the surface. */
  keepDry(left: number, back: number, right: number, front: number) {
    (this.uniforms.dry.value as Vector4).set(left, back, right, front);
  }

  update(time: number) {
    this.uniforms.time.value = time;
  }

  /** Starts rings that spread from a point of the surface. */
  splash(x: number, z: number, strength: number) {
    const rings = this.uniforms.rings.value as Vector4[];
    const oldest = rings.reduce((a, b) => (b.z < a.z ? b : a));
    oldest.set(x, z, this.uniforms.time.value, strength);
  }
}
