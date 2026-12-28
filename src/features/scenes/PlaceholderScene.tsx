"use client";

import { Sky } from "@react-three/drei";
import {
  FixedCameraCanvas,
  type FixedCamera,
} from "@/components/three/FixedCameraCanvas";

const CAMERA: FixedCamera = {
  position: [0, 1.7, 0],
  lookAt: [0, 2.2, -20],
  fov: 55,
};

/** Neutral sky and water, shown until a scene is modelled from its photos. */
export default function PlaceholderScene() {
  return (
    <FixedCameraCanvas camera={CAMERA} frameloop="demand">
      <Sky sunPosition={[-40, 7, -100]} turbidity={6} rayleigh={1.6} />
      <hemisphereLight args={["#dcefff", "#2d5a4c", 1.4]} />
      <directionalLight position={[-40, 14, -100]} intensity={2} />
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[900, 900]} />
        <meshStandardMaterial color="#2f7d78" roughness={0.35} />
      </mesh>
    </FixedCameraCanvas>
  );
}
