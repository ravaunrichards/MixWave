import test from "node:test";
import assert from "node:assert/strict";
import { addMusicFolder, getDeviceMusicFile, removeMusicFolder, scanMusicFolders, supportsDeviceFolderAccess } from "../src/library/DeviceMusicLibrary.ts";

class MemoryRequest {
  result = undefined;
  onsuccess = null;
  onerror = null;
}

class MemoryTransaction {
  oncomplete = null;
  onerror = null;
  onabort = null;
  constructor(stores) { this.stores = stores; }
  objectStore(name) {
    const store = this.stores.get(name);
    return {
      put: value => this.run(() => { store.set(value.id, value); return value.id; }),
      getAll: () => this.run(() => Array.from(store.values())),
      delete: id => this.run(() => { store.delete(id); return undefined; })
    };
  }
  run(operation) {
    const request = new MemoryRequest();
    queueMicrotask(() => {
      try {
        request.result = operation();
        request.onsuccess?.();
        queueMicrotask(() => this.oncomplete?.());
      } catch (error) {
        request.error = error;
        request.onerror?.();
        this.onerror?.();
      }
    });
    return request;
  }
}

class MemoryIndexedDB {
  databases = new Map();
  open(name) {
    const request = new MemoryRequest();
    queueMicrotask(() => {
      let db = this.databases.get(name);
      if (!db) {
        const stores = new Map();
        const names = new Set();
        db = {
          objectStoreNames: { contains: storeName => names.has(storeName) },
          createObjectStore: storeName => { names.add(storeName); stores.set(storeName, new Map()); },
          transaction: storeName => new MemoryTransaction(stores)
        };
        this.databases.set(name, db);
      }
      request.result = db;
      if (!this.databases.has(name + ":upgraded")) {
        this.databases.set(name + ":upgraded", true);
        request.onupgradeneeded?.();
      }
      request.onsuccess?.();
    });
    return request;
  }
}

class FakeAudio {
  duration = 91.25;
  onloadedmetadata = null;
  onerror = null;
  preload = "none";
  _src = "";
  set src(value) { this._src = value; queueMicrotask(() => this.onloadedmetadata?.()); }
  get src() { return this._src; }
  removeAttribute(name) { if (name === "src") this._src = ""; }
  load() {}
}

class FakeFileHandle {
  kind = "file";
  constructor(name, file) { this.name = name; this.file = file; }
  async getFile() { return this.file; }
}

class FakeDirectoryHandle {
  kind = "directory";
  permission = "granted";
  constructor(name, entries = []) { this.name = name; this.children = new Map(entries); }
  async queryPermission() { return this.permission; }
  async requestPermission() { this.permission = "granted"; return this.permission; }
  async *entries() { for (const entry of this.children.entries()) yield entry; }
  async getDirectoryHandle(name) {
    const entry = this.children.get(name);
    if (!entry || entry.kind !== "directory") throw new Error("Directory not found");
    return entry;
  }
  async getFileHandle(name) {
    const entry = this.children.get(name);
    if (!entry || entry.kind !== "file") throw new Error("File not found");
    return entry;
  }
}

globalThis.window = globalThis;
globalThis.indexedDB = new MemoryIndexedDB();
globalThis.Audio = FakeAudio;

test("discovers music in an authorized folder without copying file bytes into the library", async () => {
  const original = new File([new Uint8Array([7, 8, 9, 10])], "Original Mix.wav", { type: "audio/wav", lastModified: 1234 });
  const nestedFile = new File(["audio"], "Night Set.mp3", { type: "audio/mpeg" });
  const nested = new FakeDirectoryHandle("Sets", [["Night Set.mp3", new FakeFileHandle("Night Set.mp3", nestedFile)]]);
  const root = new FakeDirectoryHandle("DJ Music", [
    ["Original Mix.wav", new FakeFileHandle("Original Mix.wav", original)],
    ["Sets", nested],
    ["notes.txt", new FakeFileHandle("notes.txt", new File(["not audio"], "notes.txt", { type: "text/plain" }))]
  ]);
  globalThis.showDirectoryPicker = async () => root;

  assert.equal(supportsDeviceFolderAccess(), true);
  const folder = await addMusicFolder();
  assert.equal(folder.name, "DJ Music");

  const firstScan = await scanMusicFolders(false);
  assert.equal(firstScan.folders.length, 1);
  assert.equal(firstScan.tracks.length, 2);
  assert.ok(firstScan.tracks.some(track => track.relativePath === "Sets/Night Set.mp3"));
  const track = firstScan.tracks.find(item => item.name === "Original Mix");
  assert.ok(track);
  assert.equal(track.duration, 91.25);
  assert.equal(track.size, 4);

  const resolved = await getDeviceMusicFile(track);
  assert.equal(resolved.name, "Original Mix.wav");
  assert.equal(resolved.size, 4);

  root.permission = "prompt";
  const lockedScan = await scanMusicFolders(false);
  assert.equal(lockedScan.tracks.length, 0);
  assert.ok(lockedScan.issues.some(issue => issue.includes("permission is prompt")));

  const reconnectedScan = await scanMusicFolders(true);
  assert.equal(reconnectedScan.tracks.length, 2);

  await removeMusicFolder(folder.id);
  const emptyScan = await scanMusicFolders(false);
  assert.equal(emptyScan.folders.length, 0);
  assert.equal(emptyScan.tracks.length, 0);
});
