/** Casino rules. Everything is virtual: Wasabi Points and fish, never money. */

/**
 * Sections of the wheel in order, each with the same chance. Zero loses the
 * stake; any other number multiplies it. To change the rewards, edit this list.
 */
export const WHEEL = [1.4, 0, 1.6, 0, 1.4, 0, 2, 0, 1.6, 0, 1.4, 1.8] as const;

/** Points allowed in one bet. */
export const POINTS_BET = { min: 5, max: 500 } as const;

/** What can be staked. A new kind also needs its branch in `place_bet`. */
export const STAKES = {
  points: { name: "Wasabi Points" },
  fish: { name: "Un pez" },
} as const;

export type StakeKind = keyof typeof STAKES;

/** What comes back: nothing, or the stake times the prize. */
export const payout = (stake: number, multiplier: number) => Math.round(stake * multiplier);

export const winChance = WHEEL.filter((prize) => prize > 0).length / WHEEL.length;
