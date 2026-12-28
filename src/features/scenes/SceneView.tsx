"use client";

import dynamic from "next/dynamic";

/** Keeps Three.js out of the server render and out of the menu bundle. */
export const SceneView = dynamic(() => import("./PlaceholderScene"), {
  ssr: false,
});
