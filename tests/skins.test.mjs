import test from "node:test";
import assert from "node:assert/strict";
import { isMixWaveSkin, MIXWAVE_SKINS } from "../src/settings/skins.ts";

test("skin library exposes unique built-in presets", () => {
  const ids = MIXWAVE_SKINS.map(skin => skin.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes("obsidian"));
  assert.ok(ids.includes("cobalt"));
  assert.ok(ids.includes("violet"));
  assert.ok(ids.includes("amber"));
  assert.ok(ids.includes("rose"));
});

test("skin validation rejects unknown account metadata values", () => {
  assert.equal(isMixWaveSkin("cobalt"), true);
  assert.equal(isMixWaveSkin("obsidian"), true);
  assert.equal(isMixWaveSkin("remote-css-url"), false);
  assert.equal(isMixWaveSkin(null), false);
  assert.equal(isMixWaveSkin({}), false);
});
