import { LOBO_TITLE } from "../src/features/audio/songs.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { Lobo, LOCK_MS, roundCorners, type LoboEvent, type LoboState } from "../src/features/game/lobo.ts";
import { canStand, LOBO_PATH, RADIO, VENUES } from "../src/features/scenes/cafe-del-bosque/layout.ts";

const newLobo = () => new Lobo(LOBO_PATH, [RADIO.x, RADIO.z]);

test("Jere runs where a player can walk, without crossing anything", () => {
  const way = roundCorners(LOBO_PATH);
  for (let i = 1; i < way.length; i++) {
    const [[ax, az], [bx, bz]] = [way[i - 1], way[i]];
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.05);
    for (let k = 0; k <= steps; k++) {
      const [x, z] = [ax + ((bx - ax) * k) / steps, az + ((bz - az) * k) / steps];
      assert.ok(canStand(x, z), `blocked at ${x.toFixed(2)}, ${z.toFixed(2)}`);
    }
  }
});

test("he howls, takes the radio for ten minutes and goes back to dance, without jumps", () => {
  const lobo = newLobo();
  const home = { x: lobo.x, z: lobo.z };
  assert.ok(!lobo.isBusy);
  assert.ok(lobo.start({ x: home.x, z: home.z + 1 }));

  const states: LoboState[] = [lobo.state];
  const events: [LoboEvent, number][] = [];
  const step = 1 / 30;
  let now = 0;
  let arrived = { x: 0, z: 0 };
  while (lobo.isBusy && now < LOCK_MS + 120_000) {
    const before = { x: lobo.x, z: lobo.z };
    const event = lobo.update(step, now);
    if (event) events.push([event, now]);
    assert.ok(Math.hypot(lobo.x - before.x, lobo.z - before.z) < 0.15, `jump in ${lobo.state}`);
    if (states.at(-1) !== lobo.state) states.push(lobo.state);
    // Nobody can start it again while it runs.
    assert.equal(lobo.isBusy && lobo.start(home), false);
    if (lobo.state === "playing") {
      arrived = { x: lobo.x, z: lobo.z };
      assert.ok(lobo.lockLeft(now)! <= LOCK_MS / 1000);
    } else assert.equal(lobo.lockLeft(now), null);
    // The page can sleep while he plays: the ten minutes are of the clock.
    now += lobo.state === "playing" ? 1000 : step * 1000;
  }

  assert.deepEqual(states, [
    "stopping", "crouching", "howling", "rising", "running", "tuning", "playing", "leaving", "returning", "dancing",
  ]);
  assert.deepEqual(events.map(([event]) => event), ["howl", "lock", "unlock"]);
  assert.ok(events[2][1] - events[1][1] >= LOCK_MS && events[2][1] - events[1][1] <= LOCK_MS + 1000);
  assert.ok(Math.hypot(arrived.x - RADIO.x, arrived.z - RADIO.z) < 1, "in front of the radio");
  assert.ok(Math.hypot(lobo.x - home.x, lobo.z - home.z) < 0.01, "back on the floor");
  assert.ok(lobo.start(home), "and it can happen again");
});

test("there is one place to talk to each game of the casino and to the club", () => {
  for (const kind of ["casino", "slots", "dance", "dj"]) assert.ok(VENUES.some((venue) => venue.kind === kind), kind);
  const slots = VENUES.find(({ kind }) => kind === "slots")!;
  assert.ok(canStand(slots.x, slots.z));
});

test("Jere takes the player's copy of his song by its file name, and no other", () => {
  for (const title of ["cancion de el lobo", "Canción de El Lobo", "cancion_del_lobo"]) assert.ok(LOBO_TITLE.test(title), title);
  for (const title of ["cancio numero cuatro", "Joani Adventures", "Aullido en el muelle"]) assert.ok(!LOBO_TITLE.test(title), title);
});
