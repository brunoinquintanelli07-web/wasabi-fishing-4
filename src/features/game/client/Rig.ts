import { Group, MathUtils, Mesh, PerspectiveCamera, Vector2, Vector3, type Camera, type Object3D } from "three";
import { findSpecies, illustrationOf } from "../catalog";
import { partOf } from "../gear";
import type { GameState } from "../types";
import { createArms } from "./arms";
import { createAimMark, createFloat, createLure, FishingLine, Spray } from "./effects";
import { createFish, fishLength } from "./fishModel";
import { createRigging } from "./rigging";
import { createRod } from "./rod";
import { createShark } from "./shark";
import type { FishingSession, Phase } from "./session";

/** Seen only by the player's camera: the water does not reflect loose arms. */
export const PLAYER_LAYER = 1;
const FLIGHT_START = 0.16;
const FLIGHT_END = 1;
/** How closely a hooked fish follows the fight. */
const FOLLOW = 7;
/** Seconds that the shark is in the air after taking a fish. */
const LEAP = 1.3;

const { damp, degToRad, clamp, lerp } = MathUtils;

interface Pose {
  x: number;
  y: number;
  z: number;
  /** Degrees over the horizon. */
  lift: number;
  /** Degrees to the left. */
  turn: number;
}

const POSES: Record<Phase, Pose> = {
  ready: { x: 0.21, y: -0.29, z: -0.62, lift: 33, turn: 8 },
  charging: { x: 0.22, y: -0.24, z: -0.6, lift: 40, turn: 6 },
  casting: { x: 0.19, y: -0.26, z: -0.68, lift: 14, turn: 6 },
  waiting: { x: 0.21, y: -0.3, z: -0.64, lift: 24, turn: 8 },
  retrieving: { x: 0.2, y: -0.29, z: -0.63, lift: 27, turn: 12 },
  bite: { x: 0.21, y: -0.3, z: -0.64, lift: 22, turn: 8 },
  hooking: { x: 0.2, y: -0.25, z: -0.6, lift: 58, turn: 7 },
  fighting: { x: 0.19, y: -0.28, z: -0.62, lift: 46, turn: 7 },
  finishing: { x: 0.2, y: -0.27, z: -0.62, lift: 56, turn: 7 },
  caught: { x: 0.25, y: -0.3, z: -0.62, lift: 60, turn: 14 },
};

/** Arms, rod, line, float or lure, and fish. It only shows what the session decides. */
export class Rig {
  /** Moves with the camera. */
  readonly hands = new Group();
  /** Stays in the world. */
  readonly water = new Group();

  private readonly rod = createRod();
  private readonly arms = createArms();
  private readonly line = new FishingLine();
  /** Hold the model of the float and of the lure in use. */
  private readonly float = new Group();
  private readonly lure = new Group();
  private readonly spray = new Spray();
  private readonly mark = createAimMark();
  private readonly shark = createShark();
  /** Where it took the fish, and the way it jumps. */
  private readonly bite = { at: -Infinity, x: 0, z: 0, heading: 0 };
  private readonly pose = { ...POSES.ready };
  private readonly time = { value: 0 };
  private fish: { id: number; mesh: Mesh | null; length: number } | null = null;

  private game: GameState | null = null;
  private phase: Phase = "ready";
  private readonly tip = new Vector3();
  private readonly end = new Vector3(0, 1, 0);
  private readonly swing = new Vector3();
  private readonly launch = new Vector3();
  private readonly bendGoal = new Vector2();
  private readonly helper = new Vector3();
  private side = 1;
  /** Metres that the fish of the scene is further away than that of the fight. */
  private gap = 0;
  private crank = 0;
  private nextSplash = 0;
  private walked = 0;
  /** 1 when the rod is put away, inside a building. */
  private stowed = 0;

  private readonly session: FishingSession;
  private readonly splash: (x: number, z: number, strength: number) => void;

  constructor(
    session: FishingSession,
    splash: (x: number, z: number, strength: number) => void,
  ) {
    this.session = session;
    this.splash = splash;
    const { root } = this.rod;
    root.add(this.arms.right, this.arms.left);
    root.rotation.order = "YXZ";
    this.hands.add(root);
    this.water.add(this.line, this.float, this.lure, this.spray, this.mark, this.shark);
    this.shark.visible = false;
    for (const group of [this.hands, this.water]) this.assignLayer(group);
  }

