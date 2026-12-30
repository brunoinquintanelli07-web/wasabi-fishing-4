import { Vector3 } from "three";
import { retrieveLength } from "../bite";
import { findCake, spareCake } from "../cakes";
import { CROWD, Gnomes, type Ground } from "../gnomes";
import {
  colorOf,
  symbolsOf,
  SYMBOLS,
  WHEEL,
  WHEEL_SLOWDOWN,
  WHEEL_TURNS,
  type Game,
  type StakeKind,
} from "../casino";
import { BAITS, findBait, findSpecies, type SpeciesId } from "../catalog";
import {
  isTooStrong,
  kilosHeld,
  SHARK_WARNING,
  startFight,
  stepFight,
  TICKS_PER_SECOND,
  type Fight,
  type FightResult,
} from "../fight";
import { assemble, findGear, partOf, SLOT_NAMES, weakestParts, type Setup, type Slot } from "../gear";
import type { Effect } from "@/features/audio/effects";
import type { SoundSystem } from "@/features/audio/SoundSystem";
import type { Venue, VenueKind } from "@/features/venues/plans";
import { Lobo } from "../lobo";
import { POCKET, Secret } from "../secret";
import type { BetResult, FishingSpot, GameState, Point, StoredFish } from "../types";
import { act, RequestError } from "./api";
import type { Exhibit } from "./Showcase";

export type Phase =
  | "ready"
  | "charging"
  | "casting"
  | "waiting"
  | "retrieving"
  | "bite"
  | "hooking"
  | "fighting"
  | "finishing"
  | "caught";

/** Panels opened from anywhere with a key, and those of an establishment. */
export type FreePanel = "ranking" | "backpack" | "map";
export type Panel = FreePanel | "fishmonger" | "tackle" | "casino" | "slots" | "radio" | "wasabi" | "pastry" | null;

/** What a player bets, and on which game. */
export type Stake = { game: Game; choice?: string } & (
  | { kind: "points"; points: number }
  | { kind: "fish"; catchId: number }
);

/** What was bet the last time, so that the tables open as they were left. */
export interface BetMemory {
  kind: StakeKind;
  points: number;
  /** Of the roulette. */
  choice: string;
}

/** A bet that was won, while it is celebrated. */
export interface Prize extends BetResult {
  /** Of the fish that was bet. */
  speciesId?: SpeciesId;
}

/** What React shows. Values that change on every frame live in the session. */
export interface View {
  phase: Phase;
  game: GameState;
  panel: Panel;
  /** What the F key would use from here. */
  near: VenueKind | null;
  isIndoors: boolean;
  isDancing: boolean;
  /** In the hidden room, with what was picked there. */
  isInSecret: boolean;
  flowers: number;
  isSmoking: boolean;
  /** Green gnomes that are after the player. */
  gnomes: number;
  message: { text: string; bad: boolean } | null;
  caught: StoredFish | null;
  /** A bet in progress. The section is known when the server answers. */
  spin: { game: Game; section: number | null } | null;
  prize: Prize | null;
  /** A purchase, a sale or a change of equipment is being saved. */
  busy: boolean;
  signedOut: boolean;
}

/** The part of a scene that the game needs to know. */
export interface Place extends Ground {
  id: string;
  isOnDock: (x: number, z: number) => boolean;
  isFishable: (x: number, z: number) => boolean;
  venues: Venue[];
  spots: FishingSpot[];
  spotAt: (x: number, z: number) => FishingSpot | undefined;
  /** Where Jere runs, from the dance floor to the radio. */
  lobo: { path: Point[]; radio: Point };
  /** Past the hidden door. */
  isBehindSecretDoor: (x: number, z: number) => boolean;
}

const SHORTEST_CAST = 3.5;
const CHARGE_SECONDS = 1.25;
const FLIGHT_SECONDS = 1;
const MESSAGE_MS = 4500;
export const SPIN_SECONDS: Record<Game, number> = { roulette: 5, slots: 3.6 };
const PRIZE_MS = 5500;
/** Seconds between clicks of the reel of the rod. */
const REEL_CLICK = 0.11;
/** How close the player can get to Jere, in metres. */
const LOBO_ROOM = 0.5;
/** Milliseconds between kicks, and from the start of one to its hit. */
const KICK_EVERY = 550;
const KICK_HIT = 140;
/** What sounds when a phase begins. */
const PHASE_SOUNDS: Partial<Record<Phase, Effect>> = {
  casting: "cast", bite: "bite", fighting: "strike", caught: "caught",
};
/** An attack is seen for this long, even when the server answers sooner. */
const ATTACK_MS = 600;
/** Metres before the attack in which the fish swims behind the lure. */
const CHASE = 2.5;
/** Share of the walking speed with the line in the water. */
const PACE: Partial<Record<Phase, number>> = {
  casting: 0.8, waiting: 0.85, retrieving: 0.6, bite: 0.7, hooking: 0.5, fighting: 0.55, finishing: 0.5,
};
/** Line that is left on the spool when the player walks away. */
const LAST_METRES = 2;
const LURE_DEPTH = { swimming: 0.008, resting: -0.9 };

