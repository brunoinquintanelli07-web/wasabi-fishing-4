"use client";

import { Game, type GameProps } from "@/features/game/client/Game";
import type { SceneDefinition } from "@/features/game/client/Stage";
import { canStand, floorHeight, isFishable, isOnDock, SPAWN } from "./layout";
import { createWorld } from "./world";

const DEFINITION: SceneDefinition = {
  id: "cafe-del-bosque",
  createWorld,
  spawn: SPAWN,
  canStand,
  floorHeight,
  isOnDock,
  isFishable,
  fog: { color: "#8f9c78", near: 30, far: 130 },
  // The forest around the pond hides part of the sky.
  environmentIntensity: 0.5,
};

export default function CafeDelBosque(props: GameProps) {
  return <Game definition={DEFINITION} {...props} />;
}
