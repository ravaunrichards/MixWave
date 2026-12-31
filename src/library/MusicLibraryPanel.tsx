import { useEffect, useMemo, useRef, useState } from "react";
import type { LibraryTrack, Playlist } from "./LocalLibrary";
import type { DeckId } from "../audio/DjEngine";
import { addMusicFolder, removeMusicFolder, scanMusicFolders, supportsDeviceFolderAccess, type DeviceMusicFolder, type DeviceMusicTrack } from "./DeviceMusicLibrary";
import "./library.css";

type Props = {
  tracks: LibraryTrack[];
  playlists: Playlist[];
  query: string;
  onQueryChange: (value: string) => void;
  activePlaylistId: string;
  onActivePlaylistChange: (value: string) => void;
  targetPlaylistId: string;
  onTargetPlaylistChange: (value: string) => void;
  newPlaylistName: string;
  onNewPlaylistNameChange: (value: string) => void;
  importing: boolean;
  error: string;
  onImport: (files: File[]) => void;
  onLoadDeviceFile: (file: File, deck: DeckId) => void;
  deckMode: 2 | 4;
  onLoad: (track: LibraryTrack, deck: DeckId) => void;
  onDeleteTrack: (id: string) => void;
  onCreatePlaylist: () => void;
  onAddToPlaylist: (trackId: string) => void;
  onDeletePlaylist: (id: string) => void;
};

const formatTime = (seconds: number) => {
  const value = Math.max(0, Math.floor(seconds || 0));
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
};
const formatSize = (bytes: number) => bytes < 1024 * 1024
  ? `${(bytes / 1024).toFixed(0)} KB`
  : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

