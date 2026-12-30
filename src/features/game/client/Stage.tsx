"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useState, type RefObject } from "react";
import { MathUtils, PerspectiveCamera, type Camera, type Group, type Object3D, type Scene, type Texture, type WebGLRenderer } from "three";
import type { SoundSystem } from "@/features/audio/SoundSystem";
import type { Rect } from "@/features/venues/plans";
import type { Controls } from "./controls";
import type { Game } from "../casino";
import type { Gnomes } from "../gnomes";
import { KickLeg } from "./KickLeg";
import type { Lobo } from "../lobo";
import { SMOKE_SECONDS, type Secret } from "../secret";
import { Haze } from "./Haze";
import { SmokeProp } from "./SmokeProp";
import { PLAYER_LAYER, Rig } from "./Rig";
import { Showcase } from "./Showcase";
import { SPIN_SECONDS, type FishingSession, type Place } from "./session";

export interface World {
  root: Group;
  environment: Texture;
  /** `offering` is true while Wasabi holds the flask out. */
  update: (time: number, delta: number, camera: Camera, lobo: Lobo, secret: Secret, offering: boolean, gnomes: Gnomes) => void;
  /** Compiles every shader without blocking the page. */
  prepare: (scene: Scene, camera: Camera) => Promise<unknown>;
  splash: (x: number, z: number, strength: number) => void;
  setRadio: (isOn: boolean) => void;
  /** Turns the roulette or the reels of the casino until they show a result. */
  spin: (game: Game, section: number, seconds: number) => void;
  /** The lights of the game that was won. */
  celebrate: (game: Game) => void;
}

/** What the map panel draws. */
export interface Chart {
  bounds: Rect;
  /** Negative in the water. */
  shoreDistance: (x: number, z: number) => number;
  building: Rect;
  rooms: Rect[];
  dock: Rect[];
}

/** Everything the game needs from a scene. */
export interface SceneDefinition extends Place {
  createWorld: (renderer: WebGLRenderer, music: SoundSystem["music"]) => World;
  spawn: { x: number; z: number; lookAt: readonly [number, number, number] };
  canStand: (x: number, z: number) => boolean;
  floorHeight: (x: number, z: number) => number;
  chart: Chart;
  /** Where the music comes from. */
  sounds: ConstructorParameters<typeof SoundSystem>[0];
  fog: { color: string; near: number; far: number };
  environmentIntensity: number;
}

const EYES = 1.65;
const WALK_SPEED = 2.7;
/** With Shift held, times the walking speed. */
const RUN = 1.75;
/** A small hop: about 30 cm. */
const JUMP_SPEED = 2.7;
const GRAVITY = 12;

function dress(scene: Scene, camera: Camera, definition: SceneDefinition) {
  scene.environmentIntensity = definition.environmentIntensity;
  camera.layers.enable(PLAYER_LAYER);
}

/**
 * Draws everything once, hidden things too, in a single pixel. Meshes and
 * textures are then on the graphics card and nothing stutters when first seen.
 */
function upload(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
  const hidden: Object3D[] = [];
  const culled: Object3D[] = [];
  scene.traverse((object) => {
    // Showing a light would change every shader.
    if (!object.visible && !("isLight" in object)) hidden.push(object);
    if (object.frustumCulled) culled.push(object);
  });
  for (const object of hidden) object.visible = true;
  for (const object of culled) object.frustumCulled = false;
  renderer.setScissorTest(true);
  renderer.setScissor(0, 0, 1, 1);
  renderer.render(scene, camera);
  renderer.setScissorTest(false);
  for (const object of hidden) object.visible = false;
  for (const object of culled) object.frustumCulled = true;
}

/** Narrow screens open the view vertically. */
function fit(camera: Camera, aspect: number) {
  if (!(camera instanceof PerspectiveCamera)) return;
  camera.fov = aspect < 1 ? 74 : 58;
  camera.updateProjectionMatrix();
}

class Walker {
  private readonly speed = { x: 0, z: 0 };
  private height: number;
  private steps = 0;
  private groove = 0;
  private dizzy = 0;
  /** Height of the jump over the floor, and how fast it goes up. */
  private lift = 0;
  private rise = 0;
  private readonly scene: SceneDefinition;
  readonly position: { x: number; z: number };

  constructor(scene: SceneDefinition) {
    this.scene = scene;
    this.position = { x: scene.spawn.x, z: scene.spawn.z };
    this.height = scene.floorHeight(scene.spawn.x, scene.spawn.z);
  }

