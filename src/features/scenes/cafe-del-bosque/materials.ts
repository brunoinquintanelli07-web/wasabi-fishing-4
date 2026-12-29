import {
  Color,
  DoubleSide,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type IUniform,
  type Texture,
} from "three";
import {
  createConcreteTexture,
  createGrassTexture,
  createLeafTexture,
  createWoodTexture,
} from "@/components/three/textures";
import { SKY_GLOW, SKYLIGHT, SUN, SUNLIGHT } from "./sun";

/** Darkens and greens whatever touches the water, as in the photos. */
function addWaterline(material: MeshStandardMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWaterline;")
      .replace(
        "#include <project_vertex>",
        "#include <project_vertex>\nvWaterline = (modelMatrix * vec4(transformed, 1.0)).xyz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWaterline;")
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        float ragged = sin(vWaterline.x * 23.0) * sin(vWaterline.x * 7.3 + vWaterline.z * 19.0);
        float wet = 1.0 - smoothstep(0.03, 0.20 + 0.10 * ragged, vWaterline.y);
        float moss = wet * smoothstep(0.0, 0.07, vWaterline.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.095, 0.022), 0.75 * moss);
        diffuseColor.rgb *= mix(1.0, 0.45, 1.0 - smoothstep(0.0, 0.05, vWaterline.y));`,
      );
  };
  return material;
}

const lit = ({ intensity }: { intensity: number }, color: string) => ({
  value: new Color(color).multiplyScalar(intensity / Math.PI),
});

/**
 * A card of leaves has one normal, the one of the crown, whichever side is
 * seen. So its light is worked out at the corners and not at every pixel: the
 * image is the same and the forest, which covers itself many times, costs less.
 */
function foliage(map: Texture, time: IUniform<number>, environment: Texture, sway: number) {
  const material = new MeshBasicMaterial({
    map,
    vertexColors: true,
    side: DoubleSide,
    alphaTest: 0.4,
    // Smooths the leaf edges with the canvas multisampling.
    alphaToCoverage: true,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      time,
      sun: { value: SUN },
      sunlight: lit(SUNLIGHT, SUNLIGHT.color),
      skylight: lit(SKYLIGHT, SKYLIGHT.sky),
      groundlight: lit(SKYLIGHT, SKYLIGHT.ground),
      environment: { value: environment },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        uniform float time;
        uniform vec3 sun;
        uniform vec3 sunlight;
        uniform vec3 skylight;
        uniform vec3 groundlight;
        uniform samplerCube environment;`,
      )
      .replace(
        "#include <color_vertex>",
        /* glsl */ `#include <color_vertex>
        vec3 facing = normal;
        #ifdef USE_INSTANCING
          mat3 turn = mat3(instanceMatrix);
          facing = turn * (facing / vec3(dot(turn[0], turn[0]), dot(turn[1], turn[1]), dot(turn[2], turn[2])));
        #endif
        facing = normalize(mat3(modelMatrix) * facing);
        // The last level of the environment is the light that arrives from each side.
        vColor.rgb *= max(0.0, dot(facing, sun)) * sunlight
          + mix(groundlight, skylight, facing.y * 0.5 + 0.5)
          + textureLod(environment, facing, 16.0).rgb * ${SKY_GLOW.toFixed(2)};`,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float phase = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5;
        #else
          float phase = 0.0;
        #endif
        phase += dot(position, vec3(0.8, 0.6, 0.9));
        transformed.x += sin(time * 1.1 + phase) * ${sway.toFixed(3)} * position.y;
        transformed.z += cos(time * 0.8 + phase * 1.3) * ${sway.toFixed(3)} * position.y;`,
      );
  };
  return material;
}

export function createMaterials(time: IUniform<number>, environment: Texture) {
  const wood = createWoodTexture();
  const concrete = createConcreteTexture();

  const materials = {
    wood: addWaterline(
      new MeshStandardMaterial({
        ...wood,
        bumpScale: 2.2,
        vertexColors: true,
        roughness: 0.86,
      }),
    ),
    mint: new MeshStandardMaterial({
      ...wood,
      bumpScale: 0.5,
      vertexColors: true,
      roughness: 0.62,
    }),
    concrete: addWaterline(
      new MeshStandardMaterial({
        ...concrete,
        bumpScale: 1.2,
        vertexColors: true,
        roughness: 0.95,
      }),
    ),
    /** Black painted trims, dark interior and window glass. */
    trim: new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
    metal: new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.55,
    }),
    bark: new MeshStandardMaterial({
      ...wood,
      bumpScale: 6,
      vertexColors: true,
      roughness: 1,
    }),
    leaves: foliage(createLeafTexture(), time, environment, 0.004),
    grass: foliage(createGrassTexture(), time, environment, 0.045),
  };
  return materials;
}

export type Materials = ReturnType<typeof createMaterials>;
