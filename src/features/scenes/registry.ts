/**
 * Scene metadata only. Geometry lives in one folder per scene and is loaded on
 * demand, so listing scenes never pulls Three.js into the bundle.
 */
export const SCENES = [
  { id: "cafe-del-bosque", name: "Café del Bosque" },
  { id: "casa-del-rio", name: "Casa del Río de Wasabi" },
  { id: "hotel-nirvana", name: "Hotel Nirvana — Casa de Lulú" },
] as const;

export type SceneDefinition = (typeof SCENES)[number];
export type SceneId = SceneDefinition["id"];
