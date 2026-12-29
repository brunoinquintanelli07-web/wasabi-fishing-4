"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useLayoutEffect, useState, type ReactNode } from "react";
import { MathUtils, PerspectiveCamera } from "three";

type Vec3 = [x: number, y: number, z: number];

export interface FixedCamera {
  position: Vec3;
  lookAt: Vec3;
  /** Replaces `lookAt` on portrait screens, which show a narrower slice. */
  portraitLookAt?: Vec3;
  /** Vertical field of view in degrees, on landscape screens. */
  fov: number;
}

/** On narrow screens the view opens vertically to keep this width, in degrees. */
const MIN_HORIZONTAL_FOV = 58;
const MAX_VERTICAL_FOV = 78;

function aim(
  camera: PerspectiveCamera,
  { position, lookAt, portraitLookAt = lookAt, fov }: FixedCamera,
  aspect: number,
) {
  const halfWidth = Math.tan(MathUtils.degToRad(MIN_HORIZONTAL_FOV) / 2);
  const needed = MathUtils.radToDeg(2 * Math.atan(halfWidth / aspect));
  camera.position.set(...position);
  camera.lookAt(...(aspect < 1 ? portraitLookAt : lookAt));
  camera.fov = Math.min(MAX_VERTICAL_FOV, Math.max(fov, needed));
  camera.updateProjectionMatrix();
}

function CameraRig({ view }: { view: FixedCamera }) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);

  useLayoutEffect(() => {
    if (camera instanceof PerspectiveCamera) {
      aim(camera, view, size.width / size.height);
    }
  }, [camera, size, view]);

  return null;
}

interface FixedCameraCanvasProps {
  camera: FixedCamera;
  shadows?: boolean;
  children: ReactNode;
}

/** Shared canvas for every scene: first-person camera that never moves. */
export function FixedCameraCanvas({
  camera,
  shadows = false,
  children,
}: FixedCameraCanvasProps) {
  // High-density screens drop to one pixel per point if frames take too long.
  const [maxDpr, setMaxDpr] = useState(1.5);

  return (
    <Canvas
      camera={{ position: camera.position, fov: camera.fov, near: 0.1, far: 400 }}
      dpr={[1, maxDpr]}
      shadows={shadows && "percentage"}
    >
      <PerformanceMonitor onDecline={() => setMaxDpr(1)} />
      <CameraRig view={camera} />
      {children}
    </Canvas>
  );
}