const ENDINGS: Record<Exclude<FightResult, "landed">, string> = {
  snapped: "Se cortó la tanza. Soltá cuando la tensión llegue al rojo.",
  shaken: "Se desenganchó. No dejes la línea floja tanto tiempo.",
  spooled: "Se llevó toda la línea. Hace falta un reel con más metros.",
  eaten: "¡El tiburón se comió tu pez y cortó la tanza!",
};

/** Minutes and seconds. */
export const formatClock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Tries again once. Only for requests that the server applies one time. */
const insist = <T>(request: () => Promise<T>): Promise<T> =>
  request().catch(async (error) => {
    if (error instanceof RequestError && error.signedOut) throw error;
    await wait(1200);
    return request();
  });

const multiplier = new Intl.NumberFormat("es-UY");
const COLOR_NAMES = { red: "rojo", black: "negro", green: "verde" };

/** What the roulette or the reels showed. */
export function describeOutcome({ game, section }: Pick<BetResult, "game" | "section">): string {
  if (game === "slots") return symbolsOf(section).map((symbol) => SYMBOLS[symbol].name).join(", ");
  return `Salió el ${WHEEL[section]} ${COLOR_NAMES[colorOf(WHEEL[section])]}`;
}

const kilos = new Intl.NumberFormat("es-UY", { maximumFractionDigits: 1 });

function describeBet(result: BetResult, fish: string): string {
  const { kind, stake, multiplier: prize, payout } = result;
  const outcome = describeOutcome(result);
  if (payout === 0) return `${outcome}. Perdiste ${kind === "points" ? `${stake} puntos` : `tu ${fish}`}.`;
  const won = kind === "points"
    ? `Apostaste ${stake} y volvieron ${payout} puntos.`
    : `Tu ${fish} valía ${stake} y ahora vale ${payout}.`;
  return `${outcome}: ${multiplier.format(prize)}x. ${won}`;
}

/**
 * One player's fishing: from charging the cast to storing the fish. The server
 * decides what bites and checks every fight; this class plays it.
 */
export class FishingSession {
  private view: View;
  private listeners = new Set<() => void>();
  private messageTimer = 0;
  private castId = "";
  private toggles: number[] = [];
  private lag = 0;
  private casts = 0;
  private reelClick = 0;
  private prizeTimer = 0;
  readonly betMemory: BetMemory = { kind: "points", points: 10, choice: "red" };
  /** Jere, who dances until somebody talks to him. */
  readonly lobo: Lobo;

  /** Where the player stands and looks. The camera writes them. */
  readonly player = new Vector3();
  readonly heading = new Vector3(0, 0, -1);

  power = 0;
  private chargeTime = 0;
  /** Seconds since the current phase began. */
  phaseTime = 0;
  readonly target = new Vector3();
  biteIn = Infinity;
  private strikeFor = 0;
  fight: Fight | null = null;
  reeling = false;
  /** The action button is down. */
  private isHeld = false;

  /** Where the lure is, from the moment it falls until something takes it. */
  readonly lure = new Vector3();
  /** Metres of water that it still has to cross. */
  lureLeft = 0;
  private reeled = 0;
  /** Where the player was when the way of the lure was measured. */
  private readonly measuredFrom = new Vector3();
  private attackAfter: number | null = null;

  /** While it is set, the stage draws the equipment instead of the scene. */
  exhibit: Exhibit | null = null;
  present(place: Pick<Exhibit, "stage" | "place"> | null) {
    const { tackle, baitId } = this.view.game;
    this.exhibit = place && { ...place, tackle, baitId, focus: null, fish: null, turn: 0 };
  }
  adjust(changes: Partial<Exhibit>) {
    if (this.exhibit) Object.assign(this.exhibit, changes);
  }
  turnExhibit(radians: number) {
    if (this.exhibit) this.exhibit.turn += radians;
  }

  readonly place: Place;
  readonly sounds: SoundSystem;

  readonly secret = new Secret();
  private nearPlant = 0;