  faceSpawn(controls: Controls) {
    const { x, z, lookAt } = this.scene.spawn;
    controls.yaw = Math.atan2(x - lookAt[0], z - lookAt[2]);
    controls.pitch = -0.04;
  }

  /** Steps back and turns towards something that is happening. */
  private watch({ x, z, look }: NonNullable<FishingSession["stage"]>, delta: number, controls: Controls) {
    const { position } = this;
    position.x = MathUtils.damp(position.x, x, 3, delta);
    position.z = MathUtils.damp(position.z, z, 3, delta);
    if (!look) return;
    const [dx, dz] = [position.x - look.x, position.z - look.z];
    const turn = Math.atan2(dx, dz) - controls.yaw;
    // The short way round.
    controls.yaw = MathUtils.damp(controls.yaw, controls.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)), 5, delta);
    controls.pitch = MathUtils.damp(controls.pitch, Math.atan2(look.y - EYES, Math.hypot(dx, dz)), 5, delta);
  }

  /** Returns the walking speed. `isStill` spares the head from the flask. */
  update(delta: number, camera: Camera, controls: Controls, session: FishingSession, isStill: boolean) {
    controls.update(delta);
    const isHeld = session.getView().panel !== null || session.stage !== null;
    const move = isHeld ? { x: 0, y: 0 } : controls.move();
    if (move.x || move.y) session.stopDancing();
    if (session.stage) this.watch(session.stage, delta, controls);
    const sin = Math.sin(controls.yaw);
    const cos = Math.cos(controls.yaw);
    const pace = WALK_SPEED * (controls.isRunning ? RUN : 1) * session.pace;
    const goalX = (move.x * cos - move.y * sin) * pace;
    const goalZ = (-move.x * sin - move.y * cos) * pace;
    this.speed.x = MathUtils.damp(this.speed.x, goalX, 11, delta);
    this.speed.z = MathUtils.damp(this.speed.z, goalZ, 11, delta);

    // One axis at a time, so walking against an edge slides along it.
    const { position, scene } = this;
    const canStand = (x: number, z: number) => scene.canStand(x, z) && session.canWalkTo(x, z);
    const x = position.x + this.speed.x * delta;
    if (canStand(x, position.z)) position.x = x;
    else this.speed.x = 0;
    const z = position.z + this.speed.z * delta;
    if (canStand(position.x, z)) position.z = z;
    else this.speed.z = 0;

    // Taken even when held, so that it does not wait for later.
    if (controls.takeJump() && !isHeld && this.lift === 0) this.rise = JUMP_SPEED;
    if (this.rise !== 0) {
      this.lift = Math.max(0, this.lift + this.rise * delta);
      this.rise = this.lift > 0 ? this.rise - GRAVITY * delta : 0;
    }

    const speed = Math.hypot(this.speed.x, this.speed.z);
    // Longer strides when running.
    this.steps += speed * delta * (speed > WALK_SPEED * 1.2 ? 4.2 : 5.4);
    this.height = MathUtils.damp(this.height, scene.floorHeight(position.x, position.z), 12, delta);
    const bob = Math.abs(Math.sin(this.steps)) * 0.028 * Math.min(1, speed / WALK_SPEED);
    // Dancing moves the head with the beat.
    this.groove = MathUtils.damp(this.groove, session.getView().isDancing ? 1 : 0, 5, delta);
    const beat = session.sounds.music.beat * Math.PI;
    const sway = Math.sin(beat) * 0.07 * this.groove;
    camera.position.set(
      position.x + sway * cos,
      this.height + EYES + this.lift + (this.lift ? 0 : bob) - Math.abs(Math.cos(beat)) * 0.06 * this.groove,
      position.z - sway * sin,
    );
    // Dizziness: the head rolls and the eyes wander.
    const trip = isStill ? 0 : session.secret.tripLevel(Date.now());
    this.dizzy += delta;
    // A gnome's punch shakes the head for a moment.
    const hurt = isStill ? 0 : Math.max(0, 1 - (performance.now() - session.hurtAt) / 320);
    camera.rotation.set(
      controls.pitch + Math.sin(this.dizzy * 1.3) * 0.07 * trip - hurt * 0.05,
      controls.yaw + Math.sin(this.dizzy * 0.9) * 0.09 * trip,
      -sway * 0.35 + Math.sin(this.dizzy * 1.9) * 0.13 * trip + Math.sin(this.dizzy * 40) * 0.05 * hurt,
      "YXZ",
    );
    session.player.set(position.x, this.height, position.z);
    session.heading.set(-sin, 0, -cos);
    return speed;
  }
}