export default function MusicLibraryPanel(props: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [deviceFolders, setDeviceFolders] = useState<DeviceMusicFolder[]>([]);
  const [deviceTracks, setDeviceTracks] = useState<DeviceMusicTrack[]>([]);
  const [deviceBusy, setDeviceBusy] = useState(false);
  const [deviceMessage, setDeviceMessage] = useState("");
  const [deviceError, setDeviceError] = useState("");
  const [deviceSupported] = useState(() => supportsDeviceFolderAccess());
  const activePlaylist = props.playlists.find(playlist => playlist.id === props.activePlaylistId);
  const visibleTracks = useMemo(() => {
    const source = activePlaylist ? props.tracks.filter(track => activePlaylist.trackIds.includes(track.id)) : props.tracks;
    const query = props.query.trim().toLowerCase();
    return query ? source.filter(track => track.name.toLowerCase().includes(query)) : source;
  }, [props.tracks, props.query, activePlaylist]);
  const visibleDeviceTracks = useMemo(() => {
    const query = props.query.trim().toLowerCase();
    return query ? deviceTracks.filter(track => track.name.toLowerCase().includes(query) || track.relativePath.toLowerCase().includes(query) || track.folderName.toLowerCase().includes(query)) : deviceTracks;
  }, [deviceTracks, props.query]);

  const refreshDeviceLibrary = async (requestPermissions = false) => {
    setDeviceBusy(true);
    setDeviceError("");
    if (!deviceSupported) {
      setDeviceFolders([]);
      setDeviceTracks([]);
      setDeviceMessage("Persistent folder browsing is unavailable here. Use Import Audio to choose files individually.");
      setDeviceBusy(false);
      return;
    }
    try {
      const result = await scanMusicFolders(requestPermissions);
      setDeviceFolders(result.folders);
      setDeviceTracks(result.tracks);
      setDeviceMessage(result.tracks.length
        ? `Found ${result.tracks.length} playable audio file(s). Files remain on their original device or drive.`
        : result.folders.length
          ? "No audio files found in the authorized folders. Reconnect a removable drive if it is not available."
          : "Add a music folder to begin browsing device music.");
      if (result.issues.length) setDeviceError(result.issues.slice(0, 4).join(" "));
    } catch (error) {
      setDeviceError(error instanceof Error ? error.message : "Could not scan device music folders.");
    } finally {
      setDeviceBusy(false);
    }
  };

  useEffect(() => {
    void refreshDeviceLibrary(false);
    const refresh = () => {
      if (document.visibilityState === "visible") void refreshDeviceLibrary(false);
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  const chooseDeviceFolder = async () => {
    setDeviceBusy(true);
    setDeviceError("");
    try {
      const folder = await addMusicFolder();
      setDeviceMessage(`Added “${folder.name}”. Scanning its audio files…`);
      await refreshDeviceLibrary(false);
    } catch (error) {
      setDeviceError(error instanceof Error ? error.message : "Could not add this music folder.");
      setDeviceBusy(false);
    }
  };

  const forgetFolder = async (folderId: string) => {
    setDeviceBusy(true);
    setDeviceError("");
    try {
      await removeMusicFolder(folderId);
      await refreshDeviceLibrary(false);
    } catch (error) {
      setDeviceError(error instanceof Error ? error.message : "Could not remove this folder.");
      setDeviceBusy(false);
    }
  };

  const loadDeviceTrack = async (track: DeviceMusicTrack, deck: DeckId) => {
    setDeviceError("");
    try {
      const file = await import("./DeviceMusicLibrary").then(module => module.getDeviceMusicFile(track));
      props.onLoadDeviceFile(file, deck);
    } catch (error) {
      setDeviceError(error instanceof Error ? error.message : "Could not open this device track.");
    }
  };

  const importFiles = (files: FileList | null) => {
    if (files?.length) props.onImport(Array.from(files));
    if (fileInput.current) fileInput.current.value = "";
  };

  return (
    <section className="library-view mixwave-library" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); importFiles(event.dataTransfer.files); }}>
      <div className="library-toolbar">
        <div className="library-search"><span aria-hidden="true">⌕</span><input aria-label="Search music library" value={props.query} onChange={event => props.onQueryChange(event.target.value)} placeholder="Search tracks, artists or filenames" /></div>
        <button className="library-import" onClick={() => void chooseDeviceFolder()} disabled={!deviceSupported || deviceBusy}>＋ ADD MUSIC FOLDER</button>
        <button className="library-import" onClick={() => void refreshDeviceLibrary(true)} disabled={!deviceSupported || deviceBusy}>{deviceBusy ? "SCANNING…" : "SCAN & RECONNECT"}</button>
        <button className="library-import" onClick={() => fileInput.current?.click()} disabled={props.importing}><span aria-hidden="true">↑</span>{props.importing ? "IMPORTING…" : "IMPORT AUDIO"}</button>
        <input ref={fileInput} hidden type="file" accept="audio/*,.flac,.aiff,.aif" multiple onChange={event => importFiles(event.target.files)} />
      </div>

      <section className="device-music-section" aria-label="Music on connected devices">
        <div className="device-music-heading">
          <div><span className="eyebrow">DIRECT DEVICE ACCESS / READ ONLY</span><h2>My Devices & Drives</h2><p>Browse authorized music folders and play files directly from their original location. Audio files are not copied into MixWave or uploaded.</p></div>
          <span className="local-only"><i /> NO UPLOAD</span>
        </div>
        {!deviceSupported && <p className="device-music-notice">Persistent folder browsing is unavailable in this browser. Use Import Audio to select individual files, or open MixWave in a supported Chromium browser.</p>}
        {deviceFolders.length > 0 && <div className="device-folder-list">
          {deviceFolders.map(folder => <div className="device-folder-chip" key={folder.id}><span>▣ {folder.name}</span><small>{folder.permission.toUpperCase()}</small><button onClick={() => void forgetFolder(folder.id)} disabled={deviceBusy} aria-label={`Forget ${folder.name}`}>×</button></div>)}
        </div>}
        {deviceMessage && <p className="device-music-message" role="status">{deviceMessage}</p>}
        {deviceError && <p className="library-error" role="alert">{deviceError}</p>}
        {visibleDeviceTracks.length > 0 && <div className="device-track-list">
          <div className="track-list-head"><span>DEVICE TRACK</span><span>DURATION</span><span>FILE SIZE</span><span>LOAD TO DECK</span></div>
          {visibleDeviceTracks.map(track => <div className="track-row" key={track.id}>
            <div className="track-title"><span className="track-art"><span aria-hidden="true">♫</span></span><div><strong>{track.name}</strong><small>{track.artist ? `${track.artist} · ` : ""}{track.album ? `${track.album} · ` : ""}{track.folderName} · {track.relativePath}</small></div></div>
            <span className="track-duration">{formatTime(track.duration)}</span><span className="track-size">{formatSize(track.size)}</span>
            <div className="track-actions"><button onClick={() => void loadDeviceTrack(track, "A")} title="Load into deck A">A <span aria-hidden="true">▶</span></button><button onClick={() => void loadDeviceTrack(track, "B")} title="Load into deck B">B <span aria-hidden="true">▶</span></button>{props.deckMode === 4 && <><button onClick={() => void loadDeviceTrack(track, "C")} title="Load into deck C">C <span aria-hidden="true">▶</span></button><button onClick={() => void loadDeviceTrack(track, "D")} title="Load into deck D">D <span aria-hidden="true">▶</span></button></>}</div>
          </div>)}
        </div>}
      </section>

      <div className="playlist-toolbar">
        <div className="playlist-picker"><span aria-hidden="true">≡</span><select aria-label="Select playlist" value={props.activePlaylistId} onChange={event => props.onActivePlaylistChange(event.target.value)}><option value="">All tracks</option>{props.playlists.map(playlist => <option key={playlist.id} value={playlist.id}>{playlist.name} ({playlist.trackIds.length})</option>)}</select></div>
        {activePlaylist && <button className="playlist-delete" onClick={() => props.onDeletePlaylist(activePlaylist.id)}><span aria-hidden="true">×</span> DELETE PLAYLIST</button>}
        <div className="playlist-target"><span>ADD TRACKS TO</span><select aria-label="Playlist to add tracks to" value={props.targetPlaylistId} onChange={event => props.onTargetPlaylistChange(event.target.value)}><option value="">Choose playlist</option>{props.playlists.map(playlist => <option key={playlist.id} value={playlist.id}>{playlist.name}</option>)}</select></div><div className="new-playlist"><input aria-label="New playlist name" value={props.newPlaylistName} onChange={event => props.onNewPlaylistNameChange(event.target.value)} placeholder="New playlist name" onKeyDown={event => { if (event.key === "Enter") props.onCreatePlaylist(); }} /><button onClick={props.onCreatePlaylist} disabled={!props.newPlaylistName.trim()}><span aria-hidden="true">＋</span> CREATE</button></div>
      </div>
      {props.error && <div className="library-error" role="alert">{props.error}</div>}
      <div className="library-summary"><div><span className="eyebrow">LOCAL COLLECTION</span><h2>{activePlaylist?.name ?? "Music Library"}</h2><p>{visibleTracks.length} {visibleTracks.length === 1 ? "track" : "tracks"} · Imported copies are stored privately in this browser</p></div><span className="local-only"><i /> LOCAL ONLY</span></div>
      {visibleTracks.length ? <div className="track-list">
        <div className="track-list-head"><span>TRACK</span><span>DURATION</span><span>FILE SIZE</span><span>ACTIONS</span></div>
        {visibleTracks.map(track => <div className="track-row" key={track.id}>
          <div className="track-title"><span className="track-art"><span aria-hidden="true">♫</span></span><div><strong>{track.name}</strong><small>{track.type || "Audio file"}</small></div></div>
          <span className="track-duration">{formatTime(track.duration)}</span><span className="track-size">{formatSize(track.size)}</span>
          <div className="track-actions"><button onClick={() => props.onLoad(track, "A")} title="Load into deck A">A <span aria-hidden="true">▶</span></button><button onClick={() => props.onLoad(track, "B")} title="Load into deck B">B <span aria-hidden="true">▶</span></button>{props.deckMode === 4 && <><button onClick={() => props.onLoad(track, "C")} title="Load into deck C">C <span aria-hidden="true">▶</span></button><button onClick={() => props.onLoad(track, "D")} title="Load into deck D">D <span aria-hidden="true">▶</span></button></>}<button disabled={!props.targetPlaylistId} onClick={() => props.onAddToPlaylist(track.id)} title="Add to selected playlist"><span aria-hidden="true">＋</span></button><button className="track-delete" onClick={() => props.onDeleteTrack(track.id)} title="Remove from library"><span aria-hidden="true">×</span></button></div>
        </div>)}
      </div> : <div className="library-empty"><div><span aria-hidden="true">♫</span></div><h3>{props.tracks.length ? "No tracks in this view" : "Your local music library is ready"}</h3><p>Browse an authorized device folder, import audio files or drop files anywhere in this panel. Imported files stay on this device; direct device tracks remain in their original location.</p><button onClick={() => fileInput.current?.click()}><span aria-hidden="true">↑</span> IMPORT AUDIO</button></div>}
      <p className="library-footnote">Direct folder access requires browser support and user permission. Removable-drive access may need to be reauthorized after disconnecting the drive. Protected or unsupported audio may not play.</p>
    </section>
  );
}
