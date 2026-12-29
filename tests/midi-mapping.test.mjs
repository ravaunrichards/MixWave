import test from "node:test";
import assert from "node:assert/strict";
import { decodeMidiMessage, findMidiBinding } from "../src/audio/midi.ts";

test("decodes control-change messages into normalized values", () => {
  const message = decodeMidiMessage([0xb2, 7, 64]);
  assert.deepEqual(message, {
    command: 0xb0, channel: 2, data1: 7, data2: 64,
    value: 64 / 127, pressed: false, released: false,
  });
});

test("decodes note-on and note-off button states", () => {
  assert.equal(decodeMidiMessage([0x91, 60, 100])?.pressed, true);
  assert.equal(decodeMidiMessage([0x81, 60, 0])?.released, true);
  assert.equal(decodeMidiMessage([0x91, 60, 0])?.released, true);
});

test("ignores unsupported MIDI messages and incomplete packets", () => {
  assert.equal(decodeMidiMessage([0xe0, 1, 2]), null);
  assert.equal(decodeMidiMessage([0xb0, 1]), null);
});

test("matches mappings by message type, channel and controller number", () => {
  const bindings = [
    { action: "play-a", command: 0x90, channel: 0, data1: 36 },
    { action: "crossfader", command: 0xb0, channel: 0, data1: 7 },
  ];
  assert.equal(findMidiBinding(bindings, decodeMidiMessage([0x90, 36, 127])), bindings[0]);
  assert.equal(findMidiBinding(bindings, decodeMidiMessage([0xb0, 7, 63])), bindings[1]);
  assert.equal(findMidiBinding(bindings, decodeMidiMessage([0x91, 36, 127])), undefined);
});
