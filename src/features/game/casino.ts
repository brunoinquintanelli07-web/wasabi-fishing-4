/** Casino rules. Everything is virtual: Wasabi Points and fish, never money. */

/** Points allowed in one bet. */
export const POINTS_BET = { min: 5, max: 500 } as const;

/** The most that one turn gives back, so that one lucky number does not decide the ranking. */
export const MAX_PRIZE = 2000;

/** What can be staked. A new kind also needs its branch in `place_bet`. */
export const STAKES = {
  points: { name: "Wasabi Points" },
  fish: { name: "Un pez" },
} as const;

export type StakeKind = keyof typeof STAKES;

export const GAMES = { roulette: "Ruleta", slots: "Tragamonedas" } as const;
export type Game = keyof typeof GAMES;

// --- Roulette -------------------------------------------------------------------

/** Numbers in the order in which they go round a European roulette. */
export const WHEEL = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5,
  24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
] as const;

/** Whole turns of a spin and how it slows down: 1 would stop at once. */
export const WHEEL_TURNS = 6;
export const WHEEL_SLOWDOWN = 3.2;

const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const colorOf = (number: number) => (number === 0 ? "green" : RED.has(number) ? "red" : "black");
export const POCKET_COLORS = { green: "#2f7d46", red: "#b4372a", black: "#17231f" } as const;

export interface RouletteBet {
  id: string;
  name: string;
  /** What a stake of 1 gives back when it wins. */
  pays: number;
  wins: (number: number) => boolean;
}

const bet = (id: string, name: string, pays: number, wins: RouletteBet["wins"]): RouletteBet =>
  ({ id, name, pays, wins });

export const ROULETTE_BETS: RouletteBet[] = [
  bet("red", "Rojo", 2, (n) => colorOf(n) === "red"),
  bet("black", "Negro", 2, (n) => colorOf(n) === "black"),
  bet("even", "Par", 2, (n) => n > 0 && n % 2 === 0),
  bet("odd", "Impar", 2, (n) => n % 2 === 1),
  bet("low", "1 a 18", 2, (n) => n >= 1 && n <= 18),
  bet("high", "19 a 36", 2, (n) => n >= 19),
  bet("d1", "1.ª docena", 3, (n) => n >= 1 && n <= 12),
  bet("d2", "2.ª docena", 3, (n) => n >= 13 && n <= 24),
  bet("d3", "3.ª docena", 3, (n) => n >= 25),
  ...Array.from({ length: 37 }, (_, k) => bet(`n${k}`, `Pleno al ${k}`, 36, (n) => n === k)),
];

export const findRouletteBet = (id: unknown) => ROULETTE_BETS.find((it) => it.id === id);

// --- Slot machine ---------------------------------------------------------------

/** Three equal symbols pay `three`; exactly two pay `pair`. */
export const SYMBOLS = {
  wasabi: { name: "Wasabi", three: 50, pair: 6 },
  dorado: { name: "Dorado", three: 25, pair: 3 },
  mojarra: { name: "Mojarra", three: 12, pair: 1.5 },
  boya: { name: "Boya", three: 10, pair: 1.5 },
  anzuelo: { name: "Anzuelo", three: 8, pair: 1.5 },
  pan: { name: "Pan", three: 6, pair: 0 },
} as const;

export type SlotSymbol = keyof typeof SYMBOLS;

/** Stops of each reel, the same on the three: a symbol shows as often as it is here. */
export const REEL: readonly SlotSymbol[] = [
  "wasabi", "pan", "mojarra", "boya", "dorado", "anzuelo", "pan", "mojarra",
  "boya", "anzuelo", "pan", "dorado", "mojarra", "boya", "anzuelo", "pan",
];
export const REELS = 3;

/** The stops of the three reels travel as one number, in base REEL.length. */
export const stopsOf = (section: number) =>
  Array.from({ length: REELS }, (_, i) => Math.floor(section / REEL.length ** i) % REEL.length);
export const symbolsOf = (section: number) => stopsOf(section).map((stop) => REEL[stop]);

function slotsPays(section: number): number {
  const [a, b, c] = symbolsOf(section);
  if (a === b && b === c) return SYMBOLS[a].three;
  const pair = a === b || a === c ? a : b === c ? b : null;
  return pair ? SYMBOLS[pair].pair : 0;
}

// --- Both -----------------------------------------------------------------------

/** How many results each game has, all with the same chance. */
export const OUTCOMES: Record<Game, number> = { roulette: WHEEL.length, slots: REEL.length ** REELS };

/** Whether a game accepts this choice: only the roulette has one. */
export const isChoice = (game: Game, choice: unknown) =>
  game === "slots" ? choice === undefined : findRouletteBet(choice) !== undefined;

/** Times the stake that a result gives back: 0 loses it. */
export function pays(game: Game, choice: string | undefined, section: number): number {
  if (game === "slots") return slotsPays(section);
  const chosen = findRouletteBet(choice)!;
  return chosen.wins(WHEEL[section]) ? chosen.pays : 0;
}

/** What comes back. `place_bet` rounds and limits the same way. */
export const payout = (stake: number, multiplier: number) =>
  Math.min(MAX_PRIZE, Math.round(stake * multiplier));
