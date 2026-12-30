/**
 * The cakes of GORDA GAMARRA. The browser shows them and the server charges
 * them. A cake is kept with the baits of the player, under its own id.
 */

export interface Cake {
  id: string;
  name: string;
  description: string;
  /** Coins each. */
  price: number;
  /** Sponge, frosting and what goes on top, to draw it. */
  colors: [sponge: string, frosting: string, topping: string];
}

export const CAKES = [
  {
    id: "torta-chaja", name: "Chajá", price: 18,
    description: "Bizcochuelo, merengue, duraznos y crema. La de Paysandú.",
    colors: ["#f0d29a", "#fff6e3", "#f0a13c"],
  },
  {
    id: "torta-rogel", name: "Rogel", price: 22,
    description: "Capas crocantes con dulce de leche y merengue.",
    colors: ["#b87333", "#e9c48c", "#fdf7ea"],
  },
  {
    id: "torta-frutilla", name: "Torta de frutillas", price: 25,
    description: "Crema y frutillas, para cualquier ocasión.",
    colors: ["#f2cf9b", "#f7a8b8", "#c8243c"],
  },
  {
    id: "torta-chocolate", name: "Torta de chocolate", price: 30,
    description: "Húmeda, con ganache. La más pedida.",
    colors: ["#4a2718", "#2e160d", "#7b4a2e"],
  },
  {
    id: "torta-lemon", name: "Lemon pie", price: 20,
    description: "Ácida y dulce, con el merengue dorado.",
    colors: ["#c99a55", "#f7e06a", "#fff3d6"],
  },
  {
    id: "torta-selva", name: "Selva negra", price: 40,
    description: "Chocolate, crema y cerezas. La de los cumpleaños.",
    colors: ["#3b1f14", "#fbf3e4", "#8f1022"],
  },
] as const satisfies readonly Cake[];

export type CakeId = (typeof CAKES)[number]["id"];

export const findCake = (id: string) => CAKES.find((cake) => cake.id === id);

/** The cheapest one that the player has: the one to give away. */
export function spareCake(cakes: Partial<Record<CakeId, number>>): Cake | undefined {
  return CAKES.filter(({ id }) => (cakes[id] ?? 0) > 0).sort((a, b) => a.price - b.price)[0];
}