  /**
   * A fish that is never shown nor removed. It keeps the shader of fish alive:
   * without one, it would be compiled again on every catch.
   */
  async prepare() {
    const fish = await createFish(illustrationOf("mojarra"), this.time);
    fish.visible = false;
    this.assignLayer(fish);
    this.water.add(fish);
  }

  private assignLayer(object: Object3D) {
    object.traverse((child) => {
      child.layers.set(PLAYER_LAYER);
      child.frustumCulled = false;
    });
  }

  private disturb(x: number, z: number, strength: number) {
    this.splash(x, z, strength);
    this.spray.burst(x, z, strength);
  }

  update(delta: number, camera: Camera, speed: number) {
    const { session } = this;
    const { phase } = session.getView();
    this.time.value += delta;
    const entered = phase !== this.phase;
    this.phase = phase;

    this.showTackle(session.getView().game);
    this.placeHands(delta, camera, speed);
    this.bendRod(delta);
    this.hands.updateMatrixWorld(true);
    this.rod.tip(this.tip);
    this.placeEnd(delta, entered, camera);
    this.showFish(delta, camera);
    this.spray.update(delta);

    const { fight } = session;
    const isLoose = phase === "waiting" || phase === "bite";
    const length = this.tip.distanceTo(this.end);
    const sag =
      phase === "fighting" && fight
        ? Math.max(0, 0.5 - fight.tension) * length * 0.12
        : isLoose ? length * 0.09
        : phase === "casting" ? length * 0.05
        : phase === "retrieving" && !session.reeling ? length * 0.03 : 0;
    this.line.stretch(this.tip, this.end, sag);
    this.showShark();

    this.mark.visible = phase === "charging";
    if (this.mark.visible) {
      const { x, z } = session.target;
      this.mark.position.set(x, 0.03, z);
      const { color } = this.mark.material as { color: { set: (color: string) => void } };
      color.set(session.place.isFishable(x, z) ? "#d8f08a" : "#ff7a66");
    }
  }

  /** Builds again only the parts that changed. */
  private showTackle(game: GameState) {
    const before = this.game;
    if (game === before) return;
    this.game = game;
    const { tackle, baitId } = game;
    const line = partOf(tackle, "line");
    if (tackle.rod !== before?.tackle.rod) this.rod.setRod(partOf(tackle, "rod"));
    if (tackle.reel !== before?.tackle.reel || tackle.line !== before.tackle.line) {
      this.rod.setReel(partOf(tackle, "reel"), line);
      this.line.setColor(line.color);
    }
    const isSameEnd = tackle.float === before?.tackle.float && tackle.hook === before.tackle.hook && baitId === before.baitId;
    if (!isSameEnd && !this.session.isLure) {
      const end = createFloat(tackle.float);
      const rigging = createRigging(tackle.hook, baitId);
      rigging.position.y = -0.1;
      end.add(rigging);
      this.swap(this.float, end);
    }
    if (baitId !== before?.baitId && this.session.isLure) this.swap(this.lure, createLure(baitId));
  }

  private swap(holder: Group, model: Group) {
    for (const old of [...holder.children]) {
      old.removeFromParent();
      old.traverse((part) => {
        if (part instanceof Mesh) part.geometry.dispose();
      });
    }
    this.assignLayer(model);
    holder.add(model);
  }

