export type LibraryTrack = {
  id: string;
  name: string;
  originalName: string;
  type: string;
  size: number;
  duration: number;
  addedAt: number;
};

export type Playlist = {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
};

type StoredTrack = LibraryTrack & { blob: Blob };

const DB_NAME = "mixwave-local-library";
const DB_VERSION = 1;
let databasePromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("tracks")) db.createObjectStore("tracks", { keyPath: "id" });
      if (!db.objectStoreNames.contains("playlists")) db.createObjectStore("playlists", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { databasePromise = null; reject(request.error ?? new Error("Could not open local music library.")); };
    request.onblocked = () => reject(new Error("The local music library is busy in another tab. Close the other MixWave tab and retry."));
  });
  return databasePromise;
}

function transactionResult<T>(
  stores: string[],
  mode: IDBTransactionMode,
  operation: (tx: IDBTransaction) => IDBRequest<T>
): Promise<T> {
  return openDatabase().then(db => new Promise<T>((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const request = operation(tx);
    let result: T | undefined;
    request.onsuccess = () => { result = request.result; };
    request.onerror = () => reject(request.error ?? new Error("Local library request failed."));
    tx.oncomplete = () => resolve(result as T);
    tx.onerror = () => reject(tx.error ?? new Error("Local library transaction failed."));
    tx.onabort = () => reject(tx.error ?? new Error("Local library transaction was aborted."));
  }));
}

function readDuration(file: File): Promise<number> {
  return new Promise(resolve => {
    const audio = new Audio();
    const objectUrl = URL.createObjectURL(file);
    const finish = (duration: number) => {
      URL.revokeObjectURL(objectUrl);
      audio.removeAttribute("src");
      audio.load();
      resolve(Number.isFinite(duration) ? duration : 0);
    };
    audio.preload = "metadata";
    audio.onloadedmetadata = () => finish(audio.duration);
    audio.onerror = () => finish(0);
    audio.src = objectUrl;
  });
}

export async function listTracks(): Promise<LibraryTrack[]> {
  const records = await transactionResult<StoredTrack[]>(["tracks"], "readonly", tx => tx.objectStore("tracks").getAll());
  return records.map(record => ({ id: record.id, name: record.name, originalName: record.originalName, type: record.type, size: record.size, duration: record.duration, addedAt: record.addedAt })).sort((a, b) => a.name.localeCompare(b.name));
}

export async function importAudioFile(file: File): Promise<LibraryTrack> {
  if (!file.type.startsWith("audio/") && !/\.(mp3|wav|flac|aac|m4a|ogg|opus|aiff|aif)$/i.test(file.name)) {
    throw new Error(`"${file.name}" is not a supported audio file.`);
  }
  const track: StoredTrack = {
    id: crypto.randomUUID(),
    name: file.name.replace(/\.[^.]+$/, ""),
    originalName: file.name,
    type: file.type || "application/octet-stream",
    size: file.size,
    duration: await readDuration(file),
    addedAt: Date.now(),
    blob: file.slice(0, file.size, file.type)
  };
  await transactionResult<IDBValidKey>(["tracks"], "readwrite", tx => tx.objectStore("tracks").add(track));
  return { id: track.id, name: track.name, originalName: track.originalName, type: track.type, size: track.size, duration: track.duration, addedAt: track.addedAt };
}

export async function getTrackFile(id: string): Promise<File> {
  const record = await transactionResult<StoredTrack | undefined>(["tracks"], "readonly", tx => tx.objectStore("tracks").get(id));
  if (!record) throw new Error("This track is no longer in your local library.");
  return new File([record.blob], record.originalName, { type: record.type });
}

function extensionFor(type: string): string {
  const extensions: Record<string, string> = {
    "audio/mpeg": ".mp3", "audio/wav": ".wav", "audio/flac": ".flac",
    "audio/aac": ".aac", "audio/mp4": ".m4a", "audio/ogg": ".ogg",
    "audio/opus": ".opus", "audio/aiff": ".aiff"
  };
  return extensions[type] ?? "";
}

export async function removeTrack(id: string): Promise<void> {
  await openDatabase().then(db => new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["tracks", "playlists"], "readwrite");
    tx.objectStore("tracks").delete(id);
    const playlists = tx.objectStore("playlists");
    const request = playlists.getAll();
    request.onsuccess = () => {
      for (const playlist of request.result as Playlist[]) {
        if (playlist.trackIds.includes(id)) {
          playlists.put({ ...playlist, trackIds: playlist.trackIds.filter(trackId => trackId !== id) });
        }
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not remove track."));
    tx.onabort = () => reject(tx.error ?? new Error("Track removal was aborted."));
  }));
}

export async function listPlaylists(): Promise<Playlist[]> {
  const playlists = await transactionResult<Playlist[]>(["playlists"], "readonly", tx => tx.objectStore("playlists").getAll());
  return playlists.sort((a, b) => a.name.localeCompare(b.name));
}

export async function createPlaylist(name: string): Promise<Playlist> {
  const cleanName = name.trim().replace(/\s+/g, " ");
  if (!cleanName) throw new Error("Enter a name for the playlist.");
  const playlist: Playlist = { id: crypto.randomUUID(), name: cleanName, trackIds: [], createdAt: Date.now() };
  await transactionResult<IDBValidKey>(["playlists"], "readwrite", tx => tx.objectStore("playlists").add(playlist));
  return playlist;
}

export async function addTrackToPlaylist(playlistId: string, trackId: string): Promise<void> {
  await openDatabase().then(db => new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["playlists", "tracks"], "readwrite");
    const tracks = tx.objectStore("tracks");
    const playlists = tx.objectStore("playlists");
    const trackRequest = tracks.get(trackId);
    const playlistRequest = playlists.get(playlistId);
    let trackExists = false;
    let playlist: Playlist | undefined;
    trackRequest.onsuccess = () => { trackExists = Boolean(trackRequest.result); };
    playlistRequest.onsuccess = () => { playlist = playlistRequest.result as Playlist | undefined; };
    tx.oncomplete = () => {
      if (!trackExists || !playlist) { reject(new Error("The track or playlist no longer exists.")); return; }
      if (!playlist.trackIds.includes(trackId)) {
        void transactionResult<IDBValidKey>(["playlists"], "readwrite", inner => inner.objectStore("playlists").put({ ...playlist!, trackIds: [...playlist!.trackIds, trackId] })).then(() => resolve(), reject);
      } else resolve();
    };
    tx.onerror = () => reject(tx.error ?? new Error("Could not add track to playlist."));
    tx.onabort = () => reject(tx.error ?? new Error("Playlist update was aborted."));
  }));
}

export async function deletePlaylist(id: string): Promise<void> {
  await transactionResult<undefined>(["playlists"], "readwrite", tx => tx.objectStore("playlists").delete(id));
}
