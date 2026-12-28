"use client";

import dynamic from "next/dynamic";

/** Keeps Three.js out of the server render and the initial bundle. */
export const HomeBackdropLoader = dynamic(() => import("./HomeBackdrop"), {
  ssr: false,
});
