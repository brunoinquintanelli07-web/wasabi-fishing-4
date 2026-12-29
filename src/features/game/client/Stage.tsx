"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useState, type RefObject } from "react";
import { MathUtils, PerspectiveCamera, type Camera, type Group, type Scene, type Texture, type WebGLRenderer } from "three";
import type { Controls } from "./controls";
import { PLAYER_LAYER, Rig } from "./Rig";
import type { FishingSession, Place } from "./session";

/** Everything the game needs from a scene. */
export interface SceneDefinition extends Place {
  createWorld: (renderer: WebGLRenderer) => {
    root: Group;
    environment: Texture;
    update: (time: number) => void;
    splash: (x: number, z: number, strength: number) => void;
  };
  spawn: { x: number; z: number; lookAt: readonly [number, number, number] };
  canStand: (x: number, z: number) => boolean;
  floorHeight: (x: number, z: number) => number;
  fog: { color: string; near: number; far: number };
  environmentIntensity: number;
}

const EYES = 1.65;
const WALK_SPEED = 2.7;

function dress(scene: Scene, camera: Camera, definition: SceneDefinition) {
  scene.environmentIntensity = definition.environmentIntensity;
  camera.layers.enable(PLAYER_LAYER);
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

  /** Returns the walking speed. */
  update(delta: number, camera: Camera, controls: Controls, session: FishingSession) {
    controls.update(delta);
    const isStill = session.isAnchored || session.getView().panel !== null;
    const move = isStill ? { x: 0, y: 0 } : controls.move();
    const sin = Math.sin(controls.yaw);
    const cos = Math.cos(controls.yaw);
    const goalX = (move.x * cos - move.y * sin) * WALK_SPEED;
    const goalZ = (-move.x * sin - move.y * cos) * WALK_SPEED;
    this.speed.x = MathUtils.damp(this.speed.x, goalX, 11, delta);
    this.speed.z = MathUtils.damp(this.speed.z, goalZ, 11, delta);

    // One axis at a time, so walking against an edge slides along it.
    const { position, scene } = this;
    const x = position.x + this.speed.x * delta;
    if (scene.canStand(x, position.z)) position.x = x;
    else this.speed.x = 0;
    const z = position.z + this.speed.z * delta;
    if (scene.canStand(position.x, z)) position.z = z;
    else this.speed.z = 0;

    const pace = Math.hypot(this.speed.x, this.speed.z);
    this.steps += pace * delta * 5.4;
    this.height = MathUtils.damp(this.height, scene.floorHeight(position.x, position.z), 12, delta);
    const bob = Math.abs(Math.sin(this.steps)) * 0.028 * Math.min(1, pace / WALK_SPEED);
    camera.position.set(position.x, this.height + EYES + bob, position.z);
    camera.rotation.set(controls.pitch, controls.yaw, 0, "YXZ");
    session.player.set(position.x, this.height, position.z);
    session.heading.set(-sin, 0, -cos);
    return pace;
  }
}

interface StageProps {
  definition: SceneDefinition;
  session: FishingSession;
  controls: RefObject<Controls | null>;
}

/** World, player and rig, advanced together on every frame. */
export function Stage({ definition, session, controls }: StageProps) {
  const scene = useThree((state) => state.scene);
  const renderer = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const [world] = useState(() => definition.createWorld(renderer));
  const [isStill] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const walker = useMemo(() => new Walker(definition), [definition]);
  const rig = useMemo(() => new Rig(session, world.splash), [session, world]);

  useEffect(() => dress(scene, camera, definition), [scene, camera, definition]);
  useEffect(() => fit(camera, size.width / size.height), [camera, size]);
  useEffect(() => {
    if (controls.current) walker.faceSpawn(controls.current);
  }, [controls, walker]);

  useFrame(({ clock }, frame) => {
    if (!controls.current) return;
    // After a pause, continue from where it stopped.
    const delta = Math.min(frame, 0.1);
    const speed = walker.update(delta, camera, controls.current, session);
    camera.updateMatrixWorld();
    session.update(delta);
    rig.update(delta, camera, isStill ? 0 : speed);
    world.update(clock.elapsedTime);
  });

  return (
    <>
      <fog attach="fog" args={[definition.fog.color, definition.fog.near, definition.fog.far]} />
      <primitive attach="environment" object={world.environment} />
      <primitive object={world.root} />
      <primitive object={rig.hands} />
      <primitive object={rig.water} />
    </>
  );
}
