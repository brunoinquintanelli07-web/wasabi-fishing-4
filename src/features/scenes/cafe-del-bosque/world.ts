import {
  DirectionalLight,
  Group,
  HemisphereLight,
  PMREMGenerator,
  Scene,
  Vector2,
  type Texture,
  type WebGLRenderer,
} from "three";
import { PondWater } from "@/components/three/PondWater";
import { createSky } from "@/components/three/sky";
import { createBuilding } from "./building";
import { createDock } from "./dock";
import { CAMERA, SUN } from "./layout";
import { createMaterials } from "./materials";
import { createTerrain } from "./terrain";
import { createVegetation } from "./vegetation";

export interface World {
  root: Group;
  environment: Texture;
  update: (time: number) => void;
}

function createSun(): DirectionalLight {
  const sun = new DirectionalLight("#ffd7a3", 4);
  sun.position.copy(SUN).multiplyScalar(60);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, {
    left: -30, right: 30, top: 26, bottom: -26, near: 1, far: 130,
  });
  return sun;
}

/** Builds the whole scene in code: there are no models or images to download. */
export function createWorld(renderer: WebGLRenderer): World {
  const time = { value: 0 };
  const materials = createMaterials(time);
  const root = new Group();

  const skyScene = new Scene();
  skyScene.add(createSky(SUN));
  const generator = new PMREMGenerator(renderer);
  const environment = generator.fromScene(skyScene, 0, 1, 400).texture;
  generator.dispose();

  const water = new PondWater({
    size: 110,
    color: "#37361a",
    sunDirection: SUN,
    heading: new Vector2(
      CAMERA.lookAt[0] - CAMERA.position[0],
      CAMERA.lookAt[2] - CAMERA.position[2],
    ),
    resolution: 1024,
    interval: 3,
  });
  water.position.set(4, 0, 12);

  root.add(
    createSky(SUN),
    new HemisphereLight("#c2d6ec", "#5a5432", 0.85),
    createSun(),
    createTerrain(),
    createBuilding(materials),
    createDock(materials),
    createVegetation(materials),
    water,
  );

  // Nothing that casts a shadow moves, so one shadow pass is enough.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  return {
    root,
    environment,
    update(seconds) {
      time.value = seconds;
      water.update(seconds);
    },
  };
}
