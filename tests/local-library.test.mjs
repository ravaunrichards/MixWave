import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import { addTrackToPlaylist, createPlaylist, deletePlaylist, getTrackFile, importAudioFile, listPlaylists, listTracks, removeTrack } from "../src/library/LocalLibrary.ts";

class FakeAudio {
  duration = 42.5;
  onloadedmetadata = null;
  onerror = null;
  preload = "none";
  _src = "";
  set src(value) {
    this._src = value;
    queueMicrotask(() => this.onloadedmetadata?.());
  }
  get src() { return this._src; }
  removeAttribute(name) { if (name === "src") this._src = ""; }
  load() {}
}
globalThis.Audio = FakeAudio;
globalThis.window = globalThis;

test("persists imported audio, creates playlists, loads tracks and removes references", async () => {
  const file = new File([new Uint8Array([1, 2, 3, 4])], "Demo Track.wav", { type: "audio/wav" });
  const imported = await importAudioFile(file);
  assert.equal(imported.name, "Demo Track");
  assert.equal(imported.originalName, "Demo Track.wav");
  assert.equal(imported.duration, 42.5);
  assert.equal(imported.size, 4);

  const listed = await listTracks();
  assert.ok(listed.some(track => track.id === imported.id));

  const restored = await getTrackFile(imported.id);
  assert.equal(restored.name, "Demo Track.wav");
  assert.equal(restored.type, "audio/wav");
  assert.equal(restored.size, 4);

  const playlist = await createPlaylist("  Practice   Set  ");
  assert.equal(playlist.name, "Practice Set");
  await addTrackToPlaylist(playlist.id, imported.id);
  assert.deepEqual((await listPlaylists()).find(item => item.id === playlist.id)?.trackIds, [imported.id]);

  await removeTrack(imported.id);
  assert.equal((await listTracks()).some(track => track.id === imported.id), false);
  assert.deepEqual((await listPlaylists()).find(item => item.id === playlist.id)?.trackIds, []);

  await deletePlaylist(playlist.id);
  assert.equal((await listPlaylists()).some(item => item.id === playlist.id), false);
});
