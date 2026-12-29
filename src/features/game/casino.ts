/** Casino rules. Everything is virtual: Wasabi Points and fish, never money. */

/**
 * Sections of the wheel in order, each with the same chance. Zero loses the
 * stake; any other number multiplies it. To change the rewards, edit this list.
 */
export const WHEEL = [1.4, 0, 1.6, 0, 1.4, 0, 2, 0, 1.6, 0, 1.4, 1.8] as const;

/** Whole turns of a spin and how it slows down: 1 would stop at once. */
export const WHEEL_TURNS = 6;
export const WHEEL_SLOWDOWN = 3.2;

/** Colour of each prize, on the wheel and in its panel. */
export const PRIZE_COLORS: Record<string, string> = {
  "0": "#1d2b27", "1.4": "#2f7d5c", "1.6": "#c2512f", "1.8": "#d59a2b", "2": "#bcd65f",
};

/** Points allowed in one bet. */
export const POINTS_BET = { min: 5, max: 500 } as const;

/** What can be staked. A new kind also needs its branch in `place_bet`. */
export const STAKES = {
  points: { name: "Wasabi Points" },
  fish: { name: "Un pez" },
} as const;

export type StakeKind = keyof typeof STAKES;

/** What comes back: nothing, or the stake times the prize. `place_bet` rounds the same way. */
export const payout = (stake: number, multiplier: number) => Math.round(stake * multiplier);

/** Each prize with the sections that pay it, from none to the highest. */
export const PRIZES = [...new Set<number>(WHEEL)]
  .sort((a, b) => a - b)
  .map((multiplier) => ({ multiplier, sections: WHEEL.filter((prize) => prize === multiplier).length }));
