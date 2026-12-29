import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { biteChances, retrieveLength, rollAttack, rollBite } from "../src/features/game/bite.ts";
import {
  BAITS,
  fishValue,
  RODS,
  SPECIES,
  type Rod,
  type Species,
} from "../src/features/game/catalog.ts";
import {
  replayFight,
  startFight,
  stepFight,
  type FightSetup,
} from "../src/features/game/fight.ts";
import {
  canStand,
  facesDoor,
  FISHING_SPOTS,
  isFishable,
  isIndoors,
  isOnDock,
  SPAWN,
  spotAt,
  VENUES,
} from "../src/features/scenes/cafe-del-bosque/layout.ts";
import { createRandom } from "../src/components/three/noise.ts";

const species = (id: string) => SPECIES.find((it) => it.id === id) as Species;
const rod = (id: string) => RODS.find((it) => it.id === id) as Rod;

function setup(fish: Species, share: number, rodId: string, seed: number): FightSetup {
  const [min, max] = fish.weight;
  return {
    seed,
    distance: 8,
    grams: min + (max - min) * share,
    difficulty: fish.difficulty,
    rod: rod(rodId),
  };
}

/** Plays like a person: reacts to the tension of a quarter of a second ago. */
function play(options: FightSetup) {
  const fight = startFight(options);
  const seen: number[] = [];
  const toggles: number[] = [];
  let reeling = false;
  while (!fight.result) {
    seen.push(fight.tension);
    const tension = seen[Math.max(0, seen.length - 8)];
    const wanted: boolean = tension > 0.82 ? false : tension < 0.55 ? true : reeling;
    if (wanted !== reeling) toggles.push(fight.tick);
    reeling = wanted;
    stepFight(fight, reeling);
  }
  return { fight, toggles };
}

const wins = (fish: Species, share: number, rodId: string) =>
  Array.from({ length: 60 }, (_, i) => play(setup(fish, share, rodId, i * 7919)))
    .filter(({ fight }) => fight.result === "landed").length;

test("the server replays a fight exactly as it was played", () => {
  for (const fish of SPECIES) {
    for (let seed = 1; seed <= 20; seed++) {
      const options = setup(fish, 0.3, "spinning", seed * 104729);
      const { fight, toggles } = play(options);
      const replay = replayFight(options, toggles);
      assert.equal(replay?.result, fight.result);
      assert.equal(replay?.tick, fight.tick);
      assert.equal(replay?.distance, fight.distance);
    }
  }
});

test("malformed fight logs are rejected", () => {
  const options = setup(species("boga"), 0.3, "spinning", 5);
  const { toggles } = play(options);
  assert.equal(replayFight(options, [5, 5]), null);
  assert.equal(replayFight(options, [9, 3]), null);
  assert.equal(replayFight(options, [-1]), null);
  assert.equal(replayFight(options, [0.5]), null);
  // Input after the end of the fight.
  assert.equal(replayFight(options, [...toggles, 5000]), null);
  // Never reeling loses the fish.
  assert.notEqual(replayFight(options, [])?.result, "landed");
});

test("the first rod lands small fish but not a dorado", () => {
  assert.equal(wins(species("mojarra"), 0.5, "mojarrera"), 60);
  assert.ok(wins(species("bagre-amarillo"), 0.3, "mojarrera") > 50);
  assert.equal(wins(species("dorado"), 0.3, "mojarrera"), 0);
});

test("each better rod reaches further and lands bigger fish", () => {
  for (let i = 1; i < RODS.length; i++) {
    assert.ok(RODS[i].reach > RODS[i - 1].reach);
    assert.ok(RODS[i].strength > RODS[i - 1].strength);
    assert.ok(RODS[i].price > RODS[i - 1].price);
  }
  assert.ok(wins(species("dorado"), 0.6, "spinning") > wins(species("dorado"), 0.6, "telescopica"));
  assert.ok(wins(species("surubi"), 0.6, "surubicera") > 50);
});

test("reeling without rest snaps the line with a strong fish", () => {
  const options = setup(species("tararira"), 0.4, "telescopica", 3);
  assert.equal(replayFight(options, [0])?.result, "snapped");
});

test("every bait attracts its own species and something always bites", () => {
  for (const bait of BAITS) {
    for (const distance of [3, 8, 14, 22]) {
      const total = biteChances(bait.id, distance).reduce((sum, it) => sum + it.chance, 0);
      assert.ok(total > 0, `${bait.id} at ${distance} m`);
    }
  }
  const share = (baitId: "pan" | "senuelo", id: string) => {
    const chances = biteChances(baitId, 18);
    const total = chances.reduce((sum, it) => sum + it.chance, 0);
    return chances.find((it) => it.species.id === id)!.chance / total;
  };
  assert.equal(share("pan", "dorado"), 0);
  assert.ok(share("senuelo", "dorado") > 0.2);
});

