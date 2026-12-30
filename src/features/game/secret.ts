/** What has been done in the hidden room. No Three.js here: the tests run it. */

/** How long the flask distorts the view, and how long sight takes to come back. */
export const TRIP_SECONDS = 10;
export const RECOVERY_SECONDS = 2.5;
export const SMOKE_SECONDS = 7;
/** A picked plant flowers again after this. */
export const REGROW_MS = 90_000;
/** Flowers that fit in a pocket. */
export const POCKET = 9;

/**
 * Each browser keeps its own and forgets it on reload. Times are wall clock, so
 * that they last the same with the tab in the background.
 */
export class Secret {
  isOpen = false;
  flowers = 0;
  private readonly pickedAt = new Map<number, number>();
  private drunkAt = -Infinity;
  private litAt = -Infinity;

  open() {
    this.isOpen = true;
  }

  isBare(plant: number, now: number) {
    return now - (this.pickedAt.get(plant) ?? -Infinity) < REGROW_MS;
  }

  pick(plant: number, now: number) {
    if (this.flowers >= POCKET || this.isBare(plant, now)) return false;
    this.pickedAt.set(plant, now);
    this.flowers++;
    return true;
  }

  /** The flask. Not again until sight is back. */
  drink(now: number) {
    if (this.tripLevel(now) > 0 || now === this.drunkAt) return false;
    this.drunkAt = now;
    return true;
  }

  /** Strength of the distortion, from 0 to 1. */
  tripLevel(now: number) {
    const seconds = (now - this.drunkAt) / 1000;
    if (seconds < TRIP_SECONDS) return Math.min(1, seconds / 0.5);
    return Math.max(0, 1 - (seconds - TRIP_SECONDS) / RECOVERY_SECONDS);
  }

  /** Smoking takes a flower. */
  light(now: number) {
    if (this.flowers === 0 || this.smokeSeconds(now) !== null) return false;
    this.flowers--;
    this.litAt = now;
    return true;
  }

  /** Seconds since it was lit, or null when nothing is being smoked. */
  smokeSeconds(now: number): number | null {
    const seconds = (now - this.litAt) / 1000;
    return seconds < SMOKE_SECONDS ? seconds : null;
  }
}
