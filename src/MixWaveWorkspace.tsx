import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { MidiAction } from "./audio/midi";
import { RoomEvent, Track, type LocalTrack, type Room } from "livekit-client";
import { MixRecorder } from "./audio/MixRecorder";
import { useMixWaveSkin } from "./settings/skins";
import { DjEngine, type DeckId } from "./audio/DjEngine";
import MusicLibraryPanel from "./library/MusicLibraryPanel";
import SamplerPanel from "./library/SamplerPanel";
import LibraryCenterPanel from "./library/LibraryCenterPanel";
import AudioDevicesPanel from "./library/AudioDevicesPanel";
import SettingsPanel from "./library/SettingsPanel";
const MixWaveChat = lazy(() => import("../modules/MixWave_Chat/src/MixWaveChat"));
import { addTrackToPlaylist, createPlaylist, deletePlaylist, getTrackFile, importAudioFile, listPlaylists, listTracks, removeTrack, type LibraryTrack, type Playlist } from "./library/LocalLibrary";
import "./embedded.css";

type DeckState = {
  name: string; duration: number; playing: boolean; waveform: number[]; hotCues: (number | null)[]; gain: number;
  low: number; mid: number; high: number; rate: number; cue: number; looping: boolean; filter: number; echo: number; bpm: number | null;
};
type Profile = { displayName?: string; username?: string; avatarUrl?: string | null };
type Props = { profile?: Profile; onClose?: () => void; onOpenLive?: () => void; showHeader?: boolean; supabase?: SupabaseClient; userId?: string; liveRoom?: Room | null; liveRoomCanPublish?: boolean };

const initialDeck = (): DeckState => ({
  name: "Load a track to begin", duration: 0, playing: false, waveform: [], hotCues: [null, null, null, null], gain: 0.85,
  low: 0, mid: 0, high: 0, rate: 1, cue: 0, looping: false, filter: 1, echo: 0, bpm: null
});
const time = (value: number) => {
  const seconds = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
};

