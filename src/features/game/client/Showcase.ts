import {
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  DirectionalLight,
  FramebufferTexture,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type Camera,
  type Texture,
  type WebGLRenderer,
} from "three";
import { findBait, illustrationOf } from "../catalog";
import { partOf, STARTER, type Slot, type Tackle } from "../gear";
import type { StoredFish, GameState } from "../types";
import { createFloat, createLure } from "./effects";
import { createFish, fishLength } from "./fishModel";
import { createRigging } from "./rigging";
import { createRod } from "./rod";

/** The pieces of the equipment that the player can look at. */
export type Piece = Slot | "bait";

/** What the backpack and the shop show in 3D. They write it and the stage draws it. */
export interface Exhibit {
  /** The part of the screen left free for the models. */
  stage: HTMLElement;
  tackle: Tackle;
  baitId: string;
  /** Brings the camera closer. Null shows the whole equipment. */
  focus: Piece | null;
  /** Shown instead of the equipment. */
  fish: StoredFish | null;
  /** Radians that the player has turned the model. */
  turn: number;
  /** Tells where a piece is, in pixels of the stage. */
  place: (piece: Piece, x: number, y: number) => void;
}

const { damp, degToRad } = MathUtils;
const at = (x: number, y: number, z = 0) => new Vector3(x, y, z);

// The composition, in its own units: about two wide and two high.
const WATERLINE = -0.12;
const BUTT = at(-0.98, 0.16);
const SLOPE = degToRad(31);
/** Thicker and shorter than the real rod, so that its details can be seen. */
const ROD_SCALE = at(-2.7, 0.76, 2.7);
const REEL_SCALE = 3;
/** Where the reel is tied along the rod model, and where the model begins. */
const REEL_SEAT = 0.115;
const ROD_END = 0.3;
const FLOAT_SCALE = 1.75;
const RIGGING_SCALE = 8.5;
const LURE_SCALE = 2.1;
const LURE_NOSE = at(0.1, -0.42);
const FISH_AT = at(0, -2.3);

/** What the camera looks at, and how much fits around it. */
interface Frame {
  at: Vector3;
  width: number;
  height: number;
}
const WHOLE: Frame = { at: at(-0.07, 0.12), width: 2.3, height: 1.9 };
const CLOSE: Record<Piece, Frame> = {
  rod: { at: at(-0.12, 0.5), width: 1.95, height: 1.35 },
  reel: { at: at(-0.63, 0.2), width: 1.1, height: 0.85 },
  line: { at: at(0.32, 0.42), width: 1.35, height: 1.15 },
  float: { at: at(0.45, -0.14), width: 1.2, height: 0.95 },
  hook: { at: at(0.42, -0.56), width: 1.15, height: 0.92 },
  bait: { at: at(0.4, -0.63), width: 1.05, height: 0.82 },
};
const LURE_FRAME: Frame = { at: at(0.32, -0.42), width: 1, height: 0.75 };

