import test from "node:test";
import assert from "node:assert/strict";
import { MixRecorder } from "../src/audio/MixRecorder.ts";

class FakeMediaRecorder {
  static isTypeSupported(type) { return type === "audio/webm;codecs=opus"; }
  state = "inactive";
  mimeType = "audio/webm;codecs=opus";
  ondataavailable = null;
  onstop = null;
  onerror = null;
  listeners = [];
  constructor(stream, options) { this.stream = stream; this.options = options; }
  start() { this.state = "recording"; }
  addEventListener(name, listener) { if (name === "stop") this.listeners.push(listener); }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["mix-audio"], { type: this.mimeType }) });
    this.onstop?.();
    for (const listener of this.listeners.splice(0)) listener();
  }
}

test("records the master stream and exports a local audio file on stop", async () => {
  const previous = {
    MediaRecorder: globalThis.MediaRecorder,
    document: globalThis.document,
    URL: globalThis.URL,
    window: globalThis.window,
  };
  const downloads = [];
  globalThis.MediaRecorder = FakeMediaRecorder;
  globalThis.document = {
    body: { appendChild() {} },
    createElement() {
      return { href: "", download: "", click() { downloads.push(this.download); }, remove() {} };
    },
  };
  globalThis.URL = { createObjectURL: () => "blob:mixwave-test", revokeObjectURL() {} };
  globalThis.window = { setTimeout(callback) { callback(); } };
  try {
    const states = [];
    const errors = [];
    const engine = {
      ensureReady: async () => {},
      getMasterStream: () => ({ id: "master-stream" }),
    };
    const recorder = new MixRecorder(engine, value => states.push(value), message => errors.push(message));
    await recorder.start();
    assert.equal(recorder.active, true);
    await recorder.stop();
    assert.equal(recorder.active, false);
    assert.deepEqual(states, [true, false]);
    assert.deepEqual(errors, []);
    assert.match(downloads[0], /^mixwave-mix-.*\.webm$/);
  } finally {
    globalThis.MediaRecorder = previous.MediaRecorder;
    globalThis.document = previous.document;
    globalThis.URL = previous.URL;
    globalThis.window = previous.window;
  }
});