  private placeHands(delta: number, camera: Camera, speed: number) {
    const { session, phase, pose } = this;
    this.hands.position.copy(camera.position);
    this.hands.quaternion.copy(camera.quaternion);

    const goal = { ...POSES[phase] };
    // Portrait screens are narrow: bring the rod towards the middle.
    if (camera instanceof PerspectiveCamera && camera.aspect < 1) {
      goal.x *= 0.5;
      goal.turn *= 0.6;
    }
    if (phase === "charging") {
      goal.lift += session.power * 62;
      goal.y += session.power * 0.07;
    } else if (phase === "casting" && session.phaseTime > 0.35) {
      goal.lift = POSES.waiting.lift;
    } else if (phase === "fighting" && session.fight) {
      goal.lift += (session.fight.running ? -9 : 5) + (session.reeling ? 5 : 0);
    }
    const pace = phase === "casting" ? 20 : phase === "hooking" ? 16 : 6;
    for (const key of ["x", "y", "z", "lift", "turn"] as const) {
      pose[key] = damp(pose[key], goal[key], pace, delta);
    }

    // Breathing, steps, and the shake of a line about to snap
    this.walked += speed * delta * 5.4;
    this.stowed = damp(this.stowed, session.getView().isIndoors ? 1 : 0, 6, delta);
    this.hands.visible = this.water.visible = this.stowed < 0.9;
    const breath = Math.sin(this.time.value * 1.5) * 0.0025;
    const step = Math.min(1, speed / 2);
    const strain =
      phase === "fighting" && session.fight ? Math.max(0, session.fight.tension - 0.7) : 0;
    const shake = Math.sin(this.time.value * 61) * strain * 0.006;
    const { root } = this.rod;
    root.position.set(
      pose.x + Math.sin(this.walked) * 0.006 * step + shake,
      pose.y - this.stowed * 0.75 + breath - Math.abs(Math.cos(this.walked)) * 0.008 * step + shake,
      pose.z,
    );
    root.rotation.set(degToRad(pose.lift - 90 + shake * 60), degToRad(pose.turn), degToRad(-4));

    const isReeling =
      phase === "fighting" || phase === "retrieving" ? session.reeling : phase === "finishing";
    if (isReeling) this.crank -= delta * 11;
    this.rod.crank.rotation.x = this.crank;
    const { left } = this.arms;
    left.position
      .copy(this.rod.knob)
      .applyAxisAngle(this.helper.set(1, 0, 0), this.crank)
      .add(this.rod.crank.position);
    left.position.x -= 0.006;
    left.rotation.set(0.35, 0.25, 0.42);
  }

  private bendRod(delta: number) {
    const { phase, session } = this;
    const { fight } = session;
    let load = 0.02;
    if (phase === "fighting" && fight) load = 0.12 + Math.min(1.15, fight.tension) * 0.72;
    else if (phase === "hooking" || phase === "finishing") load = 0.4;
    else if (phase === "bite") load = 0.1 + Math.abs(Math.sin(this.time.value * 17)) * 0.08;
    else if (phase === "caught" && this.fish) load = 0.12 + Math.min(0.4, this.fish.length * 0.28);
    else if (phase === "charging") load = 0.05;
    // The lip of the lure makes the tip tremble.
    else if (phase === "retrieving" && session.reeling) load = 0.11 + Math.sin(this.time.value * 26) * 0.012;
    // Whips forward when the cast is released.
    const whip = phase === "casting" ? Math.sin(Math.min(1, session.phaseTime / 0.3) * Math.PI) * -0.35 : 0;

    // Pulls towards the other end of the line, seen from the rod.
    this.rod.root.updateWorldMatrix(true, false);
    const pull = this.rod.root.worldToLocal(this.helper.copy(this.end)).setY(0).normalize();
    this.bendGoal.set(pull.x * load, pull.z * load + whip);
    const { bend } = this.rod;
    bend.x = damp(bend.x, this.bendGoal.x, 12, delta);
    bend.y = damp(bend.y, this.bendGoal.y, whip ? 40 : 12, delta);
  }

