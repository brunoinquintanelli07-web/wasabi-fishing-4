/**
 * The little green men who turn up now and then, chase the player and try to
 * punch them. A kick sends them flying like rag dolls, after which they calm
 * down. No Three.js here: the tests run it, and the scene only draws it.
 */

/** What the body of one is made of. */
export const PARTS = ["pelvis", "chest", "head", "handLeft", "handRight", "footLeft", "footRight"] as const;
type Part = (typeof PARTS)[number];

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

/** Where a part is and where it was, which is how fast it goes. */
export interface Particle extends Point3 {
  before: Point3;
}

export type GnomeState = "chasing" | "flying" | "sinking" | "dazed" | "calm" | "eating" | "gone";

export interface Gnome {
  id: number;
  state: GnomeState;
  /** Seconds in this state. */
  time: number;
  x: number;
  z: number;
  heading: number;
  /** Metres walked, for the legs. */
  stride: number;
  /** Seconds since its last punch. */
  punching: number;
  parts: Record<Part, Particle>;
  /** Seconds chasing, and without finding a way to the player. */
  chased: number;
  lost: number;
  /** Lengths that hold the doll together while it flies. */
  links: [Part, Part, number][];
}

/** What the gnomes need to know of the place. */
export interface Ground {
  canStand: (x: number, z: number) => boolean;
  floorHeight: (x: number, z: number) => number;
  /** Of the banks and the bed of the pond, where nobody walks. */
  groundHeight: (x: number, z: number) => number;
  /** A wall or a piece of furniture: a flying gnome bounces off it. */
  isSolid: (x: number, z: number) => boolean;
  isIndoors: (x: number, z: number) => boolean;
}

export interface GnomeEvent {
  type: "appear" | "punch" | "launch" | "land" | "splash" | "calm" | "leave";
  x: number;
  y: number;
  z: number;
}

/** From this many, a cake is a way to calm them all. */
export const CROWD = 4;
/** Seconds: before the first group, and between one and the next. */
export const FIRST_WAIT: [number, number] = [6, 12];
export const WAIT: [number, number] = [240, 480];
const SPEED = 2.25;
const PUNCH_REACH = 0.95;
const KICK_REACH = 1.7;
/** They get bored of chasing. */
const PATIENCE = 70;
const GIVE_UP = 5;
const GRAVITY = 14;
const STEP = 1 / 60;
const RADIUS: Record<Part, number> = {
  pelvis: 0.11, chest: 0.11, head: 0.14, handLeft: 0.05, handRight: 0.05, footLeft: 0.06, footRight: 0.06,
};
const LINKS: [Part, Part][] = [
  ["pelvis", "chest"], ["chest", "head"], ["pelvis", "head"], ["chest", "handLeft"], ["chest", "handRight"],
  ["pelvis", "footLeft"], ["pelvis", "footRight"],
];

