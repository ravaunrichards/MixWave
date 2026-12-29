import test from "node:test";
import assert from "node:assert/strict";
import { DjEngine } from "../src/audio/DjEngine.ts";
import { estimateBpm } from "../src/audio/analyze.ts";

class FakeParam {
  value = 0;
  setTargetAtTime(value) { this.value = value; }
}
class FakeNode {
  gain = new FakeParam();
  frequency = new FakeParam();
  Q = new FakeParam();
  delayTime = new FakeParam();
  type = "peaking";
  connect(next) { return next; }
}
class FakeSource extends FakeNode {
  playbackRate = new FakeParam();
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  onended = null;
  start(_when, offset = 0) { this.started = true; this.offset = offset; }
  stop() { this.stopped = true; this.onended?.(); }
}
class FakeAudioContext {
  state = "suspended";
  currentTime = 0;
  destination = {};
  async resume() { this.state = "running"; }
  async setSinkId(id) { this.sinkId = id; }
  createGain() { return new FakeNode(); }
  createBiquadFilter() { return new FakeNode(); }
  createDelay() { return new FakeNode(); }
  createBufferSource() { return new FakeSource(); }
  async decodeAudioData() { return { duration: 120, getChannelData: () => new Float32Array([0, 0.25, -0.5, 1, 0.1, 0, -0.8, 0.2]) }; }
}
globalThis.AudioContext = FakeAudioContext;

const audioFile = () => {
  const file = new Blob([new Uint8Array([0, 1, 2, 3])], { type: "audio/wav" });
  Object.defineProperty(file, "name", { value: "test-track.wav" });
  return file;
};

test("loads, starts, pauses and resumes a deck at its saved position", async () => {
  const engine = new DjEngine();
  await engine.load("A", audioFile());
  engine.play("A");
  assert.equal(engine.isPlaying("A"), true);
  engine.context.currentTime = 5;
  assert.equal(engine.position("A"), 5);
  engine.pause("A");
  assert.equal(engine.isPlaying("A"), false);
  assert.equal(engine.position("A"), 5);
  engine.play("A");
  engine.context.currentTime = 7;
  assert.equal(engine.position("A"), 7);
});

test("builds normalized waveform peaks from decoded audio samples", async () => {
  const engine = new DjEngine();
  await engine.load("A", audioFile());
  assert.deepEqual(engine.waveform("A", 4), [0.25, 1, 0.1, 0.8]);
  assert.deepEqual(engine.waveform("B", 4), [0, 0, 0, 0]);
  assert.throws(() => engine.waveform("A", 0), /between 1 and 4096/);
});

test("changes playback rate without jumping the playhead", async () => {
  const engine = new DjEngine();
  await engine.load("A", audioFile());
  engine.play("A");
  engine.context.currentTime = 2;
  engine.setRate("A", 1.5);
  engine.context.currentTime = 4;
  assert.equal(engine.position("A"), 5);
});

test("stores cue points and wraps playback in a timed loop", async () => {
  const engine = new DjEngine();
  await engine.load("A", audioFile());
  engine.seek("A", 12);
  assert.equal(engine.setCue("A"), 12);
  engine.seek("A", 30);
  assert.equal(engine.returnToCue("A"), 12);
  engine.seek("A", 0);
  engine.setLoop("A", true, 4);
  engine.play("A");
  assert.equal(engine.decks.A.source.loop, true);
  assert.equal(engine.decks.A.source.loopStart, 0);
  assert.equal(engine.decks.A.source.loopEnd, 4);
  engine.context.currentTime = 5;
  assert.equal(engine.position("A"), 1);
  assert.equal(engine.isLooping("A"), true);
  engine.setLoop("A", false);
  assert.equal(engine.isLooping("A"), false);
  assert.equal(engine.decks.A.source.loop, false);
  assert.equal(engine.decks.A.source.offset, 1);
});

test("stores and triggers four independent hot cue slots", async () => {
  const engine = new DjEngine();
  await engine.load("A", audioFile());
  engine.seek("A", 4);
  assert.equal(engine.setHotCue("A", 0), 4);
  engine.seek("A", 9);
  assert.equal(engine.setHotCue("A", 1), 9);
  assert.deepEqual(engine.getHotCues("A"), [4, 9, null, null]);
  engine.seek("A", 30);
  assert.equal(engine.triggerHotCue("A", 0), 4);
  assert.equal(engine.position("A"), 4);
  assert.equal(engine.triggerHotCue("A", 2), null);
  assert.throws(() => engine.setHotCue("A", 4), /between 0 and 3/);
  assert.throws(() => engine.triggerHotCue("A", -1), /between 0 and 3/);
  await engine.load("A", audioFile());
  assert.deepEqual(engine.getHotCues("A"), [null, null, null, null]);
});

