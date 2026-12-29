"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { AvailableSceneId } from "./registry";
import styles from "./SceneView.module.css";

function Loading() {
  return (
    <p className={styles.loading} role="status">
      Cargando escenario…
    </p>
  );
}

/** Each scene is its own chunk, downloaded only when the player opens it. */
const VIEWS: Record<AvailableSceneId, ComponentType> = {
  "cafe-del-bosque": dynamic(() => import("./cafe-del-bosque"), {
    ssr: false,
    loading: Loading,
  }),
};

export function SceneView({ sceneId }: { sceneId: AvailableSceneId }) {
  const View = VIEWS[sceneId];
  return <View />;
}