function PerformanceDeck({ id, state, engine, onChange, syncTargetBpm }: {
  id: DeckId; state: DeckState; engine: DjEngine; onChange: (next: DeckState) => void; syncTargetBpm: number | null;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [position, setPosition] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => {
      setPosition(engine.position(id));
      if (state.playing && !engine.isPlaying(id)) onChange({ ...state, playing: false });
    }, 100);
    return () => window.clearInterval(timer);
  }, [engine, id, state, onChange]);
  const update = (patch: Partial<DeckState>) => onChange({ ...state, ...patch });
  const load = async (file?: File) => {
    if (!file) return;
    try {
      const duration = await engine.load(id, file);
      update({ name: file.name.replace(/\.[^.]+$/, ""), duration, playing: false, waveform: engine.waveform(id, 84), hotCues: [null, null, null, null], cue: 0, looping: false, bpm: engine.getBpm(id) });
      setPosition(0);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "This audio file could not be decoded.");
    }
  };
  const toggle = async () => {
    await engine.ensureReady();
    if (state.playing) engine.pause(id); else engine.play(id);
    update({ playing: !state.playing });
  };
  return (
    <section className="mw-deck">
      <div className="mw-deck-top"><strong>DECK {id}</strong><span className={state.playing ? "mw-playing" : ""}>{state.playing ? "PLAYING" : "STANDBY"}</span></div>
      <div className="mw-track">
        <div className="mw-record"><div>◉</div></div>
        <div className="mw-track-info"><h3 title={state.name}>{state.name}</h3><small>{state.duration ? "LOCAL AUDIO" : "NO TRACK LOADED"}</small><strong>{time(position)} <span>/ {time(state.duration)}</span></strong></div>
      </div>
      <div className="mw-wave" aria-label={`Deck ${id} audio waveform`}>
        <div className="mw-wave-progress" style={{ width: state.duration ? `${Math.min(100, position / state.duration * 100)}%` : "0%" }} />
        {state.waveform.map((peak, index) => <i key={index} title={`Audio peak ${index + 1}`} style={{ height: `${Math.max(3, peak * 100)}%` }} />)}
      </div>
      <input className="mw-range mw-seek" aria-label={`Seek deck ${id}`} type="range" min="0" max={Math.max(.1, state.duration)} step=".1" value={Math.min(position, state.duration || 0)} onChange={e => { const value = Number(e.target.value); engine.seek(id, value); setPosition(value); }} />
      <div className="mw-transport">
        <button className="mw-utility" disabled={!state.duration} onClick={() => { const cue = engine.returnToCue(id); setPosition(cue); }}>CUE</button>
        <button className="mw-play" disabled={!state.duration} onClick={() => void toggle()}>{state.playing ? "Ⅱ" : "▶"}</button>
        <button className="mw-utility" disabled={!state.duration} onClick={() => { engine.stop(id); setPosition(0); update({ playing: false, looping: false }); }}>STOP</button>
        <button className="mw-load" onClick={() => fileInput.current?.click()}>▱ LOAD TRACK</button>
        <input ref={fileInput} type="file" accept="audio/*" hidden onChange={e => void load(e.target.files?.[0])} />
      </div>
      <div className="mw-performance">
        <div className="mw-bpm"><span>BPM</span><strong>{state.bpm ? state.bpm.toFixed(1) : "--"}</strong><button disabled={!state.bpm || !syncTargetBpm} onClick={() => { if (syncTargetBpm) { const rate = engine.syncBpm(id, syncTargetBpm); if (rate !== null) update({ rate }); } }}>SYNC</button></div>
        <button className="mw-utility" disabled={!state.duration} onClick={() => update({ cue: engine.setCue(id) })}>SET CUE <small>{time(state.cue)}</small></button>
        <button className={state.looping ? "mw-utility mw-active" : "mw-utility"} disabled={!state.duration} onClick={() => { const next = !state.looping; engine.setLoop(id, next, 4); update({ looping: next }); }}>4 SEC LOOP {state.looping ? "ON" : "OFF"}</button>
        <label className="mw-tempo">PITCH / TEMPO <b>{state.rate.toFixed(2)}×</b><input className="mw-range" type="range" min=".5" max="1.5" step=".01" value={state.rate} onChange={e => { const value = Number(e.target.value); engine.setRate(id, value); update({ rate: value }); }} /></label>
      </div>
      <div className="mw-hot-cues" aria-label={`Deck ${id} hot cue pads`}>
        {([0, 1, 2, 3] as const).map(slot => <div className="mw-hot-cue-pad" key={slot}>
          <button className="mw-utility" disabled={!state.duration} onClick={() => { engine.setHotCue(id, slot); update({ hotCues: engine.getHotCues(id) }); }}>SET {slot + 1}</button>
          <button className={state.hotCues[slot] === null ? "mw-utility" : "mw-utility mw-active"} disabled={!state.duration || state.hotCues[slot] === null} onClick={() => { const position = engine.triggerHotCue(id, slot); if (position !== null) setPosition(position); }}>GO {slot + 1}</button>
          <small>{state.hotCues[slot] === null ? "EMPTY" : time(state.hotCues[slot] ?? 0)}</small>
        </div>)}
      </div>
      <div className="mw-eq">
        <label>GAIN<input className="mw-range" type="range" min="0" max="1" step=".01" value={state.gain} onChange={e => { const value = Number(e.target.value); engine.setGain(id, value); update({ gain: value }); }} /></label>
        {(["low", "mid", "high"] as const).map(band => <label key={band}>{band.toUpperCase()}<input className="mw-range" type="range" min="-24" max="12" step="1" value={state[band]} onChange={e => { const value = Number(e.target.value); engine.setEq(id, band, value); update({ [band]: value }); }} /></label>)}
      </div>
      <div className="mw-effects">
        <label>FILTER<input className="mw-range" type="range" min="0" max="1" step=".01" value={state.filter} onChange={e => { const value = Number(e.target.value); engine.setFilter(id, value); update({ filter: value }); }} /></label>
        <label>ECHO<input className="mw-range" type="range" min="0" max="1" step=".01" value={state.echo} onChange={e => { const value = Number(e.target.value); engine.setEcho(id, value); update({ echo: value }); }} /></label>
      </div>
    </section>
  );
}

