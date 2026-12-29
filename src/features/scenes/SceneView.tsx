"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { GameProps } from "@/features/game/client/Game";
import { Loading } from "@/features/game/client/Loading";
import type { AvailableSceneId } from "./registry";

/** Each scene is its own chunk, downloaded only when the player opens it. */
const VIEWS: Record<AvailableSceneId, ComponentType<GameProps>> = {
  "cafe-del-bosque": dynamic(() => import("./cafe-del-bosque"), {
    ssr: false,
    loading: Loading,
  }),
};

interface SceneViewProps extends GameProps {
  sceneId: AvailableSceneId;
}

export function SceneView({ sceneId, ...props }: SceneViewProps) {
  const View = VIEWS[sceneId];
  return <View {...props} />;
}
