import {
  DirectionalLight,
  Frustum,
  Group,
  HemisphereLight,
  Matrix4,
  MeshStandardMaterial,
  PMREMGenerator,
  Scene,
  type WebGLRenderer,
} from "three";
import { PondWater } from "@/components/three/PondWater";
import { createSky } from "@/components/three/sky";
import type { World } from "@/features/game/client/Stage";
import { createRadio } from "@/features/venues/radio";
import type { Music } from "@/features/venues/club";
import { createGnomes, type Dress } from "@/features/venues/gnomes";
import { createBuilding } from "./building";
import { createDock } from "./dock";
import { createInterior } from "./interior";
import { CELLAR, DOCK, facesDoor, floorHeight, INTERIOR, isIndoors, RADIO } from "./layout";
import { createMaterials } from "./materials";
import { createFishingSpots } from "./spots";
import { SKYLIGHT, SUN, SUNLIGHT } from "./sun";
import { createTerrain } from "./terrain";
import { Vegetation } from "./vegetation";

function createSun(): DirectionalLight {
  const sun = new DirectionalLight(SUNLIGHT.color, SUNLIGHT.intensity);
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
export function createWorld(renderer: WebGLRenderer, music: Music): World {
  const time = { value: 0 };
  const root = new Group();

  const skyScene = new Scene();
  skyScene.add(createSky(SUN));
  const generator = new PMREMGenerator(renderer);
  const environment = generator.fromScene(skyScene, 0, 1, 400).texture;
  generator.dispose();
  const materials = createMaterials(time, environment);

  const water = new PondWater({
    size: 110,
    color: "#37361a",
    sunDirection: SUN,
    resolution: 1024,
  });
  water.position.set(4, 0, 12);
  // The pastry shop is below the surface.
  water.keepDry(CELLAR.room.left - 0.2, CELLAR.room.back - 0.2, CELLAR.room.right + 0.2, CELLAR.stairs.top);
  // Each pixel of these two costs more than most, so they go after what covers them.
  water.renderOrder = 3;
  const sky = createSky(SUN);
  sky.renderOrder = 4;

  // The lights stay visible indoors: removing one would rebuild every shader.
  root.add(
    new HemisphereLight(SKYLIGHT.sky, SKYLIGHT.ground, SKYLIGHT.intensity),
    createSun(),
  );
  const outdoors = new Group();
  const vegetation = new Vegetation(materials);
  outdoors.add(
    sky,
    createTerrain(),
    createBuilding(materials),
    createDock(materials),
    vegetation,
    createFishingSpots(materials),
    water,
  );
  const radio = createRadio(materials.wood);
  radio.root.position.set(RADIO.x, DOCK.platform.height, RADIO.z);
  // Its front looks at the middle of the platform.
  radio.root.rotation.y = -Math.PI / 2 - 0.35;
  outdoors.add(radio.root);
  const interior = createInterior(renderer, materials, music);
  const gnomes = createGnomes();
  root.add(outdoors, interior.root, interior.lobo.root, gnomes.root);
  // Under the sky, gnomes wear plain materials; indoors, those of the lamps.
  const skins = new Map<string, MeshStandardMaterial>();
  const outside: Dress = (color) => {
    const key = color.getHexString();
    let material = skins.get(key);
    if (!material) skins.set(key, (material = new MeshStandardMaterial({ color, roughness: 0.75, envMap: environment })));
    return material;
  };
  const dressAt = ({ x, y, z }: { x: number; y: number; z: number }) =>
    y < 0 && isIndoors(x, z) ? interior.pastry.dress : isIndoors(x, z) ? interior.dress : outside;
  water.unreflected.push(interior.root);
  const frustum = new Frustum();
  const projection = new Matrix4();

  // Nothing that casts a shadow moves, so one shadow pass is enough.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  return {
    root,
    environment,
    async prepare(scene, camera) {
      // The reflection on the water needs its own version of each shader.
      root.remove(interior.root);
      renderer.setRenderTarget(water.getRenderTarget());
      renderer.compile(scene, camera);
      renderer.setRenderTarget(null);
      root.add(interior.root);
      renderer.compile(scene, camera);
      const programs = [...renderer.info.programs!] as unknown as { isReady: () => boolean }[];
      while (!programs.every((program) => program.isReady())) {
        await new Promise((resolve) => setTimeout(resolve, 30));
      }
    },
    update(seconds, delta, camera, lobo, secret, offering, crowd) {
      time.value = seconds;
      water.update(seconds);
      // Only the door joins both sides, so the hidden one is not drawn.
      frustum.setFromProjectionMatrix(
        projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
      const { x, z } = camera.position;
      const isInside = isIndoors(x, z);
      // Down in the pastry shop there is nothing of the outside to see.
      const isBelow = camera.position.y < INTERIOR.floor + 0.1;
      const isDoorSeen = !isBelow && facesDoor(x, z) && interior.isDoorSeen(frustum);
      // The first frame has them all, because it draws the shadows.
      if (!renderer.shadowMap.needsUpdate) vegetation.update(camera, frustum, isInside);
      outdoors.visible = !isBelow && (!isInside || isDoorSeen);
      interior.root.visible = isInside || isDoorSeen;
      if (interior.root.visible) interior.update(seconds, delta, frustum, camera.position, isInside, secret, offering);
      // Jere crosses both sides.
      const isLoboIn = isIndoors(lobo.x, lobo.z);
      interior.lobo.root.visible = isLoboIn ? interior.root.visible : outdoors.visible;
      interior.lobo.update(seconds, lobo, floorHeight(lobo.x, lobo.z), isLoboIn, music.beat);
      gnomes.update(crowd, seconds, delta, dressAt, (sx, sz, strength) => water.splash(sx, sz, strength));
    },
    setRadio: radio.setOn,
    spin: interior.spin,
    celebrate: interior.celebrate,
    splash: (x, z, strength) => water.splash(x, z, strength),
  };
}