export default function MixWaveWorkspace({ profile, onClose, onOpenLive, showHeader = true, supabase, userId, liveRoom = null, liveRoomCanPublish = false }: Props) {
  const engine = useMemo(() => new DjEngine(), []);
  const { skin, setSkin, syncStatus: skinSyncStatus } = useMixWaveSkin(supabase, userId);
  const [a, setA] = useState(initialDeck);
  const [b, setB] = useState(initialDeck);
  const [c, setC] = useState(initialDeck);
  const [d, setD] = useState(initialDeck);
  const [deckMode, setDeckMode] = useState<2 | 4>(2);
  const toggleDeckMode = () => { if (deckMode === 4) { engine.pause("C"); engine.pause("D"); setC(current => ({ ...current, playing: false })); setD(current => ({ ...current, playing: false })); setDeckMode(2); } else setDeckMode(4); };
  const startMixWaveBroadcast = async () => {
    if (!liveRoom || liveRoom.state !== "connected" || !liveRoomCanPublish) {
      setBroadcastError("Open or join a TIKORA LIVE room with host or authorized guest publishing permission before broadcasting the MixWave master mix.");
      return;
    }
    if (publishedTrackRef.current) return;
    try {
      setBroadcastError("");
      await engine.ensureReady();
      const stream = engine.getMasterStream();
      const audioTrack = stream.getAudioTracks()[0];
      if (!audioTrack) throw new Error("The MixWave master output did not provide an audio track.");
      const publication = await liveRoom.localParticipant.publishTrack(audioTrack, { source: Track.Source.Microphone, name: "MixWave Master Mix" });
      if (!publication.track) throw new Error("LiveKit did not return a published MixWave audio track.");
      publishedTrackRef.current = publication.track;
      setBroadcasting(true);
    } catch (error) {
      engine.releaseMasterStream();
      setBroadcastError(error instanceof Error ? error.message : "MixWave could not publish its master mix.");
      setBroadcasting(false);
    }
  };
  const stopMixWaveBroadcast = async () => {
    broadcastStopInProgressRef.current = true;
    const publishedTrack = publishedTrackRef.current;
    publishedTrackRef.current = null;
    try {
      if (publishedTrack && liveRoom) await liveRoom.localParticipant.unpublishTrack(publishedTrack, true);
    } catch (error) {
      setBroadcastError(error instanceof Error ? error.message : "The MixWave audio publication could not be stopped cleanly.");
    } finally {
      broadcastStopInProgressRef.current = false;
      if (!recorderRef.current?.active) engine.releaseMasterStream();
      setBroadcasting(false);
    }
  };
  const [cross, setCross] = useState(0);
  const [master, setMaster] = useState(.8);
  const [muted, setMuted] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingError, setRecordingError] = useState("");
  const broadcastStopInProgressRef = useRef(false);
  const isUnmountingRef = useRef(false);
  const recorderRef = useRef<MixRecorder | null>(null);
  if (!recorderRef.current) recorderRef.current = new MixRecorder(engine, active => {
    setRecording(active);
    if (!active && !publishedTrackRef.current && !broadcastStopInProgressRef.current && !isUnmountingRef.current) engine.releaseMasterStream();
  }, setRecordingError);
  const startMixRecording = async () => {
    setRecordingError("");
    try { await recorderRef.current?.start(); }
    catch (error) { if (!publishedTrackRef.current) engine.releaseMasterStream(); setRecordingError(error instanceof Error ? error.message : "MixWave could not start local recording."); }
  };
  const stopMixRecording = () => {
    void recorderRef.current?.stop().catch(error => setRecordingError(error instanceof Error ? error.message : "MixWave could not finish the recording."));
  };
  const handleMidiAction = (action: MidiAction, value: number) => {
    const toggleDeck = (id: "A" | "B", update: typeof setA) => {
      if (engine.isPlaying(id)) {
        engine.pause(id);
        update(current => ({ ...current, playing: false }));
      } else {
        void engine.ensureReady().then(() => {
          engine.play(id);
          update(current => ({ ...current, playing: true }));
        });
      }
    };
    if (action === "play-a") toggleDeck("A", setA);
    else if (action === "play-b") toggleDeck("B", setB);
    else if (action === "cue-a") { const cue = engine.returnToCue("A"); setA(current => ({ ...current, cue })); }
    else if (action === "cue-b") { const cue = engine.returnToCue("B"); setB(current => ({ ...current, cue })); }
    else if (action === "loop-a") { const enabled = !engine.isLooping("A"); engine.setLoop("A", enabled); setA(current => ({ ...current, looping: enabled })); }
    else if (action === "loop-b") { const enabled = !engine.isLooping("B"); engine.setLoop("B", enabled); setB(current => ({ ...current, looping: enabled })); }
    else if (action === "crossfader") { const next = value * 2 - 1; setCross(next); engine.setCrossfader(next); }
    else if (action === "master") { setMaster(value); setMuted(false); engine.setMaster(value); }
    else if (action === "gain-a") { engine.setGain("A", value); setA(current => ({ ...current, gain: value })); }
    else if (action === "gain-b") { engine.setGain("B", value); setB(current => ({ ...current, gain: value })); }
  };
  const [broadcasting, setBroadcasting] = useState(false);
  const [broadcastError, setBroadcastError] = useState("");
  const publishedTrackRef = useRef<LocalTrack | null>(null);
  useEffect(() => {
    if (broadcasting && (!liveRoom || liveRoom.state !== "connected" || !liveRoomCanPublish)) void stopMixWaveBroadcast();
  }, [broadcasting, liveRoom, liveRoomCanPublish]);

  useEffect(() => () => {
    isUnmountingRef.current = true;
    const publishedTrack = publishedTrackRef.current;
    publishedTrackRef.current = null;
    const stopRecording = recorderRef.current?.stop() ?? Promise.resolve();
    const unpublish = publishedTrack && liveRoom
      ? liveRoom.localParticipant.unpublishTrack(publishedTrack, true).catch(() => undefined)
      : Promise.resolve();
    void Promise.all([stopRecording, unpublish]).finally(() => engine.releaseMasterStream());
  }, [engine, liveRoom]);
  const [view, setView] = useState<"DJ WORKSPACE" | "MUSIC LIBRARY" | "SAMPLER" | "LIBRARY CENTER" | "AUDIO DEVICES" | "CHAT" | "SETTINGS" | "BROADCAST">("DJ WORKSPACE");
  const [remoteParticipants, setRemoteParticipants] = useState<{ identity: string; name: string }[]>([]);
  useEffect(() => {
    if (!liveRoom) {
      setRemoteParticipants([]);
      return;
    }
    const refreshParticipants = () => {
      setRemoteParticipants(Array.from(liveRoom.remoteParticipants.values()).map(participant => ({
        identity: participant.identity,
        name: participant.name?.trim() || participant.identity,
      })));
    };
    liveRoom.on(RoomEvent.ParticipantConnected, refreshParticipants);
    liveRoom.on(RoomEvent.ParticipantDisconnected, refreshParticipants);
    refreshParticipants();
    return () => {
      liveRoom.off(RoomEvent.ParticipantConnected, refreshParticipants);
      liveRoom.off(RoomEvent.ParticipantDisconnected, refreshParticipants);
    };
  }, [liveRoom]);
  const [libraryTracks, setLibraryTracks] = useState<LibraryTrack[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [libraryQuery, setLibraryQuery] = useState("");
  const [activePlaylistId, setActivePlaylistId] = useState("");
  const [targetPlaylistId, setTargetPlaylistId] = useState("");
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [importing, setImporting] = useState(false);
  const [libraryError, setLibraryError] = useState("");

  const refreshLibrary = async () => {
    const [tracks, nextPlaylists] = await Promise.all([listTracks(), listPlaylists()]);
    setLibraryTracks(tracks);
    setPlaylists(nextPlaylists);
  };
  useEffect(() => {
    void refreshLibrary().catch(error => setLibraryError(error instanceof Error ? error.message : "Could not open local music library."));
  }, []);
  const importFiles = async (files: File[]) => {
    setImporting(true);
    setLibraryError("");
    const failures: string[] = [];
    for (const file of files) {
      try { await importAudioFile(file); }
      catch (error) { failures.push(error instanceof Error ? error.message : `Could not import ${file.name}`); }
    }
    try { await refreshLibrary(); }
    catch (error) { failures.push(error instanceof Error ? error.message : "Could not refresh local library."); }
    setLibraryError(failures.join(" "));
    setImporting(false);
  };
  const loadLibraryTrack = async (track: LibraryTrack, deck: DeckId) => {
    try {
      const file = await getTrackFile(track.id);
      const duration = await engine.load(deck, file);
      const patch = { name: track.name, duration, playing: false, waveform: engine.waveform(deck, 84), hotCues: [null, null, null, null], cue: 0, looping: false, bpm: engine.getBpm(deck) };
      if (deck === "A") setA(current => ({ ...current, ...patch }));
      else if (deck === "B") setB(current => ({ ...current, ...patch }));
      else if (deck === "C") setC(current => ({ ...current, ...patch }));
      else setD(current => ({ ...current, ...patch }));
      setView("DJ WORKSPACE");
    } catch (error) { setLibraryError(error instanceof Error ? error.message : "Could not load this track."); }
  };
  const loadDeviceMusicFile = async (file: File, deck: DeckId) => {
    try {
      const duration = await engine.load(deck, file);
      const patch = { name: file.name.replace(/\\.[^.]+$/, ""), duration, playing: false, waveform: engine.waveform(deck, 84), hotCues: [null, null, null, null], cue: 0, looping: false, bpm: engine.getBpm(deck) };
      if (deck === "A") setA(current => ({ ...current, ...patch }));
      else if (deck === "B") setB(current => ({ ...current, ...patch }));
      else if (deck === "C") setC(current => ({ ...current, ...patch }));
      else setD(current => ({ ...current, ...patch }));
      setView("DJ WORKSPACE");
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : "Could not load this device track.");
    }
  };

  const createLibraryPlaylist = async () => {
    try {
      const playlist = await createPlaylist(newPlaylistName);
      setNewPlaylistName("");
      setTargetPlaylistId(playlist.id);
      setActivePlaylistId("");
      await refreshLibrary();
      setLibraryError("");
    } catch (error) { setLibraryError(error instanceof Error ? error.message : "Could not create playlist."); }
  };
  const addLibraryTrackToPlaylist = async (trackId: string) => {
    try {
      if (!targetPlaylistId) return;
      await addTrackToPlaylist(targetPlaylistId, trackId);
      await refreshLibrary();
      setLibraryError("");
    } catch (error) { setLibraryError(error instanceof Error ? error.message : "Could not update playlist."); }
  };
  const deleteLibraryTrack = async (id: string) => {
    try { await removeTrack(id); await refreshLibrary(); setLibraryError(""); }
    catch (error) { setLibraryError(error instanceof Error ? error.message : "Could not remove track."); }
  };
  const deleteLibraryPlaylist = async (id: string) => {
    try {
      await deletePlaylist(id);
      if (activePlaylistId === id) setActivePlaylistId("");
      if (targetPlaylistId === id) setTargetPlaylistId("");
      await refreshLibrary();
      setLibraryError("");
    } catch (error) { setLibraryError(error instanceof Error ? error.message : "Could not delete playlist."); }
  };

  useEffect(() => () => { engine.stop("A"); engine.stop("B"); engine.stop("C"); engine.stop("D"); engine.stopAllSamplerPads(); }, [engine]);
  return (
    <main className="mixwave-embedded-workspace" data-skin={skin}>
      {showHeader && <header className="mw-workspace-header"><div className="mw-brand"><span>≋</span><strong>mix<span>wave</span><small>DJ PERFORMANCE STUDIO</small></strong></div><nav className="mw-view-tabs"><button className={view === "DJ WORKSPACE" ? "mw-view-active" : ""} onClick={() => setView("DJ WORKSPACE")}>DJ WORKSPACE</button><button className={view === "MUSIC LIBRARY" ? "mw-view-active" : ""} onClick={() => setView("MUSIC LIBRARY")}>MUSIC LIBRARY</button><button className={view === "SAMPLER" ? "mw-view-active" : ""} onClick={() => setView("SAMPLER")}>SAMPLER</button><button className={view === "LIBRARY CENTER" ? "mw-view-active" : ""} onClick={() => setView("LIBRARY CENTER")}>FX LIBRARY</button><button className={view === "AUDIO DEVICES" ? "mw-view-active" : ""} onClick={() => setView("AUDIO DEVICES")}>DEVICES</button><button className={view === "CHAT" ? "mw-view-active" : ""} onClick={() => setView("CHAT")}>CHAT</button><button className={view === "SETTINGS" ? "mw-view-active" : ""} onClick={() => setView("SETTINGS")}>SETTINGS</button><button className={view === "BROADCAST" ? "mw-view-active" : ""} onClick={() => setView("BROADCAST")}>LIVE</button></nav><div className="mw-profile">{profile?.avatarUrl ? <img src={profile.avatarUrl} alt="" /> : null}<span>{profile?.displayName || profile?.username || "TIKORA DJ"}</span></div>{onClose && <button onClick={onClose}>BACK TO TIKORA</button>}</header>}
      <div className="mw-workspace-body">
        {view === "DJ WORKSPACE" ? <>
          <div className="mw-workspace-title"><div><small>MIXWAVE / PERFORMANCE</small><h1>DJ Workspace</h1><p>Your sound. Your stage. Your mix.</p></div><div className="mw-title-actions"><button className="mw-deck-mode" onClick={toggleDeckMode}>{deckMode} DECK MODE</button><span>LOCAL AUDIO ENGINE</span></div></div>
          <div className={deckMode === 4 ? "mw-deck-grid mw-deck-grid-four" : "mw-deck-grid"}>
            <PerformanceDeck id="A" state={a} engine={engine} onChange={setA} syncTargetBpm={b.bpm ?? c.bpm ?? d.bpm} />
            <PerformanceDeck id="B" state={b} engine={engine} onChange={setB} syncTargetBpm={a.bpm ?? c.bpm ?? d.bpm} />
            {deckMode === 4 && <>
              <PerformanceDeck id="C" state={c} engine={engine} onChange={setC} syncTargetBpm={a.bpm ?? b.bpm ?? d.bpm} />
              <PerformanceDeck id="D" state={d} engine={engine} onChange={setD} syncTargetBpm={a.bpm ?? b.bpm ?? c.bpm} />
            </>}
          </div>
          <section className="mw-mixer">
            <div className="mw-mixer-heading"><span>≡ MASTER MIXER</span><small>{deckMode === 4 ? "4-DECK GROUP MIX" : "2 CHANNEL"}</small></div>
            <div className="mw-mixer-controls">
              <div className="mw-channel"><span>{deckMode === 4 ? "DECK A / C" : "DECK A"}</span><strong>{Math.round((a.gain + (deckMode === 4 ? c.gain : 0)) / (deckMode === 4 ? 2 : 1) * 100)}%</strong><i><b style={{ height: a.playing || (deckMode === 4 && c.playing) ? "72%" : "8%" }} /></i></div>
              <label className="mw-cross">CROSSFADER<input className="mw-range" type="range" min="-1" max="1" step=".01" value={cross} onChange={e => { const value = Number(e.target.value); setCross(value); engine.setCrossfader(value); }} /><span><small>{deckMode === 4 ? "A / C" : "A"}</small><small>CENTER</small><small>{deckMode === 4 ? "B / D" : "B"}</small></span></label>
              <div className="mw-channel"><span>{deckMode === 4 ? "DECK B / D" : "DECK B"}</span><strong>{Math.round((b.gain + (deckMode === 4 ? d.gain : 0)) / (deckMode === 4 ? 2 : 1) * 100)}%</strong><i><b style={{ height: b.playing || (deckMode === 4 && d.playing) ? "68%" : "8%" }} /></i></div>
              <label className="mw-master">MASTER <button onClick={() => { const next = !muted; setMuted(next); engine.setMaster(next ? 0 : master); }}>{muted ? "MUTE" : "VOL"}</button><input className="mw-range" type="range" min="0" max="1" step=".01" value={master} onChange={e => { const value = Number(e.target.value); setMaster(value); if (!muted) engine.setMaster(value); }} /></label>
            </div>
          </section>
          <div className="mw-workspace-foot"><span>LOCAL-FIRST PLAYBACK</span><span>Cloud services remain separate from the audio engine.</span></div>
        </> : view === "MUSIC LIBRARY" ? <MusicLibraryPanel
          tracks={libraryTracks}
          playlists={playlists}
          deckMode={deckMode}
          query={libraryQuery}
          onQueryChange={setLibraryQuery}
          activePlaylistId={activePlaylistId}
          onActivePlaylistChange={setActivePlaylistId}
          targetPlaylistId={targetPlaylistId}
          onTargetPlaylistChange={setTargetPlaylistId}
          newPlaylistName={newPlaylistName}
          onNewPlaylistNameChange={setNewPlaylistName}
          importing={importing}
          error={libraryError}
          onImport={files => void importFiles(files)}
          onLoad={(track, deck) => void loadLibraryTrack(track, deck)}
          onLoadDeviceFile={(file, deck) => void loadDeviceMusicFile(file, deck)}
          onDeleteTrack={id => void deleteLibraryTrack(id)}
          onCreatePlaylist={() => void createLibraryPlaylist()}
          onAddToPlaylist={id => void addLibraryTrackToPlaylist(id)}
          onDeletePlaylist={id => void deleteLibraryPlaylist(id)}
        /> : view === "SAMPLER" ? <SamplerPanel engine={engine} /> : view === "LIBRARY CENTER" ? <LibraryCenterPanel
          engine={engine}
          deckMode={deckMode}
          onPresetApplied={(deck, preset) => {
            const patch = { filter: preset.filter, echo: preset.echo };
            if (deck === "A") setA(current => ({ ...current, ...patch }));
            else if (deck === "B") setB(current => ({ ...current, ...patch }));
            else if (deck === "C") setC(current => ({ ...current, ...patch }));
            else setD(current => ({ ...current, ...patch }));
          }}
        /> : view === "AUDIO DEVICES" ? <AudioDevicesPanel engine={engine} onMidiAction={handleMidiAction} /> : view === "SETTINGS" ? <SettingsPanel deckMode={deckMode} onToggleDeckMode={toggleDeckMode} master={master} onMasterChange={value => { setMaster(value); if (!muted) engine.setMaster(value); }} muted={muted} onMutedChange={() => { const next = !muted; setMuted(next); engine.setMaster(next ? 0 : master); }} sampleRate={engine.getSampleRate()} onOpenLibrary={() => setView("MUSIC LIBRARY")} skin={skin} onSkinChange={setSkin} skinSyncStatus={skinSyncStatus} /> : view === "BROADCAST" ? <section className="mw-broadcast-panel"><div className="mw-broadcast-eyebrow">MIXWAVE / TIKORA LIVE</div><h1>Broadcast your master mix</h1><p>Publish the processed MixWave master output into your current TIKORA LIVE room. Local playback remains in the browser audio engine; MixWave does not upload your music library.</p><div className="mw-broadcast-status"><span className={broadcasting ? "mw-broadcast-dot mw-broadcast-dot-live" : "mw-broadcast-dot"} />{broadcasting ? "MASTER MIX PUBLISHING" : liveRoom?.state === "connected" ? liveRoomCanPublish ? "TIKORA LIVE CONNECTED · PUBLISH PERMISSION AVAILABLE" : "CONNECTED · PUBLISH PERMISSION REQUIRED" : "NO ACTIVE TIKORA LIVE SESSION"}</div>{broadcastError ? <p className="mw-broadcast-error" role="alert">{broadcastError}</p> : null}<div className="mw-broadcast-collaboration"><div><strong>SHARED DJ ROOM</strong><span>Use TIKORA Co-Host or Multi-Guest invitations to bring other DJs into this LIVE session. Each authorized publisher can run MixWave and publish a separate master mix.</span></div><div className="mw-broadcast-participants"><strong>{liveRoom?.state === "connected" ? `${remoteParticipants.length + 1} ROOM PARTICIPANTS` : "ROOM NOT CONNECTED"}</strong>{remoteParticipants.length ? remoteParticipants.map(participant => <span key={participant.identity}>{participant.name}</span>) : <span>{liveRoom?.state === "connected" ? "You are currently the only connected participant." : "Start or join a TIKORA LIVE session to create a shared DJ room."}</span>}</div></div><div className="mw-broadcast-record"><div><strong>{recording ? "LOCAL RECORDING ACTIVE" : "LOCAL RECORDING STOPPED"}</strong><span>Save a copy of the processed master mix directly to this device.</span></div><button onClick={() => recording ? stopMixRecording() : void startMixRecording()}>{recording ? "STOP & EXPORT MIX" : "RECORD MIX LOCALLY"}</button></div>{recordingError ? <p className="mw-broadcast-error" role="alert">{recordingError}</p> : null}{broadcasting ? <button className="mw-broadcast-stop" onClick={() => void stopMixWaveBroadcast()}>STOP MIXWAVE AUDIO</button> : liveRoom?.state === "connected" && liveRoomCanPublish ? <button className="mw-broadcast-start" onClick={() => void startMixWaveBroadcast()}>PUBLISH MASTER MIX TO LIVE</button> : <button className="mw-broadcast-start" disabled={!onOpenLive} onClick={onOpenLive}>OPEN TIKORA LIVE</button>}<div className="mw-broadcast-notes"><strong>Publishing safeguards</strong><span>Only an already-connected TIKORA room with server-authorized publishing permission can receive the mix.</span><span>Stopping the broadcast unpublishes the audio track and releases the capture stream.</span><span>Closing MixWave also stops its audio publication.</span></div></section> : supabase && userId ? <Suspense fallback={<div className="mw-chat-auth-required" role="status">Loading MixWave Chat…</div>}><MixWaveChat supabase={supabase} userId={userId} displayName={profile?.displayName} /></Suspense> : <div className="mw-chat-auth-required">Sign in with your TIKORA account to open MixWave Chat.</div>}
      </div>    </main>
  );
}
