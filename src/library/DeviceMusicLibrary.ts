export type DeviceMusicTrack = {
  id: string;
  folderId: string;
  folderName: string;
  relativePath: string;
  name: string;
  type: string;
  size: number;
  lastModified: number;
  duration: number;
  artist?: string;
  album?: string;
  contentUri?: string;
};

export type DeviceMusicFolder = {
  id: string;
  name: string;
  addedAt: number;
  permission: "granted" | "prompt" | "denied" | "unsupported";
};

type PermissionedDirectoryHandle = FileSystemDirectoryHandle & {
  queryPermission: (descriptor: { mode: "read" }) => Promise<PermissionState>;
  requestPermission: (descriptor: { mode: "read" }) => Promise<PermissionState>;
};

type StoredFolder = {
  id: string;
  name: string;
  addedAt: number;
  handle: PermissionedDirectoryHandle;
};

type DirectoryPickerWindow = Window & {
  showDirectoryPicker?: (options?: { mode?: "read" | "readwrite" }) => Promise<FileSystemDirectoryHandle>;
};

type NativeMusicLibraryPlugin = {
  pickMusicFolder: () => Promise<DeviceMusicFolder>;
  listMusicFiles: () => Promise<{ folders: DeviceMusicFolder[]; tracks: DeviceMusicTrack[]; issues: Array<string | { message?: string; path?: string }> }>;
  removeMusicFolder: (options: { folderId: string }) => Promise<{ removed: boolean }>;
  convertFileSrc?: (uri: string) => string;
};

type NativeMusicWindow = Window & { TikoraMusicLibrary?: NativeMusicLibraryPlugin };
function nativeMusicPlugin(): NativeMusicLibraryPlugin | undefined {
  return typeof window === "undefined" ? undefined : (window as NativeMusicWindow).TikoraMusicLibrary;
}

const DB_NAME = "mixwave-device-music";
const DB_VERSION = 1;
const AUDIO_EXTENSIONS = /\.(mp3|wav|flac|aac|m4a|ogg|oga|opus|aiff|aif|wma)$/i;
const MAX_SCAN_DEPTH = 12;
const MAX_TRACKS_PER_SCAN = 10000;
let databasePromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("folders")) db.createObjectStore("folders", { keyPath: "id" });
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); databasePromise = null; };
      resolve(db);
    };
    request.onerror = () => { databasePromise = null; reject(request.error ?? new Error("Could not open the device music library.")); };
    request.onblocked = () => { databasePromise = null; reject(new Error("The device music library is busy in another tab.")); };
  });
  return databasePromise;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Device music library request failed."));
  });
}

async function readFolders(): Promise<StoredFolder[]> {
  const db = await openDatabase();
  const tx = db.transaction("folders", "readonly");
  return requestResult(tx.objectStore("folders").getAll() as IDBRequest<StoredFolder[]>);
}

async function writeFolder(folder: StoredFolder): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction("folders", "readwrite");
  tx.objectStore("folders").put(folder);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not save the selected music folder."));
    tx.onabort = () => reject(tx.error ?? new Error("Saving the selected music folder was cancelled."));
  });
}

async function deleteFolderRecord(id: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction("folders", "readwrite");
  tx.objectStore("folders").delete(id);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not remove the selected music folder."));
    tx.onabort = () => reject(tx.error ?? new Error("Removing the selected music folder was cancelled."));
  });
}

function picker(): DirectoryPickerWindow["showDirectoryPicker"] {
  return (window as DirectoryPickerWindow).showDirectoryPicker;
}

async function permissionFor(handle: FileSystemDirectoryHandle, request: boolean): Promise<"granted" | "prompt" | "denied"> {
  const permissionHandle = handle as PermissionedDirectoryHandle;
  const descriptor = { mode: "read" as const };
  let state = await permissionHandle.queryPermission(descriptor);
  if (state !== "granted" && request) state = await permissionHandle.requestPermission(descriptor);
  return state;
}

export function supportsDeviceFolderAccess(): boolean {
  return typeof window !== "undefined" && (Boolean(nativeMusicPlugin()) || (typeof picker() === "function" && typeof indexedDB !== "undefined"));
}

export async function addMusicFolder(): Promise<DeviceMusicFolder> {
  const native = nativeMusicPlugin();
  if (native) return native.pickMusicFolder();
  const showPicker = picker();
  if (!showPicker) {
    throw new Error("Folder access is not supported in this browser. Use the device's file picker to select individual audio files, or open MixWave in a supported Chromium browser.");
  }
  const handle = await showPicker.call(window, { mode: "read" });
  const permission = await permissionFor(handle, true);
  if (permission !== "granted") {
    throw new Error("Read access was not granted. The folder was not added.");
  }
  const folder: StoredFolder = {
    id: crypto.randomUUID(),
    name: handle.name,
    addedAt: Date.now(),
    handle: handle as PermissionedDirectoryHandle
  };
  await writeFolder(folder);
  return { id: folder.id, name: folder.name, addedAt: folder.addedAt, permission };
}

export async function listMusicFolders(): Promise<DeviceMusicFolder[]> {
  const native = nativeMusicPlugin();
  if (native) return (await native.listMusicFiles()).folders;
  if (!supportsDeviceFolderAccess()) return [];
  const folders = await readFolders();
  return Promise.all(folders.map(async folder => ({
    id: folder.id,
    name: folder.name,
    addedAt: folder.addedAt,
    permission: await permissionFor(folder.handle, false)
  })));
}