  readonly gnomes: Gnomes;
  /** When a shark last took a fish. */
  bittenAt = -Infinity;
  private isSharkSeen = false;
  /** Whether a shark has been seen since the page was opened. */
  private hasMetShark = false;

  /** When the last kick started and when a gnome last landed a punch. */
  kickedAt = 0;
  hurtAt = 0;

  constructor(place: Place, game: GameState, sounds: SoundSystem) {
    this.place = place;
    this.sounds = sounds;
    this.lobo = new Lobo(place.lobo.path, place.lobo.radio);
    this.gnomes = new Gnomes(place);
    this.view = {
      phase: "ready", game, panel: null, near: null, isIndoors: false, isDancing: false,
      isInSecret: false, flowers: 0, isSmoking: false, gnomes: 0, message: null, caught: null,
      spin: null, prize: null, busy: false, signedOut: false,
    };
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getView = () => this.view;

  private set(changes: Partial<View>) {
    if (changes.phase && changes.phase !== this.view.phase) {
      this.phaseTime = 0;
      const sound = PHASE_SOUNDS[changes.phase];
      if (sound) this.sounds.effect(sound);
      // The line falls on the water.
      if (this.view.phase === "casting" && changes.phase !== "ready") this.sounds.effect("splash");
    }
    this.view = { ...this.view, ...changes };
    for (const listener of this.listeners) listener();
  }

  private say(text: string, bad = false) {
    window.clearTimeout(this.messageTimer);
    this.set({ message: { text, bad } });
    // Long ones stay long enough to be read.
    this.messageTimer = window.setTimeout(() => this.set({ message: null }), Math.max(MESSAGE_MS, text.length * 70));
  }

  private fail(error: unknown) {
    const known = error instanceof RequestError;
    if (!known) console.error(error);
    this.set({ signedOut: known && error.signedOut });
    this.say(known ? error.message : "Algo falló. Probá de nuevo.", true);
  }

  private assembled: { game: GameState; setup: Setup } | null = null;
  /** What the equipment in use can do. */
  get setup(): Setup {
    const { game } = this.view;
    if (this.assembled?.game !== game) {
      this.assembled = { game, setup: assemble(game.tackle, findBait(game.baitId)!) };
    }
    return this.assembled!.setup;
  }

  /** Lures are fished without a float. */
  get isLure() {
    return Boolean(findBait(this.view.game.baitId)!.isLure);
  }

  /** Something swims behind the lure and is about to attack. */
  get isChased() {
    return this.reeling && this.attackAfter !== null && this.reeled > this.attackAfter - CHASE;
  }

  /** Seconds until the shark strikes, once it can be seen coming. */
  get sharkIn(): number | null {
    const { fight } = this;
    if (!fight || fight.result || fight.setup.shark === undefined) return null;
    const left = (fight.setup.shark - fight.tick) / TICKS_PER_SECOND;
    return left <= SHARK_WARNING ? left : null;
  }

  get isLineOut() {
    return !["ready", "charging", "caught"].includes(this.view.phase);
  }

  // --- Walking with the line in the water --------------------------------------

  /** 1 is the normal speed. */
  get pace() {
    return PACE[this.view.phase] ?? 1;
  }

  /** The line has to reach, and nobody takes it into the café. */
  canWalkTo(x: number, z: number): boolean {
    if (!this.secret.isOpen && this.place.isBehindSecretDoor(x, z)) return false;
    // Nobody walks through Jere, but whoever is too close can step away.
    const gap = Math.hypot(this.lobo.x - x, this.lobo.z - z);
    if (gap < LOBO_ROOM && gap < Math.hypot(this.lobo.x - this.player.x, this.lobo.z - this.player.z)) return false;
    if (!this.isLineOut) return true;
    if (!this.place.isOnDock(x, z)) return false;
    if (this.fight) return true;
    const end = this.view.phase === "retrieving" ? this.lure : this.target;
    const distance = Math.hypot(end.x - x, end.z - z);
    const isCloser = distance < Math.hypot(end.x - this.player.x, end.z - this.player.z);
    return isCloser || distance < this.setup.capacity - LAST_METRES;
  }

  openPanel(panel: Panel) {
    this.release();
    if (this.view.phase === "charging") this.set({ phase: "ready" });
    if (panel && panel !== this.view.panel) this.sounds.effect(panel === "backpack" ? "zip" : "open");
    this.set({ panel: this.view.panel === panel ? null : panel, isDancing: false });
  }

  // --- Establishments -------------------------------------------------------

  /** Finds what the player has in front. */
  private lookAround() {
    let near: VenueKind | null = null;
    // Nobody lets a fish go to turn the radio on.
    if (!this.isLineOut || this.view.phase === "waiting") {
      let nearest = Infinity;
      const { lobo } = this;
      // He can only be talked to while he dances.
      const venues: Venue[] = lobo.isBusy
        ? this.place.venues
        : [...this.place.venues, { kind: "lobo", x: lobo.x, z: lobo.z, radius: 1.4 }];
      const now = Date.now();
      for (const { kind, id, x, z, radius, look } of venues) {
        if (this.isLineOut && kind !== "radio") continue;
        // An open door is not looked for, and a bare plant has nothing to give.
        if (kind === "secretDoor" && this.secret.isOpen) continue;
        if (kind === "plant" && this.secret.isBare(id!, now)) continue;
        const distance = Math.hypot(x - this.player.x, z - this.player.z);
        const [dx, dz] = [(look?.x ?? x) - this.player.x, (look?.z ?? z) - this.player.z];
        const isAhead = (!look && distance < 0.7) || (dx * this.heading.x + dz * this.heading.z) / Math.hypot(dx, dz) > 0.1;
        if (distance > radius || distance > nearest || !isAhead) continue;
        nearest = distance;
        near = kind;
        if (kind === "plant") this.nearPlant = id!;
      }
    }
    const isIndoors = this.place.isIndoors(this.player.x, this.player.z);
    if (near !== this.view.near || isIndoors !== this.view.isIndoors) this.set({ near, isIndoors });
  }

  /** The F key. */
  use() {
    const { near, isDancing, phase, spin } = this.view;
    if (!near || spin || phase === "charging") return;
    if (near === "radio") {
      const locked = this.sounds.getView().lock;
      if (locked === null) this.sounds.toggleRadio();
      else this.say(`Jere tiene la radio por ${formatClock(locked)} más.`);
    } else if (near === "lobo") {
      if (this.lobo.start(this.player)) {
        this.set({ near: null, isDancing: false });
        this.say("Jere dejó de bailar y te está mirando…");
      }
    } else if (near === "secretDoor") {
      this.secret.open();
      this.sounds.effect("door");
      this.say("La pared cede: había una puerta.");
    } else if (near === "plant") {
      this.pickFlower();
    } else if (near === "dj") {
      this.sounds.nextClubSong();
      this.say(`El DJ puso «${this.sounds.clubTitle}».`);
    } else if (near === "dance") this.set({ isDancing: !isDancing });
    else this.openPanel(near);
  }

  stopDancing() {
    if (this.view.isDancing) this.set({ isDancing: false });
  }

  /** Where to stand and look while the wheel or the reels turn. */
  get stage(): Venue | null {
    const { spin } = this.view;
    if (!spin) return null;
    const kind = spin.game === "slots" ? "slots" : "casino";
    return this.place.venues.find((venue) => venue.kind === kind) ?? null;
  }

  /**
   * One turn of the roulette or of the slot machine. The server has already
   * decided when it starts to turn; the player finds out when it stops.
   */
  async bet(stake: Stake) {
    if (this.view.busy) return;
    const fish = stake.kind === "fish" && this.view.game.fish.find(({ id }) => id === stake.catchId);
    const input = { betId: crypto.randomUUID(), ...stake };
    const { game } = stake;
    const { betMemory } = this;
    betMemory.kind = stake.kind;
    if (stake.kind === "points") betMemory.points = stake.points;
    if (stake.choice) betMemory.choice = stake.choice;
    this.dismissPrize();
    this.set({ panel: null, busy: true, message: null, spin: { game, section: null } });
    try {
      const { state, ...result } = await insist(() => act("bet", input));
      this.set({ spin: { game, section: result.section } });
      const seconds = SPIN_SECONDS[game];
      if (game === "slots") this.sounds.playReels(seconds);
      else this.sounds.playWheel(seconds, WHEEL_TURNS * WHEEL.length + result.section, WHEEL_SLOWDOWN);
      await wait(seconds * 1000 + 300);
      this.sounds.effect(result.payout === 0 ? "lose" : result.multiplier >= 10 ? "jackpot" : "win");
      this.set({ game: state });
      if (result.payout > 0) this.celebrate({ ...result, speciesId: fish ? fish.speciesId : undefined });
      this.say(describeBet(result, fish ? findSpecies(fish.speciesId)!.name.toLowerCase() : ""), result.payout === 0);
    } catch (error) {
      this.fail(error);
    } finally {
      this.set({ busy: false, spin: null });
    }
  }

  private celebrate(prize: Prize) {
    this.set({ prize });
    this.prizeTimer = window.setTimeout(() => this.set({ prize: null }), PRIZE_MS);
  }

  dismissPrize() {
    window.clearTimeout(this.prizeTimer);
    if (this.view.prize) this.set({ prize: null });
  }

  // --- The hidden room --------------------------------------------------------

  private pickFlower() {
    if (this.secret.flowers >= POCKET) this.say("No te entran más flores.");
    else if (this.secret.pick(this.nearPlant, Date.now())) {
      this.sounds.effect("pick");
      this.set({ flowers: this.secret.flowers });
      this.say("Juntaste una flor.");
    }
  }

  /** The flask that Wasabi offers. */
  drink() {
    this.openPanel(null);
    if (!this.secret.drink(Date.now())) return this.say("«Esperá a que se te pase», dice Wasabi.");
    this.sounds.effect("sip");
    this.sounds.effect("trip");
    this.say("Todo empieza a moverse…");
  }

  refuseFlask() {
    this.openPanel(null);
    this.say("«Tranqui. Otro día», dice Wasabi.");
  }

  /** Make-believe: it takes a picked flower and tints the view for a while. */
  smoke() {
    if (!this.view.isInSecret || this.view.panel || !this.secret.light(Date.now())) return;
    this.sounds.effect("puff");
    this.set({ flowers: this.secret.flowers, isSmoking: true });
  }

  private watchSecret() {
    const { x, z } = this.player;
    const isInSecret = this.place.isBehindSecretDoor(x, z) && z > -5.2;
    const isSmoking = this.secret.smokeSeconds(Date.now()) !== null;
    if (isInSecret !== this.view.isInSecret || isSmoking !== this.view.isSmoking) this.set({ isInSecret, isSmoking });
  }

  // --- Green gnomes ---------------------------------------------------------

  /** The G key: a kick if they are around, and else what is done in the hidden room. */
  kick() {
    const { panel, spin } = this.view;
    if (panel || spin) return;
    if (!this.gnomes.chasing) return this.smoke();
    const now = performance.now();
    if (now - this.kickedAt < KICK_EVERY) return;
    this.kickedAt = now;
    this.isKicking = true;
    this.stopDancing();
    this.sounds.effect("kick");
  }
  private isKicking = false;

  /** A cake of the backpack calms a whole gang. */
  async giveCake() {
    if (this.view.busy || this.view.panel || this.gnomes.chasing < CROWD) return;
    const cake = spareCake(this.view.game.cakes);
    if (!cake) return this.say("No tenés ninguna torta. Se compran en GORDA GAMARRA.", true);
    await this.change(async () => {
      const given = await act("give-cake", { cakeId: cake.id });
      this.gnomes.feed();
      this.sounds.effect("munch");
      this.say(`Les diste: ${cake.name}. Se sientan a comer y se olvidan de vos.`);
      return given;
    });
  }

  buyCake(cakeId: string) {
    const cake = findCake(cakeId)!;
    return this.change(async () => {
      const bought = await act("buy-cake", { cakeId });
      this.sounds.effect("coins");
      return bought;
    }, `Compraste: ${cake.name}. Está en la mochila.`);
  }

  private moveGnomes(delta: number) {
    const { gnomes, player } = this;
    if (this.isKicking && performance.now() - this.kickedAt >= KICK_HIT) {
      this.isKicking = false;
      if (gnomes.kick(player, this.heading)) this.sounds.effect("bonk");
    }
    const { phase, panel, spin, isInSecret, isDancing, message } = this.view;
    // A new group waits for a quiet moment, out in the open or in the café,
    // and does not talk over what is being told.
    const isQuiet = phase === "ready" && !message && !panel && !spin && !isInSecret && !isDancing && !this.lobo.isBusy && player.z > -15;
    // A panel stops them too: nobody can defend themselves while reading.
    for (const { type } of gnomes.update(panel ? 0 : delta, player, isQuiet)) {
      if (type === "appear") this.sounds.effect("giggle");
      else if (type === "launch") this.sounds.effect("boing");
      else if (type === "land") this.sounds.effect("thud");
      else if (type === "splash") this.sounds.effect("splash");
      else if (type === "calm") this.sounds.effect("sorry");
      else if (type === "leave") this.sounds.effect("poof");
      else {
        this.hurtAt = performance.now();
        this.sounds.effect("punch");
      }
    }
    const chasing = gnomes.chasing;
    if (chasing !== this.view.gnomes) {
      if (chasing > this.view.gnomes) this.say("¡Enanos verdes! Tirales una patada con G o con el botón Patada.", true);
      this.set({ gnomes: chasing });
    }
  }

  // --- Jere ----------------------------------------------------------------

  private moveLobo(delta: number) {
    const { lobo, sounds } = this;
    const now = Date.now();
    const event = lobo.update(delta, now);
    if (event === "howl") sounds.howl({ x: lobo.x, y: 1, z: lobo.z });
    else if (event === "lock") {
      sounds.lockRadio();
      this.say("Jere se adueñó de la radio por diez minutos.");
    } else if (event === "unlock") {
      sounds.unlockRadio();
      this.say("Jere soltó la radio y vuelve a la pista.");
    }
    sounds.setLock(lobo.lockLeft(now));
  }

  // --- The action button: hold to charge and to reel, press to strike ---------

  press() {
    const { phase, panel, spin } = this.view;
    if (panel || spin) return;
    this.isHeld = true;
    if (phase === "ready") {
      if (this.view.isIndoors) {
        this.use();
        return;
      }
      if (!this.place.isOnDock(this.player.x, this.player.z)) {
        this.say("Solo se puede pescar desde el muelle.", true);
        return;
      }
      this.chargeTime = 0;
      this.power = 0;
      this.set({ phase: "charging", message: null });
    } else if (phase === "waiting") {
      this.casts++;
      this.set({ phase: "ready" });
      this.say("Recogiste antes del pique.");
    } else if (phase === "bite") {
      void this.strike();
    } else if (phase === "fighting" || phase === "retrieving") {
      this.reeling = true;
    } else if (phase === "caught" && this.phaseTime > 0.8) {
      this.set({ phase: "ready", caught: null });
    }
  }

  release() {
    if (this.view.phase === "charging" && !this.view.panel) void this.cast();
    this.isHeld = false;
    this.reeling = false;
  }

  // --- Phases ---------------------------------------------------------------

  /** Point of the water where the line falls with the current power. */
  aim(): Vector3 {
    const { reach } = this.setup;
    const distance = SHORTEST_CAST + (reach - SHORTEST_CAST) * this.power;
    return this.target.copy(this.player).addScaledVector(this.heading, distance).setY(0);
  }

  private async cast() {
    const { x, z } = this.aim();
    if (!this.place.isFishable(x, z)) {
      this.set({ phase: "ready" });
      this.say("Ahí no hay agua. Apuntá a la laguna.", true);
      return;
    }
    const cast = ++this.casts;
    this.biteIn = Infinity;
    this.set({ phase: "casting" });
    try {
      const { castId, delay, window: strikeFor, attackAfter, state } = await act("cast", {
        sceneId: this.place.id,
        from: [this.player.x, this.player.z],
        to: [x, z],
        earlyShark: !this.hasMetShark,
      });
      const ranOut = state.baitId !== this.view.game.baitId;
      this.set({ game: state });
      if (cast !== this.casts) return;
      this.castId = castId;
      this.biteIn = delay / 1000;
      this.strikeFor = strikeFor / 1000;
      this.attackAfter = attackAfter;
      this.reeled = 0;
      this.lure.copy(this.target);
      this.measureRetrieve();
      if (ranOut) this.say("Era la última. Seguís con miga de pan.");
    } catch (error) {
      if (cast !== this.casts) return;
      this.casts++;
      this.set({ phase: "ready" });
      this.fail(error);
    }
  }

  private measureRetrieve() {
    const { player, lure } = this;
    this.measuredFrom.copy(player);
    this.lureLeft = retrieveLength([player.x, player.z], [lure.x, lure.z], this.place.isFishable);
  }

  private async strike() {
    const cast = this.casts;
    this.set({ phase: "hooking" });
    try {
      const [{ fight }] = await Promise.all([
        act("hook", { castId: this.castId }),
        wait(this.isLure ? ATTACK_MS : 0),
      ]);
      if (cast !== this.casts) return;
      if (!fight) {
        this.escape(this.isLure ? "Atacó, pero no se enganchó." : "Clavaste tarde y se fue.");
        return;
      }
      this.fight = startFight(fight);
      this.isSharkSeen = false;
      this.toggles = [];
      this.lag = 0;
      // A lure is attacked while reeling, and the player may still be at it.
      this.reeling = this.isLure && this.isHeld;
      this.set({ phase: "fighting" });
    } catch (error) {
      this.set({ phase: "ready" });
      this.fail(error);
    }
  }

  private escape(text: string) {
    this.sounds.effect("lost");
    this.casts++;
    this.fight = null;
    this.set({ phase: "ready" });
    this.say(text, true);
  }

  private async finish() {
    this.set({ phase: "finishing" });
    const input = { castId: this.castId, toggles: this.toggles };
    try {
      // Safe to repeat: a cast stores one fish at most.
      const { result, fish, state } = await insist(() => act("finish", input));
      const tooStrong = this.fight && isTooStrong(this.fight.setup) ? this.fight.setup.grams : 0;
      const lostLure = this.isLure && (result === "snapped" || result === "spooled" || result === "eaten");
      this.fight = null;
      this.casts++;
      this.set({ game: state, phase: fish ? "caught" : "ready", caught: fish });
      if (!fish && result !== "landed") {
        this.sounds.effect(result === "snapped" || result === "eaten" ? "snap" : "lost");
        const ending = result === "snapped" && tooStrong ? this.explainBreak(tooStrong) : ENDINGS[result];
        this.say(lostLure ? `${ending} Perdiste el señuelo.` : ending, true);
      }
    } catch (error) {
      this.fight = null;
      this.casts++;
      this.set({ phase: "ready" });
      this.fail(error);
    }
  }

  /** What to improve after losing a fish that nobody could land. */
  private explainBreak(grams: number): string {
    const { tackle, baitId } = this.view.game;
    const weakest = weakestParts(tackle, findBait(baitId)!);
    // Between parts that hold the same, the line is the one that goes.
    const slot = weakest.includes("line") ? "line" : weakest[0];
    const { strength } = partOf(tackle, slot) as { strength: number };
    const [broken, next] = {
      rod: ["Cedió la caña", "Las más fuertes están en la tienda de pesca."],
      line: ["Se cortó la tanza", "Cambiala por una mejor en la mochila."],
      hook: ["Se abrió el anzuelo", "Cambialo por uno mejor en la mochila."],
    }[slot as "rod" | "line" | "hook"];
    return `${broken}: aguanta unos ${kilosHeld(strength)} kg y ese pez pesaba ${kilos.format(grams / 1000)} kg. ${next}`;
  }

  /** Advances the game. Called on every frame. */
  update(delta: number) {
    this.phaseTime += delta;
    this.moveLobo(delta);
    this.watchSecret();
    this.moveGnomes(delta);
    this.lookAround();
    const { phase } = this.view;
    this.reelClick -= delta;
    if (this.reeling && !this.view.panel && (phase === "retrieving" || phase === "fighting") && this.reelClick <= 0) {
      this.sounds.effect("reel");
      this.reelClick = REEL_CLICK;
    }

    if (phase === "charging") {
      this.chargeTime += delta;
      // Goes up and down while the button is held.
      const cycle = (this.chargeTime / CHARGE_SECONDS) % 2;
      this.power = cycle < 1 ? cycle : 2 - cycle;
      this.aim();
    } else if (phase === "casting" || phase === "waiting") {
      this.biteIn -= delta;
      if (phase === "casting" && this.phaseTime > FLIGHT_SECONDS && this.biteIn < Infinity) {
        this.set({ phase: this.isLure ? "retrieving" : "waiting" });
        this.reeling = this.isLure && this.isHeld;
      } else if (phase === "waiting" && this.biteIn <= 0) {
        navigator.vibrate?.([120, 60, 120]);
        // Whatever was open can wait.
        this.set({ phase: "bite", panel: null });
      }
    } else if (phase === "retrieving" && !this.view.panel) {
      this.retrieve(delta);
    } else if (phase === "bite" && this.phaseTime > this.strikeFor) {
      this.escape("Se comió la carnada y se fue. Clavá apenas se hunda la boya.");
    } else if (phase === "fighting" && this.fight && !this.view.panel) {
      // An open panel or a hidden tab pauses the fight instead of losing it.
      this.lag = Math.min(0.2, this.lag + delta);
      while (this.lag >= 1 / TICKS_PER_SECOND && !this.fight.result) {
        this.lag -= 1 / TICKS_PER_SECOND;
        const wasReeling = this.toggles.length % 2 === 1;
        if (this.reeling !== wasReeling) this.toggles.push(this.fight.tick);
        stepFight(this.fight, this.reeling);
      }
      if (!this.isSharkSeen && this.sharkIn !== null) {
        this.isSharkSeen = true;
        this.hasMetShark = true;
        navigator.vibrate?.([80, 60, 80, 60, 80]);
        this.sounds.effect("shark");
        this.say("¡Un tiburón! Traé el pez antes de que llegue.", true);
      }
      if (this.fight.result === "eaten") {
        this.bittenAt = performance.now();
        this.sounds.effect("chomp");
      }
      if (this.fight.result) void this.finish();
    }
  }

  /** Swims towards the player while they reel, and sinks while they rest. */
  private retrieve(delta: number) {
    const { lure, player } = this;
    const depth = this.reeling ? LURE_DEPTH.swimming : LURE_DEPTH.resting;
    const climb = (this.reeling ? 1.6 : 0.3) * delta;
    lure.y += Math.min(climb, Math.max(-climb, depth - lure.y));
    if (player.distanceTo(this.measuredFrom) > 0.1) this.measureRetrieve();
    if (!this.reeling) return;

    const metres = this.setup.speed * delta;
    const share = metres / Math.max(metres, Math.hypot(player.x - lure.x, player.z - lure.z));
    lure.x += (player.x - lure.x) * share;
    lure.z += (player.z - lure.z) * share;
    this.reeled += metres;
    this.lureLeft -= metres;

    if (this.attackAfter !== null && this.reeled >= this.attackAfter) {
      this.target.set(lure.x, 0, lure.z);
      this.attackAfter = null;
      navigator.vibrate?.([200, 50, 80]);
      void this.strike();
    } else if (this.lureLeft <= 0) {
      this.casts++;
      this.reeling = false;
      this.set({ phase: "ready" });
      this.say("El señuelo volvió sin nada. Probá otro tiro.");
    }
  }

  // --- Shop and equipment -----------------------------------------------------

  private async change(request: () => Promise<{ state: GameState }>, done?: string) {
    if (this.view.busy) return;
    this.set({ busy: true });
    try {
      this.set({ game: (await request()).state });
      if (done) this.say(done);
    } catch (error) {
      this.fail(error);
    } finally {
      this.set({ busy: false });
    }
  }

  /** Equipment changes with the line out of the water. Returns false if it cannot come out now. */
  private takeLineOut(): boolean {
    const { phase } = this.view;
    if (phase === "waiting" || phase === "retrieving") {
      this.casts++;
      this.reeling = false;
      this.set({ phase: "ready" });
    } else if (this.isLineOut) {
      this.say(phase === "casting" ? "Esperá a que caiga la línea." : "Primero terminá con ese pez.", true);
      return false;
    }
    return true;
  }

  sell(ids?: number[]) {
    return this.change(async () => {
      const { earned, state } = await act("sell", { ids });
      this.sounds.effect("coins");
      this.say(`Vendido: +${earned} Wasabi Coins y +${earned} puntos.`);
      return { state };
    });
  }

  buyBait(baitId: string) {
    const bait = findBait(baitId)!;
    return this.change(async () => {
      const bought = await act("buy-bait", { baitId });
      this.sounds.effect("coins");
      return bought;
    }, `Compraste ${bait.pack} de ${bait.name.toLowerCase()}.`);
  }

  buyGear(slot: Slot, id: string) {
    if (!this.takeLineOut()) return;
    return this.change(async () => {
      const { isEquipped, state } = await act("buy-gear", { slot, id });
      const { name } = findGear(slot, id)!;
      this.sounds.effect("coins");
      this.say(isEquipped ? `Compraste ${name} y ya está en uso.` : `Compraste ${name}. Está en la mochila: no va con tu equipo de ahora.`);
      return { state };
    });
  }

  equipGear(slot: Slot, id: string) {
    if (!this.takeLineOut()) return;
    this.sounds.effect("click");
    return this.change(() => act("equip-gear", { slot, id }), `${SLOT_NAMES[slot].one} en uso: ${findGear(slot, id)!.name}.`);
  }

  equipBait(baitId: string) {
    if (!this.takeLineOut()) return;
    const { name, isLure } = findBait(baitId)!;
    const done =
      Boolean(isLure) === this.isLure ? `Carnada: ${name}.`
      : isLure ? `Sacaste la boya. Ahora: ${name}.`
      : `Pusiste la boya. Carnada: ${name}.`;
    this.sounds.effect("click");
    return this.change(() => act("equip-bait", { baitId }), done);
  }

  /** Moves on to the next bait that the player has. */
  nextBait() {
    // A key pressed by accident must not bring the line back.
    if (this.isLineOut) {
      this.say("Primero recogé la línea.", true);
      return;
    }
    const { baitId, baits } = this.view.game;
    const owned = BAITS.filter((bait) => "unlimited" in bait || (baits[bait.id] ?? 0) > 0);
    const index = owned.findIndex((bait) => bait.id === baitId);
    const next = owned[(index + 1) % owned.length];
    if (next.id === baitId) this.say("No tenés otra carnada. Comprá en la mochila o en la tienda de pesca.");
    else void this.equipBait(next.id);
  }

  dispose() {
    window.clearTimeout(this.messageTimer);
    window.clearTimeout(this.prizeTimer);
    this.casts++;
    this.sounds.dispose();
  }
}