test("a lure is attacked on its way back, never before it moves nor at the dock", () => {
  const lure = BAITS.find((bait) => "isLure" in bait)!;
  const random = createRandom(23).next;
  const count = (distance: number) => {
    let attacks = 0;
    for (let i = 0; i < 3000; i++) {
      const { after } = rollAttack(lure, distance, distance - 2, random);
      if (after === null) continue;
      attacks++;
      assert.ok(after >= 1);
      assert.ok(distance - after >= 4);
    }
    return attacks / 3000;
  };
  const [short, long] = [count(8), count(18)];
  assert.ok(short > 0.15 && short < long, `${short} ${long}`);
  assert.ok(long < 0.95, "some casts bring nothing");
});

test("a lure swims until the dock stops it", () => {
  // From the walkway towards open water: nothing on the way but the walkway.
  const side = retrieveLength([6.4, 8], [-3, 8], isFishable);
  assert.ok(side > 7 && side < 8.5, String(side));
  // From the far end of the platform, across it.
  assert.ok(retrieveLength([6.4, 13.6], [6.4, 24], isFishable) < 8);
  assert.equal(retrieveLength([6.4, 14], [6.4, 13], isFishable), 0);
});

test("weights stay within the species and prices grow with weight", () => {
  const random = createRandom(11).next;
  for (let i = 0; i < 4000; i++) {
    const { species: fish, grams, delay } = rollBite(BAITS[i % BAITS.length], i % 22, random);
    assert.ok(grams >= fish.weight[0] && grams <= fish.weight[1]);
    assert.ok(delay > 2000 && delay <= 11000);
    assert.ok(fishValue(fish, grams) >= 1);
  }
  for (const fish of SPECIES) {
    assert.ok(fishValue(fish, fish.weight[1]) > fishValue(fish, fish.weight[0]));
  }
});

test("every species has its row in the database and its drawing", () => {
  const sql = readFileSync("supabase/migrations/20261230000000_create_fishing_economy.sql", "utf8");
  assert.ok(SPECIES.length >= 8);
  for (const { id, name } of SPECIES) {
    assert.ok(sql.includes(`('${id}', '${name}', '/peces/${id}.svg')`), id);
    assert.ok(existsSync(`public/peces/${id}.svg`), id);
  }
});

/** Every place that a player can walk to from where the game starts. */
function walkEverywhere() {
  const step = 0.1;
  const key = (i: number, j: number) => `${i},${j}`;
  const seen = new Set([key(0, 0)]);
  const queue = [[0, 0]];
  const places: [number, number][] = [];
  while (queue.length) {
    const [i, j] = queue.pop()!;
    places.push([SPAWN.x + i * step, SPAWN.z + j * step]);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = key(i + di, j + dj);
      if (seen.has(next) || !canStand(SPAWN.x + (i + di) * step, SPAWN.z + (j + dj) * step)) continue;
      seen.add(next);
      queue.push([i + di, j + dj]);
    }
  }
  return places;
}

test("every establishment and fishing spot is reached on foot", () => {
  const places = walkEverywhere();
  for (const { kind, x, z, radius } of VENUES) {
    assert.ok(places.some((place) => Math.hypot(place[0] - x, place[1] - z) < radius * 0.8), kind);
  }
  const longest = RODS[RODS.length - 1].reach;
  for (const { id, x, z, radius } of FISHING_SPOTS) {
    assert.ok(isFishable(x, z), id);
    assert.equal(spotAt(x + radius * 0.9, z)?.id, id);
    const isReached = places.some(([px, pz]) => isOnDock(px, pz) && Math.hypot(px - x, pz - z) < longest);
    assert.ok(isReached, id);
  }
  // The only way in is the door.
  const crossings = places.filter(([x, z]) => Math.abs(z + 4.9) < 0.06 && x > 4.9 && x < 7.7);
  assert.ok(crossings.length > 0 && crossings.every(([x]) => x > 5.5 && x < 7));
  assert.ok(!isIndoors(6.3, -4) && isIndoors(6.3, -6) && isIndoors(0, -2) && isIndoors(9, -2));
  assert.ok(facesDoor(6.3, -9) && !facesDoor(0, -2) && !facesDoor(-9, -14));
});

test("a fishing spot favours its own species", () => {
  const share = (spot?: (typeof FISHING_SPOTS)[number]) => {
    const chances = biteChances("mojarra", 18, spot);
    const total = chances.reduce((sum, it) => sum + it.chance, 0);
    return chances.find((it) => it.species.id === "surubi")!.chance / total;
  };
  const deep = FISHING_SPOTS.find((spot) => spot.id === "pozo");
  assert.ok(share(deep) > share() * 1.5);
});

test("players stay on the dock and only fish from it", () => {
  assert.ok(canStand(SPAWN.x, SPAWN.z));
  assert.ok(canStand(6.4, 6), "walkway");
  assert.ok(!canStand(2, 8), "water");
  assert.ok(!canStand(4.9, -3), "the wall between the bay and the casino");
  assert.ok(isOnDock(6.4, 6));
  assert.ok(!isOnDock(6.4, -3), "inside the café");
  assert.ok(isFishable(0, 10));
  assert.ok(!isFishable(6.4, 6), "under the dock");
  assert.ok(!isFishable(0, -4), "the building");
  assert.ok(!isFishable(-30, 10), "the bank");
});