function isAudioFile(name: string, file: File): boolean {
  return file.type.startsWith("audio/") || AUDIO_EXTENSIONS.test(name);
}

function readDuration(file: File): Promise<number> {
  return new Promise(resolve => {
    const audio = new Audio();
    const url = URL.createObjectURL(file);
    let finished = false;
    const finish = (duration: number) => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timeout);
      audio.onloadedmetadata = null;
      audio.onerror = null;
      audio.removeAttribute("src");
      audio.load();
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(duration) ? duration : 0);
    };
    const timeout = window.setTimeout(() => finish(0), 5000);
    audio.preload = "metadata";
    audio.onloadedmetadata = () => finish(audio.duration);
    audio.onerror = () => finish(0);
    audio.src = url;
  });
}

async function scanDirectory(
  folder: StoredFolder,
  directory: FileSystemDirectoryHandle,
  parentPath: string,
  depth: number,
  tracks: DeviceMusicTrack[],
  issues: string[]
): Promise<void> {
  if (depth > MAX_SCAN_DEPTH || tracks.length >= MAX_TRACKS_PER_SCAN) return;
  try {
    for await (const [entryName, entry] of directory.entries()) {
      if (tracks.length >= MAX_TRACKS_PER_SCAN) break;
      const relativePath = parentPath ? `${parentPath}/${entryName}` : entryName;
      if (entry.kind === "directory") {
        await scanDirectory(folder, entry as FileSystemDirectoryHandle, relativePath, depth + 1, tracks, issues);
      } else if (entry.kind === "file" && AUDIO_EXTENSIONS.test(entryName)) {
        try {
          const file = await (entry as FileSystemFileHandle).getFile();
          if (!isAudioFile(entryName, file)) continue;
          tracks.push({
            id: `${folder.id}::${relativePath}`,
            folderId: folder.id,
            folderName: folder.name,
            relativePath,
            name: entryName.replace(/\.[^.]+$/, ""),
            type: file.type || "audio file",
            size: file.size,
            lastModified: file.lastModified,
            duration: await readDuration(file)
          });
        } catch (error) {
          issues.push(`${relativePath}: ${error instanceof Error ? error.message : "could not read file"}`);
        }
      }
    }
  } catch (error) {
    issues.push(`${folder.name}/${parentPath}: ${error instanceof Error ? error.message : "could not scan folder"}`);
  }
}

export async function scanMusicFolders(requestPermissions = false): Promise<{
  folders: DeviceMusicFolder[];
  tracks: DeviceMusicTrack[];
  issues: string[];
}> {
  const native = nativeMusicPlugin();
  if (native) {
    const result = await native.listMusicFiles();
    return {
      folders: result.folders,
      tracks: result.tracks,
      issues: result.issues.map(issue => typeof issue === "string" ? issue : [issue.path, issue.message].filter(Boolean).join(": "))
    };
  }
  if (!supportsDeviceFolderAccess()) {
    return { folders: [], tracks: [], issues: ["This browser does not support persistent folder access."] };
  }
  const savedFolders = await readFolders();
  const folders: DeviceMusicFolder[] = [];
  const tracks: DeviceMusicTrack[] = [];
  const issues: string[] = [];
  for (const folder of savedFolders) {
    const permission = await permissionFor(folder.handle, requestPermissions);
    folders.push({ id: folder.id, name: folder.name, addedAt: folder.addedAt, permission });
    if (permission !== "granted") {
      issues.push(`${folder.name}: permission is ${permission}. Select Scan & Reconnect to grant read access again.`);
      continue;
    }
    await scanDirectory(folder, folder.handle, "", 0, tracks, issues);
  }
  return { folders, tracks, issues };
}

export async function getDeviceMusicFile(track: DeviceMusicTrack): Promise<File> {
  if (track.contentUri) {
    const native = nativeMusicPlugin();
    if (!native?.convertFileSrc) throw new Error("Native device-file playback is unavailable in this TIKORA build.");
    const response = await fetch(native.convertFileSrc(track.contentUri));
    if (!response.ok) throw new Error("Android could not read this music file. Reconnect the drive and scan again.");
    const blob = await response.blob();
    return new File([blob], track.relativePath.split("/").pop() || track.name, { type: track.type || blob.type || "audio/mpeg", lastModified: track.lastModified || Date.now() });
  }
  const folder = (await readFolders()).find(item => item.id === track.folderId);
  if (!folder) throw new Error("This music folder is no longer registered. Add it again to browse its tracks.");
  const permission = await permissionFor(folder.handle, false);
  if (permission !== "granted") throw new Error("Access to this music folder has expired. Select Scan & Reconnect and grant read access again.");
  const segments = track.relativePath.split("/").filter(Boolean);
  const fileName = segments.pop();
  if (!fileName) throw new Error("The selected music file path is invalid.");
  let directory: FileSystemDirectoryHandle = folder.handle;
  for (const segment of segments) directory = await directory.getDirectoryHandle(segment);
  const handle = await directory.getFileHandle(fileName);
  return handle.getFile();
}

export async function removeMusicFolder(id: string): Promise<void> {
  const native = nativeMusicPlugin();
  if (native) {
    await native.removeMusicFolder({ folderId: id });
    return;
  }
  await deleteFolderRecord(id);
}
