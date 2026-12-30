import assert from "node:assert/strict";
import { test } from "node:test";
import { CAKES, spareCake } from "../src/features/game/cakes.ts";
import { canStand, CELLAR, floorHeight, INTERIOR, isIndoors, SPAWN, VENUES } from "../src/features/scenes/cafe-del-bosque/layout.ts";

test("the pastry shop is walked to from the entrance, down the stairs", () => {
  const STEP = 0.2;
  const key = (x: number, z: number) => `${x.toFixed(1)} ${z.toFixed(1)}`;
  const queue: [number, number][] = [[SPAWN.x, SPAWN.z]];
  const seen = new Set<string>();
  const counter = VENUES.find(({ kind }) => kind === "pastry")!;
  let arrived = false;
  while (queue.length && !arrived) {
    const [x, z] = queue.pop()!;
    if (seen.has(key(x, z)) || !canStand(x, z)) continue;
    seen.add(key(x, z));
    arrived = z < CELLAR.stairs.bottom && Math.hypot(x - counter.x, z - counter.z) < counter.radius;
    for (const [dx, dz] of [[STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]]) {
      const next: [number, number] = [+(x + dx).toFixed(2), +(z + dz).toFixed(2)];
      // No step is higher than the legs can take.
      if (!seen.has(key(...next)) && Math.abs(floorHeight(...next) - floorHeight(x, z)) < 0.2) queue.push(next);
    }
  }
  assert.ok(arrived);
});

test("the stairs go down evenly from the floor of the café", () => {
  const x = (CELLAR.stairs.left + CELLAR.stairs.right) / 2;
  assert.equal(floorHeight(x, CELLAR.stairs.top + 0.1), INTERIOR.floor);
  let last = INTERIOR.floor;
  for (let z = CELLAR.stairs.top; z >= CELLAR.stairs.bottom - 1; z -= 0.1) {
    const height = floorHeight(x, z);
    assert.ok(height <= last && last - height < 0.1);
    assert.ok(isIndoors(x, z));
    last = height;
  }
  assert.ok(Math.abs(last - CELLAR.floor) < 1e-9);
});

test("the cake given away is the cheapest one that there is", () => {
  assert.equal(spareCake({}), undefined);
  assert.equal(spareCake({ "torta-selva": 2, "torta-chaja": 0, "torta-lemon": 1 })!.id, "torta-lemon");
  assert.equal(new Set(CAKES.map(({ id }) => id)).size, CAKES.length);
});
