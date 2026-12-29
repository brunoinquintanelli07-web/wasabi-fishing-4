import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from "three";

/** Late-afternoon sky with thin clouds. Drawn at the far plane. */
export function createSky(sunDirection: Vector3): Mesh {
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      zenith: { value: new Color("#4a86d4") },
      horizon: { value: new Color("#d5e2ea") },
      warm: { value: new Color("#ffdca8") },
      sun: { value: sunDirection.clone().normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.z = gl_Position.w * 0.99999;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 zenith, horizon, warm, sun;
      varying vec3 vDirection;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                   mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float s = 0.0, a = 0.5;
        for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.1 + 7.3; a *= 0.5; }
        return s;
      }
      void main() {
        vec3 d = normalize(vDirection);
        float up = max(d.y, 0.0);
        vec3 color = mix(horizon, zenith, pow(smoothstep(0.0, 0.75, up), 0.7));
        color = mix(color, warm, 0.45 * pow(max(dot(d, sun), 0.0), 4.0) * (1.0 - up));
        vec2 plane = d.xz / (up + 0.18);
        float clouds = smoothstep(0.5, 0.85, fbm(plane * vec2(1.1, 2.6)));
        color = mix(color, vec3(1.0, 0.97, 0.93), clouds * 0.6 * smoothstep(0.02, 0.2, up));
        gl_FragColor = vec4(color * 1.05, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const sky = new Mesh(new SphereGeometry(300, 32, 24), material);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  return sky;
}