test("applies gain, EQ, crossfader and master output controls", async () => {
  const engine = new DjEngine();
  await engine.ensureReady();
  engine.setGain("A", 0.5);
  engine.setEq("A", "low", -6);
  engine.setEq("A", "mid", 2);
  engine.setEq("A", "high", 4);
  engine.setCrossfader(-1);
  engine.setMaster(0.6);
  assert.equal(engine.decks.A.gain.gain.value, 0.5);
  assert.equal(engine.decks.A.low.gain.value, -6);
  assert.equal(engine.decks.A.mid.gain.value, 2);
  assert.equal(engine.decks.A.high.gain.value, 4);
  assert.equal(engine.crossA.gain.value, 1);
  assert.ok(Math.abs(engine.crossB.gain.value) < 1e-9);
  assert.equal(engine.master.gain.value, 0.6);
});

test("loads, triggers, stops and controls sampler pads", async () => {
  const engine = new DjEngine();
  await engine.loadSamplerPad(0, audioFile());
  assert.equal(engine.isSamplerLoaded(0), true);
  assert.equal(engine.isSamplerPlaying(0), false);
  engine.setSamplerVolume(0, 0.4);
  assert.equal(engine.samplerPads[0].gain.gain.value, 0.4);
  engine.playSamplerPad(0);
  assert.equal(engine.isSamplerPlaying(0), true);
  engine.stopSamplerPad(0);
  assert.equal(engine.isSamplerPlaying(0), false);
});

test("rejects sampler pad indexes outside the four-pad bank", async () => {
  const engine = new DjEngine();
  await engine.ensureReady();
  assert.throws(() => engine.playSamplerPad(4), /between 0 and 3/);
});

test("applies filter and echo effects independently to each deck", async () => {
  const engine = new DjEngine();
  await engine.ensureReady();
  engine.setFilter("A", 0.5);
  engine.setEcho("A", 0.8);
  assert.equal(engine.decks.A.filter.frequency.value, 2000);
  assert.equal(engine.decks.A.delay.delayTime.value, 0.35);
  assert.ok(Math.abs(engine.decks.A.delayFeedback.gain.value - 0.44) < 1e-9);
  assert.ok(Math.abs(engine.decks.A.delayWet.gain.value - 0.36) < 1e-9);
  assert.equal(engine.decks.B.delayWet.gain.value, 0);
});

test("supports independent third and fourth deck playback", async () => {
  const engine = new DjEngine();
  await engine.load("C", audioFile());
  await engine.load("D", audioFile());
  engine.play("C");
  engine.play("D");
  assert.equal(engine.isPlaying("C"), true);
  assert.equal(engine.isPlaying("D"), true);
  engine.setGain("C", 0.3);
  engine.setGain("D", 0.6);
  assert.equal(engine.decks.C.gain.gain.value, 0.3);
  assert.equal(engine.decks.D.gain.gain.value, 0.6);
  engine.stop("C");
  engine.stop("D");
  assert.equal(engine.isPlaying("C"), false);
  assert.equal(engine.isPlaying("D"), false);
});

test("deck meters and controls are safe before the first track is loaded", async () => {
  const engine = new DjEngine();
  assert.equal(engine.position("A"), 0);
  assert.equal(engine.duration("D"), 0);
  assert.equal(engine.isPlaying("C"), false);
  engine.setGain("A", 0.45);
  engine.setEq("A", "mid", -3);
  engine.setFilter("A", 0.7);
  engine.setEcho("A", 0.2);
  engine.setCrossfader(-0.5);
  engine.setMaster(0.7);
  await engine.ensureReady();
  await Promise.resolve();
  assert.equal(engine.decks.A.gain.gain.value, 0.45);
  assert.equal(engine.decks.A.mid.gain.value, -3);
  assert.ok(Math.abs(engine.master.gain.value - 0.7) < 1e-9);
});

test("routes master audio to a selected output device when supported", async () => {
  const engine = new DjEngine();
  assert.equal(engine.supportsOutputSelection(), false);
  await engine.setOutputDevice("headphones-1");
  assert.equal(engine.supportsOutputSelection(), true);
  assert.equal(engine.context.sinkId, "headphones-1");
});

test("estimates the tempo of a synthetic 120 BPM click track", () => {
  const sampleRate = 44100;
  const duration = 12;
  const samples = new Float32Array(sampleRate * duration);
  for (let time = 0; time < duration; time += 0.5) {
    const start = Math.floor(time * sampleRate);
    for (let i = 0; i < 256; i += 1) samples[start + i] = Math.sin(i * 0.11) * 0.9;
  }
  const buffer = { length: samples.length, sampleRate, numberOfChannels: 1, getChannelData: () => samples };
  const bpm = estimateBpm(buffer);
  assert.ok(bpm !== null && Math.abs(bpm - 120) <= 4, `expected approximately 120 BPM, received ${bpm}`);
});

test("syncs a loaded deck to a reference BPM within safe playback-rate limits", async () => {
  const engine = new DjEngine();
  await engine.load("A", audioFile());
  engine.decks.A.bpm = 100;
  assert.equal(engine.getBpm("A"), 100);
  assert.equal(engine.syncBpm("A", 120), 1.2);
  assert.equal(engine.decks.A.rate, 1.2);
  assert.equal(engine.syncBpm("A", 500), 1.5);
  assert.equal(engine.syncBpm("A", 0), null);
});