  /** Moves the float or the lure, which is where the line ends. */
  private placeEnd(delta: number, entered: boolean, camera: Camera) {
    const { phase, session, end, float, lure } = this;
    const { target, phaseTime } = session;
    const time = this.time.value;
    const isShown = phase !== "caught" && phase !== "finishing";
    float.visible = isShown && !session.isLure;
    lure.visible = isShown && session.isLure;
    float.rotation.set(0, 0, 0);
    // Hangs from its nose.
    lure.rotation.set(-Math.PI / 2, 0, 0, "XYZ");

    if (phase === "ready" || phase === "charging") {
      // Hangs from the tip and swings behind its movement.
      this.helper.copy(this.tip).y -= 0.62;
      this.swing.addScaledVector(this.helper.sub(end), delta * 70).multiplyScalar(Math.exp(-delta * 5));
      end.addScaledVector(this.swing, delta);
      if (end.distanceTo(this.tip) > 1.4) {
        end.copy(this.tip).y -= 0.62;
        this.swing.set(0, 0, 0);
      }
      float.rotation.set(this.swing.z * 0.12, 0, -this.swing.x * 0.12);
      lure.rotation.set(-Math.PI / 2 + this.swing.z * 0.12, this.swing.x * 0.12, time * 0.5);
    } else if (phase === "casting") {
      const t = clamp((phaseTime - FLIGHT_START) / (FLIGHT_END - FLIGHT_START), 0, 1);
      if (t === 0) {
        this.launch.copy(this.tip);
        this.nextSplash = 1;
      }
      end.lerpVectors(this.launch, target, t);
      end.y += Math.sin(t * Math.PI) * (1.2 + this.launch.distanceTo(target) * 0.13);
      if (t === 1 && this.nextSplash === 1) {
        this.nextSplash = 0;
        this.disturb(target.x, target.z, 0.8);
      }
    } else if (phase === "waiting") {
      // The fish tries the bait before taking it.
      const nibble = session.biteIn < 1.6 && Math.sin(time * 9) > 0.72 ? 0.035 : 0;
      if (nibble && time > this.nextSplash) {
        this.nextSplash = time + 0.45;
        this.splash(target.x, target.z, 0.3);
      }
      end.set(target.x, Math.sin(time * 1.7) * 0.008 - nibble, target.z);
      float.rotation.set(Math.sin(time * 1.3) * 0.12, 0, Math.cos(time * 1.1) * 0.12);
    } else if (phase === "retrieving") {
      this.swimLure(entered);
    } else if (phase === "bite" || phase === "hooking") {
      if (entered && (phase === "bite" || session.isLure)) this.disturb(target.x, target.z, 1);
      end.set(
        target.x + Math.sin(time * 23) * 0.04,
        -0.13 + Math.sin(time * 19) * 0.04,
        target.z + Math.cos(time * 21) * 0.04,
      );
      if (time > this.nextSplash) {
        this.nextSplash = time + 0.3;
        this.splash(target.x, target.z, 0.7);
      }
    } else if (phase === "fighting" && session.fight) {
      this.followFish(delta, entered);
    } else if (phase === "finishing" && session.bittenAt !== this.bite.at) {
      this.helper.set(0, -0.5, -1.4).applyQuaternion(camera.quaternion).add(camera.position);
      end.lerp(this.helper.setY(0.1), 1 - Math.exp(-delta * 3));
    }
    float.position.copy(end);
    lure.position.copy(end);
  }

  /** Follows the lure of the session, with its wake and that of a chasing fish. */
  private swimLure(entered: boolean) {
    const { session, end, lure } = this;
    const { player, reeling, isChased } = session;
    const time = this.time.value;
    if (entered) this.nextSplash = time;
    end.copy(session.lure);

    const away = Math.atan2(player.x - end.x, player.z - end.z);
    const beat = reeling ? time * 24 : time * 3;
    lure.rotation.set(
      reeling ? 0.12 : 0.55,
      away + Math.sin(beat) * (reeling ? 0.34 : 0.05),
      Math.sin(beat + 1) * (reeling ? 0.4 : 0.08),
      "YXZ",
    );
    if (!reeling || time < this.nextSplash) return;
    this.nextSplash = time + (isChased ? 0.12 : 0.17);
    this.disturb(end.x, end.z, 0.5);
    if (isChased) {
      // The back of the fish pushes water a little behind.
      const gap = 0.55 + Math.random() * 0.5;
      const x = end.x - Math.sin(away) * gap + (Math.random() - 0.5) * 0.3;
      const z = end.z - Math.cos(away) * gap + (Math.random() - 0.5) * 0.3;
      if (Math.random() < 0.5) this.disturb(x, z, 0.8);
      else this.splash(x, z, 0.9);
    }
  }

  private followFish(delta: number, entered: boolean) {
    const { session, end } = this;
    const fight = session.fight!;
    const { player, target } = session;
    // The fight starts at the distance of the cast, wherever the player has walked since.
    if (entered) this.gap = Math.hypot(end.x - player.x, end.z - player.z) - fight.distance;
    this.gap *= Math.exp(-delta * 1.2);
    const distance = Math.max(1, fight.distance + this.gap);
    // From where the player is now to where the fish is now, so walking changes the angle.
    const base = Math.atan2(end.x - player.x, end.z - player.z);
    const home = Math.atan2(target.x - player.x, target.z - player.z);
    const strayed = Math.atan2(Math.sin(base - home), Math.cos(base - home));
    // Runs sideways as well as away.
    if (Math.abs(strayed) > 0.75) this.side = -Math.sign(strayed);
    else if (Math.random() < delta * 0.5) this.side *= -1;
    const pace = fight.running ? 1.5 * fight.effort : 0.25;
    // A little ahead of the fish, which follows this point.
    const angle = base + (this.side * pace) / FOLLOW / Math.max(2, distance);

    const x = player.x + Math.sin(angle) * distance;
    const z = player.z + Math.cos(angle) * distance;
    if (session.place.isFishable(x, z)) {
      const follow = 1 - Math.exp(-delta * FOLLOW);
      end.x = lerp(end.x, x, follow);
      end.z = lerp(end.z, z, follow);
    } else {
      this.side *= -1;
    }
    const time = this.time.value;
    end.y = damp(end.y, fight.running ? -0.14 : -0.03, 6, delta) + Math.sin(time * 15) * 0.004;
    if (time > this.nextSplash) {
      this.nextSplash = time + (fight.running ? 0.24 : 0.7);
      if (fight.running && Math.random() < 0.3) this.disturb(end.x, end.z, 0.9);
      else this.splash(end.x, end.z, fight.running ? 0.8 : 0.35);
    }
  }

