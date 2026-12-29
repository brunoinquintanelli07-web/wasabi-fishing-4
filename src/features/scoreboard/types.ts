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
  /** Path under /public, or null when the species has no drawing yet. */
  illustration: string | null;
  weightGrams: number;
  points: number;
  /** ISO 8601. */
  caughtAt: string;
}

/** Response of GET /api/scoreboard. */
export interface Scoreboard {
  playerId: string;
  ranking: RankedPlayer[];
  catches: Catch[];
}
