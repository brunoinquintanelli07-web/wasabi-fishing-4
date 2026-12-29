/**
 * Every fish, bait and rod, with the numbers that balance the game. The browser
 * uses it to show them and the server to decide, so both always agree.
 */

export interface Bait {
  id: string;
  name: string;
  description: string;
  /** Coins per unit. */
  price: number;
  /** Units per purchase. */
  pack: number;
  /** The free bait never runs out, so nobody is left unable to fish. */
  unlimited?: true;
  /**
   * Fished without a float: fish attack it while the player reels it in. It is
   * not eaten, and only a broken line loses it.
   */
  isLure?: true;
  /** Shortens the wait for a bite. 1 is the slowest. */
  appeal: number;
}

export const BAITS = [
  {
    id: "pan", name: "Miga de pan", price: 0, pack: 0, unlimited: true, appeal: 1,
    description: "Nunca se termina. Tienta a los peces chicos.",
  },
  {
    id: "lombriz", name: "Lombriz", price: 3, pack: 5, appeal: 1.25,
    description: "La preferida de bagres y castañetas.",
  },
  {
    id: "maiz", name: "Maíz", price: 4, pack: 5, appeal: 1.2,
    description: "Para boga y pejerrey.",
  },
  {
    id: "mojarra", name: "Carnada viva", price: 9, pack: 5, appeal: 1.35,
    description: "Una mojarra viva. La buscan tarariras y surubíes.",
  },
  {
    id: "senuelo", name: "Señuelo de río", price: 60, pack: 1, isLure: true, appeal: 1.5,
    description: "Va sin boya: tiralo y traelo. No se gasta, pero lo perdés si se corta la tanza.",
  },
] as const satisfies readonly Bait[];

export type BaitId = (typeof BAITS)[number]["id"];

export interface Rod {
  id: string;
  name: string;
  description: string;
  price: number;
  /** Longest cast, in metres. */
  reach: number;
  /** Pull that brings the line to its limit. */
  strength: number;
  /** Metres of line recovered per second. */
  speed: number;
  color: string;
}

export const RODS = [
  {
    id: "mojarrera", name: "Mojarrera de caña", price: 0,
    description: "Caña tacuara y tanza fina. La primera de todos.",
    reach: 9, strength: 1, speed: 1.5, color: "#b8925a",
  },
  {
    id: "telescopica", name: "Telescópica", price: 90,
    description: "Fibra liviana. Aguanta bagres y bogas chicas.",
    reach: 12, strength: 1.7, speed: 1.75, color: "#2f5d50",
  },
  {
    id: "spinning", name: "Spinning de grafito", price: 320,
    description: "Rápida y sensible, para tarariras.",
    reach: 15, strength: 2.7, speed: 2.05, color: "#8d2f2a",
  },
  {
    id: "baitcasting", name: "Baitcasting", price: 950,
    description: "Nervio y reel frontal para pelear dorados.",
    reach: 18, strength: 4.1, speed: 2.3, color: "#27405e",
  },
  {
    id: "surubicera", name: "Surubicera", price: 2400,
    description: "Multifilamento y carbono. No hay pez del río que la quiebre.",
    reach: 22, strength: 6, speed: 2.55, color: "#1c1c20",
  },
] as const satisfies readonly Rod[];

export type RodId = (typeof RODS)[number]["id"];

export type Rarity = "común" | "poco común" | "rara" | "legendaria";

export const RARITY_WEIGHT: Record<Rarity, number> = {
  común: 100,
  "poco común": 42,
  rara: 14,
  legendaria: 4,
};

export interface Species {
  id: string;
  name: string;
  scientificName: string;
  rarity: Rarity;
  /** Grams. */
  weight: [min: number, max: number];
  /** Coins for any specimen, plus coins per kilogram. */
  price: { base: number; perKilo: number };
  /** 0..1: how hard it runs and how quickly it shakes the hook off. */
  difficulty: number;
  /** Metres from the dock where it starts to appear. */
  distance: number;
  /** How much it likes each bait. Zero never bites. */
  baits: Record<BaitId, number>;
}

