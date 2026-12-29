export interface RankedPlayer {
  id: string;
  username: string;
  points: number;
  /** Shared by players with the same points. Null until the first point. */
  position: number | null;
}

export interface Catch {
  id: number;
  player: string;
  species: string;
  /** Path under /public. */
  illustration: string;
  weightGrams: number;
  /** Coins and points that the fish gives when it is sold. */
  value: number;
  /** Kept in the backpack until it is sold, or lost in the casino. */
  status: "kept" | "sold" | "lost";
  /** ISO 8601. */
  caughtAt: string;
}

/** Response of GET /api/scoreboard. */
export interface Scoreboard {
  playerId: string;
  ranking: RankedPlayer[];
  catches: Catch[];
}
