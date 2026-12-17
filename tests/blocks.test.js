const test = require('node:test');
const assert = require('node:assert/strict');
const { createWorld, AIR, GRASS } = require('../js/blocks.js');

test('the same seed builds the same world', () => {
  const first = createWorld(7, []);
  const second = createWorld(7, []);
  assert.equal(first.solidCount(), second.solidCount());
  assert.ok(first.solidCount() > 1000);
  const spot = first.spawn();
  const other = second.spawn();
  assert.equal(spot.x, other.x);
  assert.equal(spot.y, other.y);
  assert.equal(spot.z, other.z);
  assert.equal(first.blocked(spot.x, spot.y, spot.z), false);
});

test('looking down hits ground, and the bottom layer stays put', () => {
  const world = createWorld(7, []);
  const spot = world.spawn();
  const hit = world.raycast(spot.x, spot.y + 1.62, spot.z, 0, -1, 0, 8);
  assert.ok(hit);
  assert.notEqual(hit.id, AIR);
  assert.equal(world.set(1, 0, 1, AIR), false);
  assert.notEqual(world.get(1, 0, 1), AIR);
  assert.equal(world.set(hit.x, hit.y, hit.z, AIR), true);
  assert.equal(world.get(hit.x, hit.y, hit.z), AIR);
  const next = world.raycast(spot.x, spot.y + 1.62, spot.z, 0, -1, 0, 8);
  assert.ok(next);
  assert.ok(next.y < hit.y);
  assert.equal(world.blocked(hit.x + 0.5, hit.y, hit.z + 0.5), false);
});

test('edits come back on the next world', () => {
  const world = createWorld(11, []);
  const spot = world.spawn();
  const hit = world.raycast(spot.x, spot.y + 1.62, spot.z, 0, -1, 0, 8);
  assert.equal(world.set(hit.x, hit.y + 2, hit.z, GRASS), true);
  const restored = createWorld(11, world.exportEdits());
  assert.equal(restored.get(hit.x, hit.y + 2, hit.z), GRASS);
  assert.equal(restored.get(hit.x, hit.y, hit.z), world.get(hit.x, hit.y, hit.z));
});
