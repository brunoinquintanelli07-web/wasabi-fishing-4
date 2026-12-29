import {
  DoubleSide,
  MeshLambertMaterial,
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

function foliage(map: Texture, time: IUniform<number>, sway: number) {
  const material = new MeshLambertMaterial({
    map,
    vertexColors: true,
    side: DoubleSide,
    alphaTest: 0.4,
    // Smooths the leaf edges with the canvas multisampling.
    alphaToCoverage: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.time = time;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float time;")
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
    // Leaf cards carry the normals of the crown, whichever side is visible.
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;",
    );
  };
  return material;
}

export function createMaterials(time: IUniform<number>) {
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
    trim: new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }),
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
    leaves: foliage(createLeafTexture(), time, 0.004),
    grass: foliage(createGrassTexture(), time, 0.045),
  };
  return materials;
}

export type Materials = ReturnType<typeof createMaterials>;