interface StageProps {
  definition: SceneDefinition;
  session: FishingSession;
  controls: RefObject<Controls | null>;
  /** The scene can be drawn without pauses. */
  onReady: () => void;
}

/** World, player and rig, advanced together on every frame. */
export function Stage({ definition, session, controls, onReady }: StageProps) {
  const scene = useThree((state) => state.scene);
  const renderer = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const [world] = useState(() => definition.createWorld(renderer, session.sounds.music));
  const [isStill] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const walker = useMemo(() => new Walker(definition), [definition]);
  const rig = useMemo(() => new Rig(session, world.splash), [session, world]);
  const showcase = useMemo(() => new Showcase(world.environment), [world]);
  const [haze] = useState(() => new Haze());
  const [smoke] = useState(() => new SmokeProp());
  const [leg] = useState(() => new KickLeg());

  useEffect(() => () => haze.dispose(), [haze]);

  useEffect(() => dress(scene, camera, definition), [scene, camera, definition]);
  useEffect(() => fit(camera, size.width / size.height), [camera, size]);
  useEffect(() => {
    let isCurrent = true;
    const start = () => {
      if (!isCurrent) return;
      onReady();
    };
    rig.prepare()
      .then(() => world.prepare(scene, camera))
      .then(async () => {
        if (!isCurrent) return;
        // The first whole frame draws the shadows, with nothing that is hidden.
        renderer.render(scene, camera);
        upload(renderer, scene, camera);
        await showcase.prepare(renderer, session.getView().game);
        upload(renderer, showcase.scene, showcase.camera);
      })
      .catch(console.error)
      .finally(start);
    return () => {
      isCurrent = false;
    };
  }, [world, rig, session, scene, camera, renderer, showcase, onReady]);
  useEffect(() => {
    if (controls.current) walker.faceSpawn(controls.current);
  }, [controls, walker]);

  useEffect(() => {
    const { sounds } = session;
    const show = () => world.setRadio(sounds.getView().isOn);
    show();
    return sounds.subscribe(show);
  }, [session, world]);

  useEffect(() => {
    let last: number | null = null;
    let won: unknown = null;
    return session.subscribe(() => {
      const { spin, prize } = session.getView();
      const section = spin?.section ?? null;
      if (spin && section !== null && last === null) world.spin(spin.game, section, SPIN_SECONDS[spin.game]);
      last = section;
      if (prize && prize !== won) world.celebrate(prize.game);
      won = prize;
    });
  }, [session, world]);

  useFrame(({ clock }, frame) => {
    if (!controls.current) return;
    // After a pause, continue from where it stopped.
    const delta = Math.min(frame, 0.1);
    const speed = walker.update(delta, camera, controls.current, session, isStill);
    camera.updateMatrixWorld();
    session.update(delta);
    rig.update(delta, camera, isStill ? 0 : speed);
    session.sounds.update(clock.elapsedTime, session.player, session.heading);
    smoke.update(camera, session.secret.smokeSeconds(Date.now()));
    leg.update(camera, session.kickedAt);
    if (!session.exhibit) {
      world.update(clock.elapsedTime, delta, camera, session.lobo, session.secret, session.getView().panel === "wasabi", session.gnomes);
    }
  });

  // With a priority, this replaces the drawing of the canvas.
  useFrame(({ clock }, delta) => {
    if (session.exhibit) {
      showcase.draw(renderer, scene, camera, session.exhibit, delta, isStill);
    } else {
      showcase.close();
      renderer.render(scene, camera);
      const now = Date.now();
      // The smoke comes on as it is breathed in and clears at the end.
      const lit = session.secret.smokeSeconds(now);
      const smoked = lit === null ? 0 : Math.max(0, Math.min(1, (lit - 1.2) / 1.5, (SMOKE_SECONDS - lit) / 1.5));
      haze.draw(renderer, session.secret.tripLevel(now), smoked, clock.elapsedTime, isStill);
    }
  }, 1);

  return (
    <>
      <fog attach="fog" args={[definition.fog.color, definition.fog.near, definition.fog.far]} />
      <primitive attach="environment" object={world.environment} />
      <primitive object={world.root} />
      <primitive object={rig.hands} />
      <primitive object={rig.water} />
      <primitive object={smoke.root} />
      <primitive object={leg.root} />
    </>
  );
}
