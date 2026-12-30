import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { biteChances, retrieveLength, rollAttack, rollBite } from "../src/features/game/bite.ts";
import {
  BAITS,
  fishValue,
  SPECIES,
  type Bait,
  type Species,
} from "../src/features/game/catalog.ts";
import {
  colorOf,
  findRouletteBet,
  isChoice,
  MAX_PRIZE,
  OUTCOMES,
  payout,
  pays,
  POINTS_BET,
  REEL,
  ROULETTE_BETS,
  stopsOf,
  SYMBOLS,
  WHEEL,
  type Game,
} from "../src/features/game/casino.ts";
import {
  assemble,
  equip,
  findMismatch,
  GEAR,
  listGear,
  SLOTS,
  STARTER,
  weakestParts,
  type Slot,
  type Tackle,
} from "../src/features/game/gear.ts";
import {
  heaviestCatch,
  kilosHeld,
  replayFight,
  startFight,
  stepFight,
  sharkTick,
  seedWithEarlyShark,
  SHARK_WARNING,
  TICKS_PER_SECOND,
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
const bait = (id: string) => BAITS.find((it) => it.id === id) as Bait;

/** Each rod with the reel, the line and the hook of its strength. */
const KITS: Tackle[] = GEAR.rod.map((rod, i) => ({
  ...STARTER, rod: rod.id, reel: GEAR.reel[i].id, line: GEAR.line[i].id, hook: GEAR.hook[i].id,
}));
const kit = (rodId: string) => KITS.find((it) => it.rod === rodId)!;

function setup(fish: Species, share: number, rodId: string, seed: number, changes?: Partial<Tackle>): FightSetup {
  const [min, max] = fish.weight;
  return {
    seed,
    distance: 8,
    grams: min + (max - min) * share,
    difficulty: fish.difficulty,
    gear: assemble({ ...kit(rodId), ...changes }, bait("pan")),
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

const wins = (fish: Species, share: number, rodId: string, changes?: Partial<Tackle>) =>
  Array.from({ length: 60 }, (_, i) => play(setup(fish, share, rodId, i * 7919, changes)))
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
  for (let i = 1; i < KITS.length; i++) {
    const [worse, better] = [KITS[i - 1], KITS[i]].map((tackle) => assemble(tackle, bait("pan")));
    assert.ok(better.reach > worse.reach);
    assert.ok(better.strength > worse.strength);
    assert.ok(better.speed > worse.speed);
    assert.ok(GEAR.rod[i].price > GEAR.rod[i - 1].price);
  }
  assert.ok(wins(species("dorado"), 0.6, "spinning") > wins(species("dorado"), 0.6, "telescopica"));
  assert.ok(wins(species("surubi"), 0.6, "surubicera") > 50);
});

test("every part of the equipment matters", () => {
  const strong = assemble(kit("surubicera"), bait("pan"));
  // The weakest part decides, and a small spool shortens the cast.
  assert.equal(assemble({ ...kit("surubicera"), line: "nylon" }, bait("pan")).strength, 1);
  assert.ok(assemble({ ...kit("surubicera"), reel: "reel-de-pasta", line: "nylon" }, bait("pan")).reach < strong.reach);
  assert.ok(assemble({ ...STARTER, float: "luminosa" }, bait("pan")).appeal > assemble(STARTER, bait("pan")).appeal);
  assert.equal(wins(species("dorado"), 0.3, "baitcasting", { line: "nylon", reel: "reel-de-pasta" }), 0);
  // A better hook never lands fewer fish than the free one.
  for (const id of ["boga", "tararira", "dorado"]) {
    assert.ok(wins(species(id), 0.5, "spinning", { hook: "forjado" }) >= wins(species(id), 0.5, "spinning"), id);
  }
  // Lures bring their own hooks and go without a float.
  const lure = bait("senuelo");
  assert.deepEqual(assemble({ ...STARTER, hook: "forjado", float: "luminosa" }, lure), assemble(STARTER, lure));
});

test("bigger fish need a better line, hook and rod", () => {
  for (const slot of ["rod", "line", "hook"] as const) {
    const held = GEAR[slot].map(({ strength }) => kilosHeld(strength));
    assert.deepEqual(held, [2, 6, 20, 50, 100, 165], slot);
  }
  // What the backpack promises is what happens in the fight.
  for (const tackle of KITS.slice(1)) {
    const { strength } = assemble(tackle, bait("pan"));
    for (const id of ["carpa", "dorado", "manguruyu"]) {
      const fish = species(id);
      const [min, max] = fish.weight;
      const share = (heaviestCatch(strength, fish.difficulty) - min) / (max - min);
      if (share > 0) assert.ok(wins(fish, Math.min(1, share), tackle.rod) > 40, `${id} with ${tackle.rod}`);
    }
  }
  const giant = species("manguruyu");
  assert.equal(wins(giant, 0.5, "titan", { line: "nylon" }), 0);
  assert.equal(wins(giant, 0.5, "titan", { hook: "alambre" }), 0);
  assert.ok(wins(giant, 0.5, "titan") > 50);
  assert.deepEqual(weakestParts({ ...kit("titan"), hook: "acero" }, bait("pan")), ["hook"]);
  assert.deepEqual(weakestParts({ ...kit("titan"), hook: "acero" }, bait("jig")), ["rod", "line"]);
});

test("incompatible parts are rejected and lighter ones adjust the rest", () => {
  const owned = SLOTS.flatMap((slot) => listGear(slot).map(({ id }) => id));
  assert.equal(findMismatch(STARTER), null);
  for (const tackle of KITS) assert.equal(findMismatch(tackle), null, tackle.rod);
  assert.ok("problem" in equip(STARTER, "reel", "rotativo", owned));
  assert.ok("problem" in equip(STARTER, "line", "trenzado", owned));
  const lighter = equip(kit("surubicera"), "rod", "telescopica", owned);
  assert.deepEqual("tackle" in lighter && [lighter.tackle.reel, lighter.tackle.line], ["frontal-2000", "monofilamento"]);
  // Only with parts that the player has.
  const poor = equip(kit("surubicera"), "rod", "telescopica", ["telescopica"]);
  assert.deepEqual("tackle" in poor && [poor.tackle.reel, poor.tackle.line], ["reel-de-pasta", "nylon"]);
  // Whatever is put on, the result always works.
  for (const start of [STARTER, ...KITS]) {
    for (const slot of SLOTS) {
      for (const { id } of listGear(slot)) {
        const change = equip(start, slot, id, owned);
        if ("tackle" in change) assert.equal(findMismatch(change.tackle), null, `${start.rod} ${id}`);
      }
    }
  }
});

test("every item has its own id, its picture and a free first option", () => {
  const ids = [...BAITS.map(({ id }) => id as string), ...SLOTS.flatMap((slot) => listGear(slot).map(({ id }) => id))];
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.ok(existsSync(`public/equipo/${id}.svg`), id);
  for (const slot of SLOTS as Slot[]) {
    const [first, ...rest] = listGear(slot);
    assert.equal(first.price, 0);
    assert.equal(first.id, STARTER[slot]);
    assert.ok(rest.every(({ price }) => price > 0));
  }
});

test("players who had a rod keep a reel, a line and a hook of its size", () => {
  const sql = readFileSync("supabase/migrations/20270101000000_create_tackle_and_bets.sql", "utf8");
  // The titan did not exist yet.
  for (const { rod, reel, line, hook } of KITS.slice(1, 5)) {
    assert.ok(sql.includes(`('${rod}', array['${reel}', '${line}', '${hook}'])`), rod);
    assert.ok(sql.includes(`('${rod}', '${reel}', '${line}', '${hook}')`), rod);
  }
  for (const [slot, id] of Object.entries(STARTER)) {
    if (slot !== "rod") assert.ok(sql.includes(`${slot}_id text not null default '${id}'`), id);
  }
});

/** Times the stake that a game gives back on average, and how often it gives something. */
function odds(game: Game, choice?: string) {
  const results = Array.from({ length: OUTCOMES[game] }, (_, section) => pays(game, choice, section));
  return {
    back: results.reduce((sum, times) => sum + times, 0) / results.length,
    wins: results.filter((times) => times > 0).length / results.length,
  };
}

test("the roulette has its 37 numbers and every bet favours the house equally", () => {
  assert.equal(new Set(WHEEL).size, 37);
  assert.equal(Math.max(...WHEEL), 36);
  assert.equal(WHEEL.filter((n) => colorOf(n) === "red").length, 18);
  assert.equal(WHEEL.filter((n) => colorOf(n) === "black").length, 18);
  for (const { id } of ROULETTE_BETS) {
    assert.ok(Math.abs(odds("roulette", id).back - 36 / 37) < 1e-9, id);
  }
  assert.ok(ROULETTE_BETS.every(({ id }) => !findRouletteBet(id)!.wins(0) || id === "n0"));
});

test("the slot machine gives back most of what is bet, and often", () => {
  const { back, wins } = odds("slots");
  assert.ok(back > 0.9 && back < 0.95, String(back));
  assert.ok(wins > 0.3, String(wins));
  assert.deepEqual(new Set(REEL), new Set(Object.keys(SYMBOLS)));
  const section = 3 + 7 * REEL.length + 15 * REEL.length ** 2;
  assert.deepEqual(stopsOf(section), [3, 7, 15]);
});

test("a game accepts only its own choices and no prize goes over the limit", () => {
  assert.ok(isChoice("roulette", "red") && isChoice("roulette", "n36") && isChoice("slots", undefined));
  assert.ok(!isChoice("roulette", "n37") && !isChoice("roulette", undefined) && !isChoice("slots", "red"));
  assert.equal(payout(POINTS_BET.max, 36), MAX_PRIZE);
  assert.equal(payout(POINTS_BET.min, 1.5), 8);
  assert.equal(payout(100, 0), 0);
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
      const { after } = rollAttack(lure, assemble(STARTER, lure), distance, distance - 2, random);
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
    const used = BAITS[i % BAITS.length];
    const { species: fish, grams, delay } = rollBite(used, assemble(KITS[i % KITS.length], used), i % 22, random);
    assert.ok(grams >= fish.weight[0] && grams <= fish.weight[1]);
    assert.ok(delay > 1000 && delay <= 11000);
    assert.ok(fishValue(fish, grams) >= 1);
  }
  for (const fish of SPECIES) {
    assert.ok(fishValue(fish, fish.weight[1]) > fishValue(fish, fish.weight[0]));
  }
});

