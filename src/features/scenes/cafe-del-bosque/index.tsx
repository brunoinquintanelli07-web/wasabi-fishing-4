"use client";

import { Game, type GameProps } from "@/features/game/client/Game";
import type { SceneDefinition } from "@/features/game/client/Stage";
import {
  BUILDING,
  canStand,
  DOCK,
  FISHING_SPOTS,
  floorHeight,
  groundHeight,
  INTERIOR,
  isBehindSecretDoor,
  isFishable,
  isIndoors,
  isOnDock,
  isSolid,
  LOBO_PATH,
  RADIO,
  shoreDistance,
  SPAWN,
  spotAt,
  VENUES,
} from "./layout";
import { SKY_GLOW } from "./sun";
import { createWorld } from "./world";

const DEFINITION: SceneDefinition = {
  id: "cafe-del-bosque",
  createWorld,
  spawn: SPAWN,
  canStand,
  floorHeight,
  groundHeight,
  isSolid,
  isOnDock,
  isFishable,
  isIndoors,
  venues: VENUES,
  spots: FISHING_SPOTS,
  spotAt,
  lobo: { path: LOBO_PATH, radio: [RADIO.x, RADIO.z] },
  isBehindSecretDoor,
  chart: {
    bounds: { left: -21, right: 31, back: -18, front: 41 },
    shoreDistance,
    building: { ...BUILDING, front: 0.4 },
    rooms: [INTERIOR.hall, INTERIOR.nook, INTERIOR.casino, INTERIOR.club],
    dock: [
      { left: DOCK.left, right: DOCK.right, back: -4.9, front: DOCK.end },
      { ...DOCK.platform, back: DOCK.end, front: DOCK.platform.end },
    ],
  },
  sounds: {
    radio: { x: RADIO.x, y: DOCK.platform.height + 0.6, z: RADIO.z },
    club: { x: -7.25, y: 1.6, z: -14.6 },
    isIndoors,
    isInClub: (x, z) => isIndoors(x, z) && x < INTERIOR.club.right,
  },
  fog: { color: "#8f9c78", near: 30, far: 130 },
  // The forest around the pond hides part of the sky.
  environmentIntensity: SKY_GLOW,
};

export default function CafeDelBosque(props: GameProps) {
  return <Game definition={DEFINITION} {...props} />;
}
