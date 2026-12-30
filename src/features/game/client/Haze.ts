import {
  FramebufferTexture,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  type WebGLRenderer,
} from "three";

/**
 * Bends and tints the frame that was just drawn: the flask (`trip`) and the
 * smoke (`smoke`), from 0 to 1. It copies the finished image, so colours are
 * the same as without it and nothing is drawn twice.
 */
export class Haze {
  private texture: FramebufferTexture | null = null;
  private readonly size = new Vector2();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly scene = new Scene();
  private readonly material = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      frame: { value: null }, time: { value: 0 }, trip: { value: 0 }, smoke: { value: 0 }, bend: { value: 1 },
    },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: /* glsl */ `
      uniform sampler2D frame;
      uniform float time, trip, smoke, bend;
      varying vec2 vUv;

      vec3 turnHue(vec3 color, float angle) {
        const vec3 grey = vec3(0.57735);
        return color * cos(angle) + cross(grey, color) * sin(angle) + grey * dot(grey, color) * (1.0 - cos(angle));
      }

      void main() {
        vec2 centre = vUv - 0.5;
        float away = length(centre);
        // Swirl and waves, stronger away from the middle.
        float angle = sin(time * 1.3) * trip * bend * away * 0.7;
        vec2 uv = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * centre + 0.5;
        uv += trip * bend * 0.022 * vec2(sin(uv.y * 11.0 + time * 2.7), cos(uv.x * 9.0 + time * 2.1));
        uv = (uv - 0.5) * (1.0 - trip * bend * 0.04 * (1.0 + sin(time * 2.3))) + 0.5;

        // Seeing double, with the colours apart.
        vec2 split = trip * vec2(cos(time * 1.7), sin(time * 1.1)) * 0.016;
        vec3 color = vec3(texture2D(frame, uv + split).r, texture2D(frame, uv).g, texture2D(frame, uv - split).b);
        color = mix(color, texture2D(frame, uv + split * 2.4).rgb, 0.35 * trip);

        vec3 shifted = turnHue(color, time * 1.6 + away * 5.0);
        shifted = mix(vec3(dot(shifted, vec3(0.299, 0.587, 0.114))), shifted, 1.7);
        color = mix(color, shifted, trip);

        // Smoke: soft, warm and greenish, closing in from the corners.
        if (smoke > 0.0) {
          vec3 soft = vec3(0.0);
          for (int i = 0; i < 8; i++) {
            float turn = float(i) * 0.785 + time * 0.4;
            soft += texture2D(frame, uv + vec2(cos(turn), sin(turn)) * 0.007 * smoke).rgb;
          }
          color = mix(color, soft / 8.0, 0.75 * smoke);
          color *= mix(vec3(1.0), vec3(1.08, 1.06, 0.84), smoke);
          color = mix(color, vec3(0.55, 0.72, 0.5), smoke * smoothstep(0.25, 0.75, away) * 0.45);
        }
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });

  constructor() {
    const quad = new Mesh(new PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  /** Call right after drawing the frame. `isStill` leaves out the movement. */
  draw(renderer: WebGLRenderer, trip: number, smoke: number, time: number, isStill: boolean) {
    if (trip <= 0 && smoke <= 0) return;
    renderer.getDrawingBufferSize(this.size);
    const { x, y } = this.size;
    if (this.texture?.image.width !== x || this.texture.image.height !== y) {
      this.texture?.dispose();
      this.texture = new FramebufferTexture(x, y);
      this.texture.minFilter = this.texture.magFilter = LinearFilter;
    }
    renderer.copyFramebufferToTexture(this.texture);
    const { uniforms } = this.material;
    uniforms.frame.value = this.texture;
    uniforms.time.value = isStill ? 0 : time;
    uniforms.trip.value = trip;
    uniforms.smoke.value = smoke;
    uniforms.bend.value = isStill ? 0 : 1;
    const { autoClear } = renderer;
    renderer.autoClear = false;
    renderer.render(this.scene, this.camera);
    renderer.autoClear = autoClear;
  }

  dispose() {
    this.texture?.dispose();
    this.texture = null;
    this.material.dispose();
  }
}
