import assert from "node:assert/strict";
import { test } from "node:test";
import { CROWD, FIRST_WAIT, Gnomes, PARTS, type Gnome, type GnomeEvent } from "../src/features/game/gnomes.ts";
import { createRandom } from "../src/components/three/noise.ts";
import { canStand, floorHeight, groundHeight, isIndoors, isSolid } from "../src/features/scenes/cafe-del-bosque/layout.ts";

const GROUND = { canStand, floorHeight, groundHeight, isIndoors, isSolid };
const HALL = { x: 3.2, z: -7.6 };
const STEP = 1 / 60;
const newGnomes = (seed = 7) => {
  const random = createRandom(seed);
  return new Gnomes(GROUND, () => random.next());
};
const run = (gnomes: Gnomes, seconds: number, player = HALL, canCome = false) => {
  const events: GnomeEvent[] = [];
  for (let i = 0; i < Math.round(seconds / STEP); i++) events.push(...gnomes.update(STEP, player, canCome));
  return events;
};
const ahead = (gnome: Gnome, player = HALL) => ({ x: gnome.x - player.x, z: gnome.z - player.z });

test("they turn up once in a while, never at a bad moment", () => {
  const gnomes = newGnomes();
  run(gnomes, FIRST_WAIT[1] + 5);
  assert.equal(gnomes.list.length, 0, "no group while it cannot come");
  const events = run(gnomes, FIRST_WAIT[1] + 5, HALL, true);
  assert.ok(events.some(({ type }) => type === "appear"));
});

test("they are quick to come, and the wait goes on while the player is busy", () => {
  assert.ok(FIRST_WAIT[1] <= 15, "seen at the start of a game");
  const gnomes = newGnomes();
  run(gnomes, FIRST_WAIT[1] + 1);
  assert.equal(gnomes.list.length, 0);
  run(gnomes, STEP, HALL, true);
  assert.ok(gnomes.list.length > 0, "there at the first quiet moment");
});

test("they come close and punch, and get bored if left to it", () => {
  const gnomes = newGnomes();
  assert.equal(gnomes.summon(2, HALL), 2);
  const events = run(gnomes, 12);
  assert.ok(events.some(({ type }) => type === "punch"));
  for (const gnome of gnomes.list) assert.ok(Math.hypot(gnome.x - HALL.x, gnome.z - HALL.z) < 1.2);
  run(gnomes, 75);
  assert.equal(gnomes.list.length, 0);
});

test("a kick sends one flying like a rag doll, after which it is calm and leaves", () => {
  const gnomes = newGnomes();
  gnomes.summon(1, HALL);
  run(gnomes, 6);
  const [gnome] = gnomes.list;
  const start = gnome.parts.chest.y;
  const floor = floorHeight(gnome.x, gnome.z);
  assert.equal(gnomes.kick(HALL, ahead(gnome)), 1);
  assert.equal(gnomes.chasing, 0);
  let highest = start;
  let furthest = 0;
  const states = new Set<string>();
  for (let i = 0; i < 60 * 12 && gnomes.list.length; i++) {
    gnomes.update(STEP, HALL, false);
    states.add(gnome.state);
    highest = Math.max(highest, gnome.parts.chest.y);
    furthest = Math.max(furthest, Math.hypot(gnome.x - HALL.x, gnome.z - HALL.z));
    for (const part of PARTS) {
      const { x, y, z } = gnome.parts[part];
      assert.ok(Number.isFinite(x + y + z), "the doll holds together");
      assert.ok(y > floor - 0.05 && y < floor + 2.45, `inside floor and ceiling: ${y}`);
      assert.ok(Math.hypot(x - gnome.x, z - gnome.z) < 1.5, "no part drifts away");
    }
  }
  assert.ok(highest > start + 0.6 && furthest > 1.8, `flew ${highest - start} high, ${furthest} away`);
  assert.ok(states.has("flying") && states.has("dazed") && states.has("calm"));
  assert.ok(!states.has("chasing"), "never chases again");
  assert.equal(gnomes.list.length, 0);
});

test("a kick only reaches those in front and close", () => {
  const gnomes = newGnomes();
  gnomes.summon(1, HALL);
  run(gnomes, 6);
  const { x, z } = ahead(gnomes.list[0]);
  assert.equal(gnomes.kick(HALL, { x: -x, z: -z }), 0, "behind");
  assert.equal(gnomes.kick({ x: HALL.x + 4, z: HALL.z }, { x: 1, z: 0 }), 0, "far");
});

test("kicked off the dock, it splashes into the pond", () => {
  const player = { x: 6.4, z: 8 };
  const gnomes = newGnomes(3);
  gnomes.summon(1, player);
  run(gnomes, 5, player);
  const [gnome] = gnomes.list;
  [gnome.x, gnome.z] = [player.x + 0.55, player.z];
  run(gnomes, STEP, player);
  gnomes.kick(player, { x: 1, z: 0 });
  const events = run(gnomes, 6, player);
  assert.ok(events.some(({ type }) => type === "splash"));
  assert.equal(gnomes.list.length, 0);
});

test("a cake calms a whole gang", () => {
  const gnomes = newGnomes();
  assert.ok(gnomes.summon(6, HALL) >= CROWD);
  gnomes.feed();
  assert.equal(gnomes.chasing, 0);
  const events = run(gnomes, 4);
  assert.ok(!events.some(({ type }) => type === "punch"));
  assert.equal(gnomes.list.length, 0);
});

test("caught behind a corner, it slides round it and gets there", () => {
  // Past the end of the coffee bar, which hides the player by a few centimetres.
  const player = { x: 4.5, z: -7.6 };
  const gnomes = newGnomes();
  gnomes.summon(1, { x: 1.5, z: -7.4 });
  const [gnome] = gnomes.list;
  [gnome.x, gnome.z] = [0.78, -5.72];
  run(gnomes, 6, player);
  assert.ok(Math.hypot(gnome.x - player.x, gnome.z - player.z) < 1.2, `stuck at ${gnome.x}, ${gnome.z}`);
});