/** The scene behind, out of focus, with a line of water that follows the camera. */
const BACKDROP = {
  vertexShader: /* glsl */ `
    varying vec2 at;
    void main() {
      at = position.xy * 0.5 + 0.5;
      gl_Position = vec4(position.xy, 1.0, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    varying vec2 at;
    uniform sampler2D sharp;
    uniform sampler2D soft;
    uniform float shown;
    uniform float surface;
    uniform float time;
    uniform float aspect;
    uniform bool isVeil;

    vec3 blurred(vec2 uv) {
      vec3 sum = vec3(0.0);
      for (int i = 0; i < 8; i++) {
        float angle = float(i) * 0.7854 + 0.4;
        sum += textureLod(soft, uv + vec2(cos(angle), sin(angle) * aspect) * 0.018, 3.0).rgb;
      }
      return sum / 8.0;
    }

    void main() {
      float x = at.x * aspect;
      float line = surface + (sin(x * 9.0 + time * 1.1) + sin(x * 17.0 - time * 1.7) * 0.5) * 0.0022;
      float depth = line - at.y;
      float below = smoothstep(-0.0012, 0.0012, depth);
      if (isVeil) {
        // The water in front of what is under it.
        gl_FragColor = vec4(0.1, 0.36, 0.36, below * shown * (0.1 + 0.1 * clamp(depth * 1.5, 0.0, 1.0)));
        return;
      }
      vec3 world = blurred(vec2(at.x, below > 0.5 ? line + depth * 0.5 : at.y));
      vec3 air = mix(vec3(0.055, 0.16, 0.135), world, 0.34) * (1.0 - 0.3 * length(at - vec2(0.36, 0.62)));
      // Rays that come from the surface and fade with depth
      float slant = x + depth * 0.35;
      float rays = sin(slant * 11.0 + time * 0.35) * sin(slant * 23.0 - time * 0.5) * 0.5 + 0.5;
      float dim = exp(-max(depth, 0.0) * 1.7);
      vec3 water = mix(vec3(0.02, 0.085, 0.085), vec3(0.09, 0.36, 0.33), dim * 0.8) + world * 0.1 * dim;
      water += vec3(0.2, 0.42, 0.32) * rays * rays * dim * 0.3;
      vec3 color = mix(air, water, below);
      color += vec3(0.62, 0.8, 0.66) * (1.0 - smoothstep(0.0, 0.0028, abs(depth))) * 0.7;
      gl_FragColor = vec4(mix(texture2D(sharp, at).rgb, color, shown), 1.0);
    }`,
};

const BUBBLES = 26;

function discard(object: Object3D) {
  object.removeFromParent();
  object.traverse((part) => {
    if (!(part instanceof Mesh)) return;
    part.geometry.dispose();
    part.material.dispose();
  });
}

/**
 * The equipment assembled in the air, with its hook under the water. While it is
 * open the world behind is one still picture, so it costs less than playing.
 */
export class Showcase {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(26, 1, 0.1, 40);

  private readonly rig = new Group();
  private readonly rod = createRod();
  private readonly reel = new Group();
  private readonly line = new Group();
  /** Float, or nothing with a lure. */
  private readonly float = new Group();
  /** Hook with its bait, or the lure. */
  private readonly end = new Group();
  private readonly tank = new Group();
  private readonly bubbles: Points;
  private readonly lineMaterial = new MeshStandardMaterial({ roughness: 0.4 });

  private readonly time = { value: 0 };
  private readonly uniforms = {
    sharp: { value: null as Texture | null },
    soft: { value: null as Texture | null },
    shown: { value: 0 },
    surface: { value: 0.5 },
    time: this.time,
    aspect: { value: 1 },
  };
  private picture: { sharp: FramebufferTexture; soft: WebGLRenderTarget } | null = null;
  /** Copies the picture into the small one. Kept, so its shader is compiled once. */
  private readonly copy = new ShaderMaterial({
    uniforms: { map: { value: null as Texture | null } },
    vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: "varying vec2 at; uniform sampler2D map; void main() { gl_FragColor = texture2D(map, at); }",
    toneMapped: false,
  });
  private readonly quad = new Mesh(new PlaneGeometry(2, 2), this.copy);

  private tackle: Tackle | null = null;
  private baitId = "";
  private fish: StoredFish | null = null;
  private isLure = false;
  private readonly tip = new Vector3();
  private readonly frame: Frame = { at: WHOLE.at.clone(), width: WHOLE.width, height: WHOLE.height };
  /** Each holder grows back to its size when its model changes. */
  private readonly sizes = new Map<Group, number>();
  private readonly spin = { rig: 0, end: 0 };
  private readonly anchors: Record<Piece, Vector3> = {
    rod: at(0, 0), reel: at(0, 0), line: at(0, 0), float: at(0, 0), hook: at(0, 0), bait: at(0, 0),
  };
  private readonly helper = new Vector3();

