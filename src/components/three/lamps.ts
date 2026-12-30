import { Box3, Color, ShaderChunk, Vector3, type IUniform, type MeshStandardMaterial } from "three";

const LAMPS = 16;

export interface Lamp {
  position: Vector3;
  color: Color;
  intensity: number;
  /** Metres until its light fades out. */
  reach: number;
  /** Walls stop the light: it only touches what is inside this box. */
  room: Box3;
}

/**
 * Lights of an interior. Scene lights are evaluated by every material, so a
 * dozen of them would also slow down the whole forest. These exist only in the
 * materials given to `light`, which in turn ignore the sun and the sky.
 */
export class LampLighting {
  readonly lamps: Lamp[] = [];
  private readonly uniforms: Record<string, IUniform> = {
    lampPosition: { value: Array.from({ length: LAMPS }, () => new Vector3()) },
    lampColor: { value: Array.from({ length: LAMPS }, () => new Color(0, 0, 0)) },
    lampReach: { value: new Float32Array(LAMPS).fill(1) },
    lampMin: { value: Array.from({ length: LAMPS }, () => new Vector3()) },
    lampMax: { value: Array.from({ length: LAMPS }, () => new Vector3()) },
    lampAmbient: { value: new Color("#a88a6c") },
    lampFloor: { value: 0 },
  };

  private readonly lit = new WeakSet<MeshStandardMaterial>();

  constructor(floor: number, ambient?: string) {
    this.uniforms.lampFloor.value = floor;
    if (ambient) (this.uniforms.lampAmbient.value as Color).set(ambient);
  }

  add(lamp: Lamp): Lamp {
    if (this.lamps.length === LAMPS) throw new Error("Too many lamps");
    this.lamps.push(lamp);
    return lamp;
  }

  /** Copies the lamps to the shaders. Call it after moving or dimming one. */
  update() {
    const { lampPosition, lampColor, lampReach, lampMin, lampMax } = this.uniforms;
    this.lamps.forEach((lamp, i) => {
      lampPosition.value[i].copy(lamp.position);
      lampColor.value[i].copy(lamp.color).multiplyScalar(lamp.intensity);
      lampReach.value[i] = lamp.reach;
      lampMin.value[i].copy(lamp.room.min);
      lampMax.value[i].copy(lamp.room.max);
    });
  }

  light<T extends MeshStandardMaterial>(material: T): T {
    // Several meshes may share one material.
    if (this.lit.has(material)) return material;
    this.lit.add(material);
    const before = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer);
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vLampWorld;")
        .replace(
          "#include <project_vertex>",
          "#include <project_vertex>\nvLampWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;",
        );
      const [setup] = ShaderChunk.lights_fragment_begin.split("IncidentLight directLight;");
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          /* glsl */ `#include <common>
          varying vec3 vLampWorld;
          uniform vec3 lampPosition[${LAMPS}], lampColor[${LAMPS}];
          uniform vec3 lampMin[${LAMPS}], lampMax[${LAMPS}], lampAmbient;
          uniform float lampReach[${LAMPS}], lampFloor;`,
        )
        .replace(
          "#include <lights_fragment_begin>",
          /* glsl */ `${setup}
          IncidentLight directLight;
          vec3 worldNormal = inverseTransformDirection(normal, viewMatrix);
          // Corners by the floor receive less light.
          float open = mix(0.5, 1.0, smoothstep(0.0, 0.7, vLampWorld.y - lampFloor + max(worldNormal.y, 0.0)));
          for (int i = 0; i < ${LAMPS}; i++) {
            if (any(lessThan(vLampWorld, lampMin[i])) || any(greaterThan(vLampWorld, lampMax[i]))) continue;
            vec3 toLamp = lampPosition[i] - vLampWorld;
            float away = length(toLamp);
            // Lamps that add nothing here: too far or behind the surface.
            if (away >= lampReach[i]) continue;
            #ifndef USE_CLEARCOAT
              if (dot(worldNormal, toLamp) <= 0.0) continue;
            #endif
            float fade = 1.0 - smoothstep(lampReach[i] * 0.4, lampReach[i], away);
            directLight.color = lampColor[i] * fade * open / (0.35 + away * away);
            directLight.direction = normalize((viewMatrix * vec4(toLamp / away, 0.0)).xyz);
            directLight.visible = true;
            RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          }
          vec3 irradiance = lampAmbient * open * (0.8 + 0.2 * worldNormal.y);
          vec3 radiance = vec3(0.0);
          vec3 clearcoatRadiance = vec3(0.0);`,
        );
    };
    material.customProgramCacheKey = () => `lamps ${before.toString()}`;
    return material;
  }
}
