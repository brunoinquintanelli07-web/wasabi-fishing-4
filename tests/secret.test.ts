import assert from "node:assert/strict";
import { test } from "node:test";
import { POCKET, REGROW_MS, Secret, SMOKE_SECONDS, TRIP_SECONDS } from "../src/features/game/secret.ts";
import { canStand, isBehindSecretDoor, isIndoors, SECRET, VENUES } from "../src/features/scenes/cafe-del-bosque/layout.ts";

test("the flask distorts for exactly ten seconds and then sight comes back little by little", () => {
  const secret = new Secret();
  assert.equal(secret.tripLevel(0), 0);
  assert.ok(secret.drink(1000));
  assert.equal(secret.tripLevel(1000 + 1000), 1);
  assert.equal(secret.tripLevel(1000 + TRIP_SECONDS * 1000 - 1), 1);
  const later = secret.tripLevel(1000 + TRIP_SECONDS * 1000 + 1000);
  assert.ok(later > 0 && later < 1);
  assert.ok(!secret.drink(1000 + 5000), "not again while it lasts");
  assert.equal(secret.tripLevel(1000 + 13_000), 0);
  assert.ok(secret.drink(20_000));
});

test("flowers are picked once until they grow back, and smoking spends one", () => {
  const secret = new Secret();
  assert.ok(!secret.light(0), "nothing to smoke");
  assert.ok(secret.pick(3, 0));
  assert.ok(!secret.pick(3, 10) && secret.isBare(3, 10));
  assert.ok(!secret.isBare(3, REGROW_MS));
  for (let plant = 0; plant < POCKET + 3; plant++) secret.pick(plant, 10);
  assert.equal(secret.flowers, POCKET);
  assert.ok(secret.light(100));
  assert.ok(!secret.light(200), "one at a time");
  assert.equal(secret.flowers, POCKET - 1);
  assert.equal(secret.smokeSeconds(100 + SMOKE_SECONDS * 1000), null);
});

test("the hidden room can be walked from its door to Wasabi and to every plant", () => {
  const STEP = 0.1;
  const key = (x: number, z: number) => `${Math.round(x / STEP)},${Math.round(z / STEP)}`;
  const seen = new Set<string>();
  const queue: [number, number][] = [[-5.5, -5.4]];
  const reached: [number, number][] = [];
  while (queue.length) {
    const [x, z] = queue.pop()!;
    if (seen.has(key(x, z)) || !canStand(x, z) || !isBehindSecretDoor(x, z)) continue;
    seen.add(key(x, z));
    reached.push([x, z]);
    for (const [dx, dz] of [[STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]]) {
      const next: [number, number] = [+(x + dx).toFixed(2), +(z + dz).toFixed(2)];
      if (!seen.has(key(...next))) queue.push(next);
    }
  }
  assert.ok(reached.length > 300, `only ${reached.length} places`);
  assert.ok(reached.every(([x, z]) => isIndoors(x, z)));
  for (const use of VENUES.filter(({ kind }) => kind === "plant" || kind === "wasabi")) {
    assert.ok(
      reached.some(([x, z]) => Math.hypot(use.x - x, use.z - z) <= use.radius - 0.15),
      `${use.kind} ${use.id ?? ""} is out of reach`,
    );
  }
  assert.equal(VENUES.filter(({ kind }) => kind === "plant").length, SECRET.plants.length);
});
