import test from "node:test";
import assert from "node:assert/strict";
import { DjEngine } from "../src/audio/DjEngine.ts";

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
  connections = [];
  disconnected = [];
  connect(next) { this.connections.push(next); return next; }
  disconnect(next) { this.disconnected.push(next); }
}
class FakeAudioContext {
  state = "suspended";
  currentTime = 0;
  destination = {};
  nodes = [];
  track = { stopped: false, stop() { this.stopped = true; } };
  async resume() { this.state = "running"; }
  createGain() { const node = new FakeNode(); this.nodes.push(node); return node; }
  createBiquadFilter() { return new FakeNode(); }
  createDelay() { return new FakeNode(); }
  createMediaStreamDestination() {
    return { stream: { getAudioTracks: () => [this.track], getTracks: () => [this.track] } };
  }
}
globalThis.AudioContext = FakeAudioContext;

test("captures the post-mixer master output and releases its stream tracks", async () => {
  const engine = new DjEngine();
  await engine.ensureReady();
  const stream = engine.getMasterStream();
  assert.equal(stream.getAudioTracks().length, 1);
  assert.equal(engine.getMasterStream(), stream, "the master capture destination is reused");
  const context = engine.context;
  const master = context.nodes[0];
  const destination = master.connections.find(node => node?.stream === stream);
  assert.ok(destination, "the master output is connected to the capture destination");
  engine.releaseMasterStream();
  assert.equal(context.track.stopped, true);
  assert.ok(master.disconnected.includes(destination));
});