const distance = (a: Point3, b: Point3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Where every part of one that stands, walks or waves should be. */
export function stance(gnome: Gnome, floor: number): Record<Part, Point3> {
  const { x, z, heading, stride, state, time, punching } = gnome;
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  const at = (side: number, y: number, ahead: number): Point3 => ({
    x: x + cos * side + sin * ahead, y: floor + y, z: z - sin * side + cos * ahead,
  });
  const step = Math.sin(stride * 9);
  const bob = state === "chasing" ? Math.abs(Math.cos(stride * 9)) * 0.035 : 0;
  const hit = punching < 0.35 ? Math.sin((punching / 0.35) * Math.PI) : 0;
  let left = at(-0.2, 0.3, 0.02);
  let right = at(0.2, 0.3, 0.02);
  if (state === "chasing") {
    // Fists up, ready.
    left = at(-0.16, 0.5 + step * 0.04, 0.16);
    right = at(0.16 - hit * 0.1, 0.5 - step * 0.04 + hit * 0.04, 0.16 + hit * 0.3);
  } else if (state === "calm") right = at(0.26, 0.72, 0.04 + Math.sin(time * 10) * 0.07);
  else if (state === "eating") {
    const bite = Math.sin(time * 9) * 0.025;
    left = at(-0.07, 0.56 + bite, 0.17);
    right = at(0.07, 0.56 + bite, 0.17);
  }
  return {
    pelvis: at(0, 0.3 + bob, 0),
    chest: at(0, 0.46 + bob, 0.01),
    head: at(0, 0.65 + bob, 0.03),
    handLeft: left,
    handRight: right,
    footLeft: at(-0.09, 0.04 + Math.max(0, step) * 0.09 * (state === "chasing" ? 1 : 0), state === "chasing" ? step * 0.13 : 0),
    footRight: at(0.09, 0.04 + Math.max(0, -step) * 0.09 * (state === "chasing" ? 1 : 0), state === "chasing" ? -step * 0.13 : 0),
  };
}

export class Gnomes {
  list: Gnome[] = [];
  private wait: number;
  private nextId = 1;
  private owed = 0;
  /** Where the player has been, to follow them through doors and down stairs. */
  private trail: { x: number; z: number }[] = [];
  private events: GnomeEvent[] = [];
  private readonly ground: Ground;
  private readonly random: () => number;

  constructor(ground: Ground, random: () => number = Math.random) {
    this.ground = ground;
    this.random = random;
    this.wait = this.between(FIRST_WAIT);
  }

  /** How many are after the player. */
  get chasing() {
    return this.list.reduce((total, { state }) => total + (state === "chasing" ? 1 : 0), 0);
  }

  private between([low, high]: [number, number]) {
    return low + this.random() * (high - low);
  }

  /** Nothing in the way, walking straight from one place to the other. */
  private sees(fromX: number, fromZ: number, toX: number, toZ: number) {
    const steps = Math.ceil(Math.hypot(toX - fromX, toZ - fromZ) / 0.15);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (!this.ground.canStand(fromX + (toX - fromX) * t, fromZ + (toZ - fromZ) * t)) return false;
    }
    return true;
  }

  private tell(type: GnomeEvent["type"], { x, y, z }: Point3) {
    this.events.push({ type, x, y, z });
  }

  /** Makes a group turn up around the player. Returns how many did. */
  summon(count: number, player: { x: number; z: number }): number {
    const { canStand, floorHeight } = this.ground;
    const level = floorHeight(player.x, player.z);
    let made = 0;
    for (let attempt = 0; attempt < count * 80 && made < count; attempt++) {
      const angle = this.random() * Math.PI * 2;
      const away = 2.5 + this.random() * 5;
      const [x, z] = [player.x + Math.sin(angle) * away, player.z + Math.cos(angle) * away];
      if (!canStand(x, z) || Math.abs(floorHeight(x, z) - level) > 0.35 || !this.sees(x, z, player.x, player.z)) continue;
      if (this.list.some((other) => Math.hypot(other.x - x, other.z - z) < 0.4)) continue;
      const gnome: Gnome = {
        id: this.nextId++, state: "chasing", time: 0, x, z, heading: Math.atan2(player.x - x, player.z - z),
        stride: this.random(), punching: 1, chased: 0, lost: 0, links: [], parts: {} as Gnome["parts"],
      };
      const pose = stance(gnome, floorHeight(x, z));
      for (const part of PARTS) gnome.parts[part] = { ...pose[part], before: { ...pose[part] } };
      this.list.push(gnome);
      this.tell("appear", gnome.parts.chest);
      made++;
    }
    return made;
  }

  private enter(gnome: Gnome, state: GnomeState) {
    gnome.state = state;
    gnome.time = 0;
  }

  /** Sends flying those who are in front. Returns how many. */
  kick(player: { x: number; z: number }, heading: { x: number; z: number }): number {
    let hit = 0;
    for (const gnome of this.list) {
      if (gnome.state !== "chasing") continue;
      const [dx, dz] = [gnome.x - player.x, gnome.z - player.z];
      const away = Math.hypot(dx, dz);
      const [ux, uz] = away > 0.01 ? [dx / away, dz / away] : [heading.x, heading.z];
      const length = Math.hypot(heading.x, heading.z) || 1;
      if (away > KICK_REACH || (away > 0.6 && (ux * heading.x + uz * heading.z) / length < 0.35)) continue;
      const fling = 6 + this.random() * 2.5;
      const up = 5 + this.random() * 2;
      const swirl = (this.random() - 0.5) * 3;
      gnome.links = LINKS.map(([a, b]) => [a, b, distance(gnome.parts[a], gnome.parts[b])]);
      for (const name of PARTS) {
        const part = gnome.parts[name];
        // The head leads and the feet lag behind, so it goes head over heels.
        const lead = name === "head" ? 2 : name.startsWith("foot") ? -2.2 : 0;
        const side = name.endsWith("Left") ? swirl : name.endsWith("Right") ? -swirl : 0;
        const [vx, vy, vz] = [ux * (fling + lead) - uz * side, up + lead * 0.6, uz * (fling + lead) + ux * side];
        part.before = { x: part.x - vx * STEP, y: part.y - vy * STEP, z: part.z - vz * STEP };
      }
      this.enter(gnome, "flying");
      this.tell("launch", gnome.parts.chest);
      hit++;
    }
    return hit;
  }

  /** A cake for the whole group: they sit down to eat it and forget the rest. */
  feed() {
    for (const gnome of this.list) {
      if (gnome.state === "chasing") this.enter(gnome, "eating");
    }
  }

  /** One step of the physics of a rag doll. */
  private tumble(gnome: Gnome) {
    const { canStand, floorHeight, groundHeight, isSolid, isIndoors } = this.ground;
    for (const name of PARTS) {
      const part = gnome.parts[name];
      const { x, y, z, before } = part;
      part.before = { x, y, z };
      part.x += (x - before.x) * 0.995;
      part.y += (y - before.y) * 0.995 - GRAVITY * STEP * STEP;
      part.z += (z - before.z) * 0.995;
    }
    for (let pass = 0; pass < 4; pass++) {
      for (const [a, b, length] of gnome.links) {
        const [p, q] = [gnome.parts[a], gnome.parts[b]];
        const gap = distance(p, q) || 1e-6;
        const push = ((gap - length) / gap) * 0.5;
        const [dx, dy, dz] = [(q.x - p.x) * push, (q.y - p.y) * push, (q.z - p.z) * push];
        p.x += dx; p.y += dy; p.z += dz;
        q.x -= dx; q.y -= dy; q.z -= dz;
      }
    }
    for (const name of PARTS) {
      const part = gnome.parts[name];
      const { before } = part;
      if (isSolid(part.x, part.z) && !isSolid(before.x, before.z)) {
        const [vx, vz] = [part.x - before.x, part.z - before.z];
        [part.x, part.z] = [before.x, before.z];
        before.x = part.x + vx * 0.5;
        before.z = part.z + vz * 0.5;
      }
      const floor = canStand(part.x, part.z) || isSolid(part.x, part.z) ? floorHeight(part.x, part.z) : groundHeight(part.x, part.z);
      const low = floor + RADIUS[name];
      if (part.y < low) {
        const fall = part.y - before.y;
        part.y = low;
        // Bounces a little and drags on the floor.
        before.y = low + fall * 0.4;
        before.x = part.x - (part.x - before.x) * 0.82;
        before.z = part.z - (part.z - before.z) * 0.82;
      }
      if (isIndoors(part.x, part.z)) {
        const high = floorHeight(part.x, part.z) + 2.3;
        if (part.y > high) {
          before.y = high + (part.y - before.y) * 0.4;
          part.y = high;
        }
      }
    }
    gnome.x = gnome.parts.pelvis.x;
    gnome.z = gnome.parts.pelvis.z;
  }

  private chase(gnome: Gnome, delta: number, player: { x: number; z: number }) {
    const { canStand, floorHeight } = this.ground;
    gnome.chased += delta;
    gnome.punching += delta;
    if (gnome.chased > PATIENCE) return this.enter(gnome, "calm");
    const [px, pz] = [player.x - gnome.x, player.z - gnome.z];
    const away = Math.hypot(px, pz);
    let target: { x: number; z: number } | null = this.sees(gnome.x, gnome.z, player.x, player.z) ? player : null;
    for (let i = this.trail.length - 1; !target && i >= 0; i--) {
      if (this.sees(gnome.x, gnome.z, this.trail[i].x, this.trail[i].z)) target = this.trail[i];
    }
    gnome.lost = target ? 0 : gnome.lost + delta;
    if (gnome.lost > GIVE_UP) return this.enter(gnome, "calm");
    const isNear = away < PUNCH_REACH;
    if (isNear && gnome.punching > 1.5 + (gnome.id % 3) * 0.2) {
      gnome.punching = 0;
      this.tell("punch", gnome.parts.handRight);
    }
    // With nothing in sight it still tries, sliding along whatever is in the way.
    const goal = target ?? player;
    let [dx, dz] = [goal.x - gnome.x, goal.z - gnome.z];
    const length = Math.hypot(dx, dz) || 1;
    [dx, dz] = [dx / length, dz / length];
    gnome.heading = Math.atan2(dx, dz);
    if (isNear) return;
    // They keep a little apart from each other.
    for (const other of this.list) {
      if (other === gnome || other.state !== "chasing") continue;
      const [ox, oz] = [gnome.x - other.x, gnome.z - other.z];
      const gap = Math.hypot(ox, oz);
      if (gap > 0 && gap < 0.5) {
        dx += (ox / gap) * (0.5 - gap) * 2;
        dz += (oz / gap) * (0.5 - gap) * 2;
      }
    }
    const pace = SPEED * (0.88 + (gnome.id % 4) * 0.08) * delta;
    const [x, z] = [gnome.x + dx * pace, gnome.z + dz * pace];
    const [fromX, fromZ] = [gnome.x, gnome.z];
    if (canStand(x, gnome.z)) gnome.x = x;
    if (canStand(gnome.x, z)) gnome.z = z;
    gnome.stride += Math.hypot(gnome.x - fromX, gnome.z - fromZ);
    // Nobody stays on a floor above or below.
    if (Math.abs(floorHeight(gnome.x, gnome.z) - floorHeight(fromX, fromZ)) > 0.5) [gnome.x, gnome.z] = [fromX, fromZ];
  }

  /** Moves the parts towards a standing pose: how much of the way, 0 to 1. */
  private stand(gnome: Gnome, share: number) {
    const pose = stance(gnome, this.ground.floorHeight(gnome.x, gnome.z));
    for (const name of PARTS) {
      const part = gnome.parts[name];
      part.x += (pose[name].x - part.x) * share;
      part.y += (pose[name].y - part.y) * share;
      part.z += (pose[name].z - part.z) * share;
      part.before = { x: part.x, y: part.y, z: part.z };
    }
  }

  /** `canCome` is false while it would be a bad moment for a new group. */
  update(delta: number, player: { x: number; z: number }, canCome: boolean): GnomeEvent[] {
    const last = this.trail.at(-1);
    if (!last || Math.hypot(last.x - player.x, last.z - player.z) > 0.35) {
      this.trail.push({ x: player.x, z: player.z });
      if (this.trail.length > 80) this.trail.shift();
    }

    // The wait goes on while the player is busy: the group then comes at the first quiet moment.
    if (this.list.length === 0) {
      this.wait -= delta;
      if (this.wait <= 0 && canCome) {
        // Mostly one or two; once in a while, a whole gang.
        this.owed = this.random() < 0.3 ? 5 + Math.floor(this.random() * 3) : 1 + Math.floor(this.random() * 2);
        this.wait = this.summon(this.owed, player) ? this.between(WAIT) : 10;
      }
    }

    for (const gnome of this.list) {
      gnome.time += delta;
      const { state, time, parts } = gnome;
      if (state === "chasing") {
        this.chase(gnome, delta, player);
        this.stand(gnome, Math.min(1, delta * 18));
      } else if (state === "flying") {
        const fall = parts.chest.y - parts.chest.before.y;
        for (let t = 0; t < delta - STEP / 2; t += STEP) this.tumble(gnome);
        const speed = distance(parts.chest, parts.chest.before) / STEP;
        const isWet = parts.pelvis.y < 0 && !this.ground.canStand(gnome.x, gnome.z) && this.ground.groundHeight(gnome.x, gnome.z) < 0;
        // A thud when it stops falling all of a sudden.
        if (fall < -0.05 && parts.chest.y - parts.chest.before.y >= 0) this.tell("land", parts.chest);
        if (isWet) {
          this.enter(gnome, "sinking");
          this.tell("splash", parts.pelvis);
        } else if ((time > 0.9 && speed < 0.7) || time > 4) this.enter(gnome, "dazed");
      } else if (state === "sinking") {
        for (const name of PARTS) parts[name].y -= delta * 0.6;
        if (time > 1.2) this.enter(gnome, "gone");
      } else if (state === "dazed") {
        if (time > 1.4) {
          gnome.heading = Math.atan2(player.x - gnome.x, player.z - gnome.z);
          this.enter(gnome, "calm");
          this.tell("calm", parts.head);
        }
      } else if (state === "calm") {
        this.stand(gnome, Math.min(1, delta * 6));
        if (time > 2.6) this.enter(gnome, "gone");
      } else if (state === "eating") {
        this.stand(gnome, Math.min(1, delta * 8));
        if (time > 3.2) this.enter(gnome, "gone");
      }
      if (gnome.state === "gone") this.tell("leave", parts.chest);
    }
    this.list = this.list.filter(({ state }) => state !== "gone");
    const events = this.events;
    this.events = [];
    return events;
  }
}
