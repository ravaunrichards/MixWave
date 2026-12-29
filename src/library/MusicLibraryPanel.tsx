import { useMemo, useRef } from "react";
import type { LibraryTrack, Playlist } from "./LocalLibrary";
import type { DeckId } from "../audio/DjEngine";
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
  const activePlaylist = props.playlists.find(playlist => playlist.id === props.activePlaylistId);
  const visibleTracks = useMemo(() => {
    const source = activePlaylist ? props.tracks.filter(track => activePlaylist.trackIds.includes(track.id)) : props.tracks;
    const query = props.query.trim().toLowerCase();
    return query ? source.filter(track => track.name.toLowerCase().includes(query)) : source;
  }, [props.tracks, props.query, activePlaylist]);
  const importFiles = (files: FileList | null) => {
    if (files?.length) props.onImport(Array.from(files));
    if (fileInput.current) fileInput.current.value = "";
  };
  return (
    <section className="library-view mixwave-library" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); importFiles(event.dataTransfer.files); }}>
      <div className="library-toolbar">
        <div className="library-search"><span aria-hidden="true">⌕</span><input aria-label="Search music library" value={props.query} onChange={event => props.onQueryChange(event.target.value)} placeholder="Search tracks, artists or filenames" /></div>
        <button className="library-import" onClick={() => fileInput.current?.click()} disabled={props.importing}><span aria-hidden="true">↑</span>{props.importing ? "IMPORTING…" : "IMPORT AUDIO"}</button>
        <input ref={fileInput} hidden type="file" accept="audio/*,.flac,.aiff,.aif" multiple onChange={event => importFiles(event.target.files)} />
      </div>
      <div className="playlist-toolbar">
        <div className="playlist-picker"><span aria-hidden="true">≡</span><select aria-label="Select playlist" value={props.activePlaylistId} onChange={event => props.onActivePlaylistChange(event.target.value)}><option value="">All tracks</option>{props.playlists.map(playlist => <option key={playlist.id} value={playlist.id}>{playlist.name} ({playlist.trackIds.length})</option>)}</select></div>
        {activePlaylist && <button className="playlist-delete" onClick={() => props.onDeletePlaylist(activePlaylist.id)}><span aria-hidden="true">×</span> DELETE PLAYLIST</button>}
        <div className="playlist-target"><span>ADD TRACKS TO</span><select aria-label="Playlist to add tracks to" value={props.targetPlaylistId} onChange={event => props.onTargetPlaylistChange(event.target.value)}><option value="">Choose playlist</option>{props.playlists.map(playlist => <option key={playlist.id} value={playlist.id}>{playlist.name}</option>)}</select></div><div className="new-playlist"><input aria-label="New playlist name" value={props.newPlaylistName} onChange={event => props.onNewPlaylistNameChange(event.target.value)} placeholder="New playlist name" onKeyDown={event => { if (event.key === "Enter") props.onCreatePlaylist(); }} /><button onClick={props.onCreatePlaylist} disabled={!props.newPlaylistName.trim()}><span aria-hidden="true">＋</span> CREATE</button></div>
      </div>
      {props.error && <div className="library-error" role="alert">{props.error}</div>}
      <div className="library-summary"><div><span className="eyebrow">LOCAL COLLECTION</span><h2>{activePlaylist?.name ?? "Music Library"}</h2><p>{visibleTracks.length} {visibleTracks.length === 1 ? "track" : "tracks"} · Stored privately on this device</p></div><span className="local-only"><i /> LOCAL ONLY</span></div>
      {visibleTracks.length ? <div className="track-list">
        <div className="track-list-head"><span>TRACK</span><span>DURATION</span><span>FILE SIZE</span><span>ACTIONS</span></div>
        {visibleTracks.map(track => <div className="track-row" key={track.id}>
          <div className="track-title"><span className="track-art"><span aria-hidden="true">♫</span></span><div><strong>{track.name}</strong><small>{track.type || "Audio file"}</small></div></div>
          <span className="track-duration">{formatTime(track.duration)}</span><span className="track-size">{formatSize(track.size)}</span>
          <div className="track-actions"><button onClick={() => props.onLoad(track, "A")} title="Load into deck A">A <span aria-hidden="true">▶</span></button><button onClick={() => props.onLoad(track, "B")} title="Load into deck B">B <span aria-hidden="true">▶</span></button>{props.deckMode === 4 && <><button onClick={() => props.onLoad(track, "C")} title="Load into deck C">C <span aria-hidden="true">▶</span></button><button onClick={() => props.onLoad(track, "D")} title="Load into deck D">D <span aria-hidden="true">▶</span></button></>}<button disabled={!props.targetPlaylistId} onClick={() => props.onAddToPlaylist(track.id)} title="Add to selected playlist"><span aria-hidden="true">＋</span></button><button className="track-delete" onClick={() => props.onDeleteTrack(track.id)} title="Remove from library"><span aria-hidden="true">×</span></button></div>
        </div>)}
      </div> : <div className="library-empty"><div><span aria-hidden="true">♫</span></div><h3>{props.tracks.length ? "No tracks in this view" : "Your local music library is ready"}</h3><p>Import audio files or drop them anywhere in this panel. Files stay on this device and are not uploaded.</p><button onClick={() => fileInput.current?.click()}><span aria-hidden="true">↑</span> IMPORT AUDIO</button></div>}
      <p className="library-footnote">Supported formats depend on your browser's audio decoder. Some protected or unusual files may not play.</p>
    </section>
  );
}