/** Freshwater fish that live in Uruguay. */
export const SPECIES = [
  {
    id: "mojarra", name: "Mojarra", scientificName: "Psalidodon eigenmanniorum",
    rarity: "común", weight: [15, 90], price: { base: 3, perKilo: 30 },
    difficulty: 0.05, distance: 0,
    baits: { pan: 1.4, lombriz: 0.7, maiz: 0.6, mojarra: 0, senuelo: 0.05 },
  },
  {
    id: "castaneta", name: "Castañeta", scientificName: "Australoheros facetus",
    rarity: "común", weight: [40, 350], price: { base: 4, perKilo: 24 },
    difficulty: 0.15, distance: 0,
    baits: { pan: 0.6, lombriz: 1.1, maiz: 0.4, mojarra: 0.05, senuelo: 0.05 },
  },
  {
    id: "vieja-de-agua", name: "Vieja de agua", scientificName: "Hypostomus commersoni",
    rarity: "poco común", weight: [200, 1800], price: { base: 7, perKilo: 11 },
    difficulty: 0.2, distance: 0,
    baits: { pan: 0.7, lombriz: 0.8, maiz: 0.7, mojarra: 0, senuelo: 0 },
  },
  {
    id: "bagre-amarillo", name: "Bagre amarillo", scientificName: "Pimelodus maculatus",
    rarity: "común", weight: [150, 1600], price: { base: 5, perKilo: 14 },
    difficulty: 0.3, distance: 3,
    baits: { pan: 0.3, lombriz: 1.2, maiz: 0.3, mojarra: 0.4, senuelo: 0.05 },
  },
  {
    id: "bagre-negro", name: "Bagre negro", scientificName: "Rhamdia quelen",
    rarity: "poco común", weight: [300, 3500], price: { base: 7, perKilo: 13 },
    difficulty: 0.38, distance: 4,
    baits: { pan: 0.15, lombriz: 1.2, maiz: 0.1, mojarra: 0.8, senuelo: 0.1 },
  },
  {
    id: "pejerrey", name: "Pejerrey", scientificName: "Odontesthes bonariensis",
    rarity: "poco común", weight: [120, 1400], price: { base: 9, perKilo: 26 },
    difficulty: 0.35, distance: 8,
    baits: { pan: 0.25, lombriz: 0.5, maiz: 1.1, mojarra: 0.6, senuelo: 0.3 },
  },
  {
    id: "boga", name: "Boga", scientificName: "Megaleporinus obtusidens",
    rarity: "poco común", weight: [400, 5000], price: { base: 10, perKilo: 15 },
    difficulty: 0.5, distance: 7,
    baits: { pan: 0.2, lombriz: 0.4, maiz: 1.6, mojarra: 0, senuelo: 0.05 },
  },
  {
    id: "tararira", name: "Tararira", scientificName: "Hoplias argentinensis",
    rarity: "rara", weight: [600, 5500], price: { base: 16, perKilo: 20 },
    difficulty: 0.65, distance: 5,
    baits: { pan: 0, lombriz: 0.3, maiz: 0, mojarra: 2.4, senuelo: 1.7 },
  },
  {
    id: "dorado", name: "Dorado", scientificName: "Salminus brasiliensis",
    rarity: "rara", weight: [1500, 14000], price: { base: 30, perKilo: 21 },
    difficulty: 0.9, distance: 12,
    baits: { pan: 0, lombriz: 0.03, maiz: 0, mojarra: 1, senuelo: 2.6 },
  },
  {
    id: "surubi", name: "Surubí pintado", scientificName: "Pseudoplatystoma corruscans",
    rarity: "legendaria", weight: [4000, 38000], price: { base: 60, perKilo: 18 },
    difficulty: 0.8, distance: 14,
    baits: { pan: 0, lombriz: 0.05, maiz: 0, mojarra: 3, senuelo: 0.8 },
  },
] as const satisfies readonly Species[];

export type SpeciesId = (typeof SPECIES)[number]["id"];

export const findBait = (id: string): Bait | undefined =>
  BAITS.find((bait) => bait.id === id);
export const findRod = (id: string): Rod | undefined =>
  RODS.find((rod) => rod.id === id);
export const findSpecies = (id: string): Species | undefined =>
  SPECIES.find((species) => species.id === id);

/** Coins paid for a fish. It also earns this many permanent points. */
export function fishValue(species: Species, grams: number): number {
  return Math.round(species.price.base + (species.price.perKilo * grams) / 1000);
}

/** Picture of a rod or a bait. */
export const pictureOf = (equipmentId: string) => `/equipo/${equipmentId}.svg`;

export const illustrationOf = (speciesId: string) => `/peces/${speciesId}.svg`;
