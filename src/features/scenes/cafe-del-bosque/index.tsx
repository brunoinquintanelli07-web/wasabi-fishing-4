"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useState } from "react";
import type { Scene } from "three";
import { FixedCameraCanvas } from "@/components/three/FixedCameraCanvas";
import { CAMERA } from "./layout";
import { createWorld } from "./world";

/** The sky lights every surface; the forest around the pond blocks part of it. */
function dimEnvironment(scene: Scene) {
  scene.environmentIntensity = 0.5;
}

function World() {
  const scene = useThree((state) => state.scene);
  const renderer = useThree((state) => state.gl);
  const [world] = useState(() => createWorld(renderer));
  const [still] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useFrame(({ clock }) => world.update(still ? 0 : clock.elapsedTime));

  useLayoutEffect(() => {
    dimEnvironment(scene);
  }, [scene]);

  return (
    <>
      <fog attach="fog" args={["#8f9c78", 30, 130]} />
      <primitive attach="environment" object={world.environment} />
      <primitive object={world.root} />
    </>
  );
}

export default function CafeDelBosque() {
  return (
    <FixedCameraCanvas camera={CAMERA} shadows>
      <World />
    </FixedCameraCanvas>
  );
}
