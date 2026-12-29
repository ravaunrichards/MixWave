import test from "node:test";
import assert from "node:assert/strict";
import { clamp, equalPowerCrossfade, loopedPosition } from "../src/audio/dsp.ts";

test("clamps values to the requested range", () => {
  assert.equal(clamp(-2, -1, 1), -1);
  assert.equal(clamp(0.25, -1, 1), 0.25);
  assert.equal(clamp(2, -1, 1), 1);
});

test("uses equal-power crossfade endpoints and center", () => {
  const left = equalPowerCrossfade(-1);
  const center = equalPowerCrossfade(0);
  const right = equalPowerCrossfade(1);
  assert.ok(Math.abs(left.a - 1) < 1e-9);
  assert.ok(Math.abs(left.b) < 1e-9);
  assert.ok(Math.abs(center.a - Math.SQRT1_2) < 1e-9);
  assert.ok(Math.abs(center.b - Math.SQRT1_2) < 1e-9);
  assert.ok(Math.abs(right.a) < 1e-9);
  assert.ok(Math.abs(right.b - 1) < 1e-9);
});

test("wraps elapsed playback into an active loop", () => {
  assert.equal(loopedPosition(8, 5, 1, 10, 12), 11);
  assert.equal(loopedPosition(8, 1, 1, 10, 12), 9);
});

test("accounts for playback rate while looping", () => {
  assert.equal(loopedPosition(10, 3, 1.5, 10, 12), 10.5);
});