  constructor(environment: Texture) {
    const { scene, rig, rod } = this;
    scene.environment = environment;
    scene.environmentIntensity = 0.75;
    const lights: [color: string, power: number, from: Vector3][] = [
      ["#fff0d2", 3.4, at(-1.5, 3, 3)],
      ["#bcd65f", 2.2, at(3, 0.5, -2)],
      ["#7fd6cf", 1.1, at(-2, -2.5, 2)],
    ];
    for (const [color, power, from] of lights) {
      const light = new DirectionalLight(color, power);
      light.position.copy(from);
      scene.add(light);
    }

    for (const isVeil of [false, true]) {
      const quad = new Mesh(
        new PlaneGeometry(2, 2),
        new ShaderMaterial({
          ...BACKDROP,
          uniforms: { ...this.uniforms, isVeil: { value: isVeil } },
          depthTest: false,
          depthWrite: false,
          transparent: isVeil,
          toneMapped: false,
        }),
      );
      quad.frustumCulled = false;
      quad.renderOrder = isVeil ? 10 : -10;
      scene.add(quad);
    }

    // Along the slope, reel below, and mirrored so that the handle is on this side.
    const [cos, sin] = [Math.cos(SLOPE), Math.sin(SLOPE)];
    const turn = new Matrix4().makeBasis(at(0, 0, 1), at(cos, sin), at(-sin, cos));
    const along = (y: number) => BUTT.clone().add(at(cos, sin).multiplyScalar((y + ROD_END) * ROD_SCALE.y));
    rod.root.quaternion.setFromRotationMatrix(turn);
    rod.root.scale.copy(ROD_SCALE);
    rod.root.position.copy(along(0));
    this.reel.quaternion.copy(rod.root.quaternion);
    this.reel.position.copy(along(REEL_SEAT));
    rod.reel.position.y = -REEL_SEAT;
    this.reel.add(rod.reel);
    this.anchors.rod.copy(along(0.95));
    this.anchors.reel.copy(this.reel.position).add(at(0.12, -0.26));

    const thread = new CylinderGeometry(1, 1, 1, 8);
    this.line.add(new Mesh(thread, this.lineMaterial), new Mesh(thread, this.lineMaterial));
    rig.add(rod.root, this.reel, this.line, this.float, this.end);

    const start = Float32Array.from({ length: BUBBLES * 3 }, (_, i) => (i % 3 === 1 ? Math.random() * 3 : (Math.random() - 0.5) * 2.6));
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(start, 3));
    this.bubbles = new Points(
      geometry,
      new ShaderMaterial({
        uniforms: { time: this.time, scale: { value: 1 } },
        vertexShader: /* glsl */ `
          uniform float time;
          uniform float scale;
          varying float strength;
          void main() {
            float speed = 0.05 + fract(position.x * 7.3) * 0.08;
            float up = mod(position.y + time * speed, 3.0);
            vec3 place = vec3(position.x + sin(time + position.y * 9.0) * 0.012, ${WATERLINE.toFixed(2)} - 3.0 + up, position.z - 0.4);
            strength = smoothstep(3.0, 2.85, up) * smoothstep(0.0, 0.3, up);
            vec4 view = modelViewMatrix * vec4(place, 1.0);
            gl_PointSize = scale * (0.008 + fract(position.z * 5.1) * 0.014) / -view.z;
            gl_Position = projectionMatrix * view;
          }`,
        fragmentShader: /* glsl */ `
          varying float strength;
          void main() {
            vec2 from = gl_PointCoord - 0.5;
            float ring = smoothstep(0.5, 0.42, length(from)) * smoothstep(0.2, 0.46, length(from));
            float glint = smoothstep(0.14, 0.02, length(from - vec2(-0.16, -0.16)));
            gl_FragColor = vec4(0.75, 0.95, 0.88, (ring * 0.45 + glint * 0.7) * strength);
          }`,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.bubbles.frustumCulled = false;
    this.tank.position.copy(FISH_AT);
    scene.add(rig, this.tank, this.bubbles);
    this.assemble(STARTER, "pan");
  }

  /** Compiles its shaders ahead, so the backpack opens without a pause. */
  async prepare(renderer: WebGLRenderer, { tackle, baitId }: Pick<GameState, "tackle" | "baitId">) {
    // With the equipment of the player, not the first one.
    this.assemble(tackle, baitId);
    // A hidden fish that keeps their shader alive between openings.
    const fish = await createFish(illustrationOf("mojarra"), this.time);
    fish.visible = false;
    this.scene.add(fish);
    await renderer.compileAsync(this.scene, this.camera);
    // The copy of the picture draws to a texture, which is another shader.
    const target = new WebGLRenderTarget(1, 1, { depthBuffer: false });
    this.quad.frustumCulled = false;
    renderer.setRenderTarget(target);
    renderer.render(this.quad, this.camera);
    renderer.setRenderTarget(null);
    target.dispose();
  }

  /** Draws the world one last time and keeps the picture for the background. */
  private capture(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
    renderer.render(scene, camera);
    const { width, height } = renderer.getDrawingBufferSize(new Vector2());
    const sharp = new FramebufferTexture(width, height);
    sharp.minFilter = sharp.magFilter = LinearFilter;
    renderer.copyFramebufferToTexture(sharp);
    const soft = new WebGLRenderTarget(256, Math.max(1, Math.round((256 * height) / width)), {
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: LinearMipmapLinearFilter,
    });
    this.copy.uniforms.map.value = sharp;
    renderer.setRenderTarget(soft);
    renderer.render(this.quad, this.camera);
    renderer.setRenderTarget(null);
    this.picture = { sharp, soft };
    this.uniforms.sharp.value = sharp;
    this.uniforms.soft.value = soft.texture;
  }

  /** Lets the picture go. The next time it starts from the whole equipment. */
  close() {
    if (!this.picture) return;
    this.picture.sharp.dispose();
    this.picture.soft.dispose();
    this.picture = null;
    this.uniforms.shown.value = 0;
    this.spin.rig = this.spin.end = 0;
  }

  private put(holder: Group, ...models: Object3D[]) {
    for (const old of [...holder.children]) discard(old);
    if (models.length > 0) holder.add(...models);
    this.sizes.set(holder, 0.55);
  }

  /** Builds again only the pieces that changed. */
  private assemble(tackle: Tackle, baitId: string) {
    const before = this.tackle;
    const isLure = Boolean(findBait(baitId)?.isLure);
    const [rod, reel, line] = [partOf(tackle, "rod"), partOf(tackle, "reel"), partOf(tackle, "line")];
    if (tackle.rod !== before?.rod) this.rod.setRod(rod);
    if (tackle.reel !== before?.reel || tackle.line !== before.line) {
      this.rod.setReel(reel, line);
      if (tackle.reel !== before?.reel) this.sizes.set(this.reel, 0.7);
    }
    if (tackle.line !== before?.line) {
      this.lineMaterial.color.set(line.color);
      // Stronger lines look thicker.
      this.line.userData.radius = 0.0028 + Math.sqrt(line.strength) * 0.0014;
    }
    if (tackle.float !== before?.float || isLure !== this.isLure) this.put(this.float, ...(isLure ? [] : [createFloat(tackle.float)]));
    if (tackle.hook !== before?.hook || baitId !== this.baitId) {
      this.put(this.end, isLure ? createLure(baitId) : createRigging(tackle.hook, baitId));
    }
    this.tackle = tackle;
    this.baitId = baitId;
    this.isLure = isLure;
  }

  private show(fish: StoredFish | null) {
    if (fish?.id === this.fish?.id) return;
    this.fish = fish;
    if (!fish) return;
    createFish(illustrationOf(fish.speciesId), this.time).then((model) => {
      if (this.fish !== fish) return;
      this.put(this.tank, model);
    }, console.error);
  }

  private grow(holder: Group, scale: number, delta: number) {
    const size = damp(this.sizes.get(holder) ?? 1, 1, 9, delta);
    this.sizes.set(holder, size);
    return size * scale;
  }

  private stretch(thread: Object3D, from: Vector3, to: Vector3) {
    const radius = this.line.userData.radius as number;
    thread.position.lerpVectors(from, to, 0.5);
    this.helper.subVectors(to, from);
    thread.scale.set(radius, this.helper.length(), radius);
    thread.quaternion.setFromUnitVectors(Object3D.DEFAULT_UP, this.helper.normalize());
  }

  private animate(exhibit: Exhibit, delta: number, isStill: boolean) {
    const { rig, rod, reel, float, end, spin, anchors, isLure } = this;
    const time = isStill ? 0 : this.time.value;
    const isEnd = exhibit.focus === "float" || exhibit.focus === "hook" || exhibit.focus === "bait";
    spin.end = damp(spin.end, isEnd ? exhibit.turn : 0, 10, delta);
    spin.rig = damp(spin.rig, isEnd ? 0 : MathUtils.clamp(exhibit.turn, -1.1, 1.1), 10, delta);
    rig.rotation.y = -0.2 + spin.rig + Math.sin(time * 0.45) * 0.06;

    rod.bend.set(0, -0.11 + Math.sin(time * 1.3) * 0.007);
    if (exhibit.focus === "reel" && !isStill) rod.crank.rotation.x -= delta * 3.2;
    const reelSize = this.grow(reel, REEL_SCALE, delta);
    reel.scale.set(-reelSize, reelSize, reelSize);
    rig.updateMatrixWorld(true);
    const tip = rig.worldToLocal(rod.tip(this.tip));

    const bob = Math.sin(time * 1.5) * 0.008;
    const [upper, lower] = this.line.children;
    lower.visible = !isLure;
    float.visible = !isLure;
    if (isLure) {
      end.position.copy(LURE_NOSE).y += bob * 2;
      // Swims towards the tip of the rod, seen from its side.
      end.rotation.set(0.35, -Math.PI / 2 + spin.end + Math.sin(time * 5) * 0.09, Math.sin(time * 5 + 1) * 0.1, "YXZ");
      end.scale.setScalar(this.grow(end, LURE_SCALE, delta));
      this.stretch(upper, tip, end.position);
      anchors.bait.copy(end.position).add(at(0.24, -0.09));
    } else {
      float.position.set(tip.x, WATERLINE + bob, 0);
      float.rotation.set(Math.sin(time * 1.2) * 0.05, spin.end, Math.cos(time) * 0.05);
      float.scale.setScalar(this.grow(float, FLOAT_SCALE, delta));
      end.position.set(tip.x, WATERLINE - 0.24 + bob, 0);
      end.rotation.set(0, 0.25 + spin.end + Math.sin(time * 0.7) * 0.35, 0);
      end.scale.setScalar(this.grow(end, RIGGING_SCALE, delta));
      this.stretch(upper, tip, this.helper.set(tip.x, WATERLINE + 0.2 + bob, 0).clone());
      this.stretch(lower, at(tip.x, WATERLINE - 0.1 + bob), end.position);
      anchors.float.copy(float.position).add(at(0.05, 0.03));
      anchors.hook.copy(end.position).add(at(0.01, -0.08));
      anchors.bait.copy(end.position).add(at(-0.08, -0.3));
    }
    anchors.line.lerpVectors(tip, isLure ? end.position : float.position, 0.35);
  }

  private swim(delta: number, exhibit: Exhibit, isStill: boolean) {
    const { tank, fish } = this;
    tank.visible = fish !== null;
    if (!fish) return;
    const time = isStill ? 0 : this.time.value;
    // Big ones look big, but even a mojarra can be seen.
    const size = this.grow(tank, MathUtils.clamp(0.75 + fishLength(fish.grams) * 0.5, 0.8, 1.6), delta);
    tank.scale.setScalar(size);
    tank.position.set(FISH_AT.x + Math.sin(time * 0.5) * 0.05, FISH_AT.y + Math.sin(time * 0.8) * 0.03, 0);
    tank.rotation.set(0, exhibit.turn + 0.3 + Math.sin(time * 0.4) * 0.28, Math.sin(time * 0.6) * 0.04);
  }

  /** The camera goes towards what the player chose. */
  private follow(exhibit: Exhibit, delta: number, canvas: DOMRect, stage: DOMRect, isStill: boolean) {
    const { camera, frame } = this;
    const { focus } = exhibit;
    const goal: Frame =
      exhibit.fish ? { at: FISH_AT, width: 1.75, height: 1.15 }
      : focus === null ? WHOLE
      : this.isLure && focus === "bait" ? LURE_FRAME
      : CLOSE[focus];
    const speed = isStill ? 60 : 4.5;
    frame.at.set(damp(frame.at.x, goal.at.x, speed, delta), damp(frame.at.y, goal.at.y, speed, delta), 0);
    frame.width = damp(frame.width, goal.width, speed, delta);
    frame.height = damp(frame.height, goal.height, speed, delta);

    camera.aspect = stage.width / stage.height;
    const slope = Math.tan(degToRad(camera.fov / 2));
    const distance = Math.max(frame.height / 2 / slope, frame.width / 2 / slope / camera.aspect);
    camera.position.set(frame.at.x, frame.at.y + 0.04, distance);
    camera.lookAt(frame.at);
    // The picture fills the canvas, but its centre is that of the stage.
    camera.setViewOffset(stage.width, stage.height, canvas.left - stage.left, canvas.top - stage.top, canvas.width, canvas.height);
    camera.updateMatrixWorld();

    this.uniforms.aspect.value = canvas.width / canvas.height;
    this.uniforms.surface.value = this.helper.set(frame.at.x, WATERLINE, 0).project(camera).y / 2 + 0.5;
    const points = this.bubbles.material as ShaderMaterial;
    points.uniforms.scale.value = stage.height / 2 / slope;
  }

  private placeLabels(exhibit: Exhibit, canvas: DOMRect, stage: DOMRect) {
    for (const piece of Object.keys(this.anchors) as Piece[]) {
      const { x, y } = this.helper.copy(this.anchors[piece]).applyMatrix4(this.rig.matrixWorld).project(this.camera);
      exhibit.place(
        piece,
        canvas.left + (x / 2 + 0.5) * canvas.width - stage.left,
        canvas.top + (0.5 - y / 2) * canvas.height - stage.top,
      );
    }
  }

  /** Draws the exhibit over the picture of the world. */
  draw(renderer: WebGLRenderer, world: Scene, camera: Camera, exhibit: Exhibit, frame: number, isStill: boolean) {
    const delta = Math.min(frame, 0.1);
    if (!this.picture) {
      this.capture(renderer, world, camera);
      const start = exhibit.fish ? FISH_AT : WHOLE.at;
      this.frame.at.copy(start).y += 0.35;
      this.frame.width = WHOLE.width * 1.25;
      this.frame.height = WHOLE.height * 1.25;
    }
    this.time.value += delta;
    this.uniforms.shown.value = isStill ? 1 : damp(this.uniforms.shown.value, 1, 9, delta);
    if (exhibit.tackle !== this.tackle || exhibit.baitId !== this.baitId) this.assemble(exhibit.tackle, exhibit.baitId);
    this.show(exhibit.fish);
    this.animate(exhibit, delta, isStill);
    this.swim(delta, exhibit, isStill);

    const canvas = renderer.domElement.getBoundingClientRect();
    const stage = exhibit.stage.getBoundingClientRect();
    if (stage.width === 0 || stage.height === 0) return;
    this.follow(exhibit, delta, canvas, stage, isStill);
    renderer.render(this.scene, this.camera);
    if (!exhibit.fish) this.placeLabels(exhibit, canvas, stage);
  }
}