  /** The fin that circles closer and closer, and the leap when it takes the fish. */
  private showShark() {
    const { session, shark, bite, end } = this;
    const time = this.time.value;
    if (session.bittenAt !== bite.at) {
      bite.at = session.bittenAt;
      bite.x = end.x;
      bite.z = end.z;
      // Across the view, to be seen from the side.
      bite.heading = Math.atan2(end.x - session.player.x, end.z - session.player.z) + Math.PI / 2;
      this.disturb(end.x, end.z, 1);
      this.nextSplash = 0;
    }
    const since = (performance.now() - bite.at) / 1000;
    const left = session.sharkIn;
    const isLeaping = since < LEAP;
    // The line is cut.
    this.line.visible = !isLeaping;
    if (isLeaping) this.float.visible = this.lure.visible = false;
    shark.visible = isLeaping || left !== null;

    if (isLeaping) {
      const t = since / LEAP;
      const along = (t - 0.5) * 3.6;
      shark.position.set(bite.x + Math.sin(bite.heading) * along, -1.4 + Math.sin(t * Math.PI) * 3, bite.z + Math.cos(bite.heading) * along);
      // Nose up on the way out, down on the way in.
      shark.rotation.set(-Math.cos(t * Math.PI) * 1.1, bite.heading, Math.sin(t * Math.PI * 2) * 0.25);
      if (time > this.nextSplash && (t < 0.2 || t > 0.75)) {
        this.nextSplash = time + 0.12;
        this.disturb(shark.position.x, shark.position.z, 1);
      }
    } else if (left !== null) {
      const radius = 0.9 + Math.max(0, left) * 1.3;
      const angle = time * 1.9;
      // Only the fin and the back of the tail break the surface.
      shark.position.set(end.x + Math.sin(angle) * radius, -0.55, end.z + Math.cos(angle) * radius);
      shark.rotation.set(0, angle + Math.PI / 2, Math.sin(time * 7) * 0.08);
      if (time > this.nextSplash) {
        this.nextSplash = time + 0.2;
        this.splash(shark.position.x, shark.position.z, 0.6);
      }
    }
  }

  /** Lifts the fish out of the water and holds it in front of the player. */
  private showFish(delta: number, camera: Camera) {
    const { caught } = this.session.getView();
    if (caught?.id !== this.fish?.id) {
      if (this.fish?.mesh) this.water.remove(this.fish.mesh);
      this.fish = null;
      if (caught && findSpecies(caught.speciesId)) {
        const entry = { id: caught.id, mesh: null as Mesh | null, length: fishLength(caught.grams) };
        this.fish = entry;
        this.disturb(this.end.x, this.end.z, 1);
        createFish(illustrationOf(caught.speciesId), this.time).then((mesh) => {
          if (this.fish !== entry) return;
          entry.mesh = mesh;
          mesh.scale.setScalar(entry.length);
          mesh.rotation.order = "YXZ";
          this.assignLayer(mesh);
          this.water.add(mesh);
        }, console.error);
      }
    }
    if (this.phase !== "caught" || !this.fish) return;

    const { mesh, length } = this.fish;
    const depth = 0.48 + length * 1.1;
    this.helper
      .set(-0.05 * depth, 0.12 + length * 0.36, -depth)
      .applyQuaternion(camera.quaternion)
      .add(camera.position);
    this.end.lerp(this.helper, 1 - Math.exp(-delta * 4.5));
    if (!mesh) return;
    const time = this.time.value;
    mesh.position.copy(this.end).y -= length * 0.5;
    const facing = Math.atan2(camera.position.x - mesh.position.x, camera.position.z - mesh.position.z);
    // Head up, turning slowly to show both sides.
    mesh.rotation.set(0, facing + Math.sin(time * 0.9) * 0.6, -Math.PI / 2 + Math.sin(time * 2.1) * 0.04);
  }
}