test("a big hook keeps small fish away", () => {
  const average = (hook: string) => {
    const random = createRandom(5).next;
    const used = assemble({ ...STARTER, hook }, bait("lombriz"));
    let share = 0;
    for (let i = 0; i < 3000; i++) {
      const { species: fish, grams } = rollBite(bait("lombriz"), used, 9, random);
      share += (grams - fish.weight[0]) / (fish.weight[1] - fish.weight[0]) / 3000;
    }
    return share;
  };
  assert.ok(average("forjado") > average("alambre") * 1.1);
});

test("every species has its row in the database and its drawing", () => {
  const sql = ["20261230000000_create_fishing_economy", "20270102000000_add_big_fish"]
    .map((name) => readFileSync(`supabase/migrations/${name}.sql`, "utf8"))
    .join();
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
  const longest = GEAR.rod[GEAR.rod.length - 1].reach;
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

test("the first shark of a game is seen soon after the hook", () => {
  let n = 0;
  const seed = seedWithEarlyShark(() => Math.imul(++n, 2654435761) >>> 0);
  assert.ok(sharkTick(seed)! - SHARK_WARNING * TICKS_PER_SECOND <= 2.5 * TICKS_PER_SECOND);
});

test("a shark comes to a few fights, and the server replays it", () => {
  const seeds = Array.from({ length: 4000 }, (_, i) => Math.imul(i + 1, 2654435761) >>> 0);
  const visited = seeds.filter((seed) => sharkTick(seed) !== undefined);
  assert.ok(visited.length > seeds.length * 0.12 && visited.length < seeds.length * 0.2, String(visited.length));
  for (const seed of visited) {
    const tick = sharkTick(seed)!;
    assert.equal(tick, sharkTick(seed));
    // Long enough to be warned, and soon enough to reach a fight.
    assert.ok(tick > SHARK_WARNING * TICKS_PER_SECOND && tick <= 10 * TICKS_PER_SECOND, String(tick));
  }
  // Reeling now and then, a big fish is still far when the shark arrives.
  const options = { ...setup(species("surubi"), 0.5, "surubicera", visited[0]), shark: sharkTick(visited[0]) };
  const fight = replayFight(options, []);
  const free = replayFight({ ...options, shark: undefined }, []);
  assert.notEqual(free?.result, "eaten");
  if (free!.tick > options.shark!) {
    assert.equal(fight?.result, "eaten");
    assert.equal(fight?.tick, options.shark);
  }
});
