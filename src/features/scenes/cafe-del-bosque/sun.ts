import { Vector3 } from "three";

/** Afternoon sun, in front of the façade and to its left. */
export const SUN = new Vector3(-0.36, 0.47, 0.8).normalize();
export const SUNLIGHT = { color: "#ffd7a3", intensity: 4 };
/** Light of the rest of the sky, and what the ground returns. */
export const SKYLIGHT = { sky: "#c2d6ec", ground: "#5a5432", intensity: 0.85 };
/** Strength of the light that comes from the picture of the sky. */
export const SKY_GLOW = 0.5;
