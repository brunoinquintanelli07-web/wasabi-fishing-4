"use client";

import { Canvas } from "@react-three/fiber";
import type { ReactNode } from "react";

type Vec3 = [x: number, y: number, z: number];

export interface FixedCamera {
  position: Vec3;
  lookAt: Vec3;
  fov: number;
}

interface FixedCameraCanvasProps {
  camera: FixedCamera;
  /** "demand" renders only on change; use "always" for animated scenes. */
  frameloop?: "always" | "demand";
  children: ReactNode;
}

/** Shared canvas for every scene: first-person camera that never moves. */
export function FixedCameraCanvas({
  camera,
  frameloop = "always",
  children,
}: FixedCameraCanvasProps) {
  return (
    <Canvas
      camera={{ position: camera.position, fov: camera.fov }}
      dpr={[1, 1.75]}
      frameloop={frameloop}
      onCreated={(state) => state.camera.lookAt(...camera.lookAt)}
    >
      {children}
    </Canvas>
  );
}
