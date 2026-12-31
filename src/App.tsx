import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Activity, AudioLines, Disc3, FolderOpen, Headphones, Library, LogIn, LogOut, Mic2, Music2, Pause, Play, Radio, Settings2, SlidersHorizontal, Volume2, VolumeX, Waves } from "lucide-react";
import { DjEngine, type DeckId } from "./audio/DjEngine";
import type { Session } from "@supabase/supabase-js";
import { Room, RoomEvent, Track, type LocalTrack } from "livekit-client";
import { MixRecorder } from "./audio/MixRecorder";
import { useMixWaveSkin } from "./settings/skins";
import type { MidiAction } from "./audio/midi";
import { supabase, tikoraParentOrigin } from "./lib/supabase";
import MusicLibraryPanel from "./library/MusicLibraryPanel";
import SamplerPanel from "./library/SamplerPanel";
import SettingsPanel from "./library/SettingsPanel";
import LibraryCenterPanel from "./library/LibraryCenterPanel";
import AudioDevicesPanel from "./library/AudioDevicesPanel";
const MixWaveChat = lazy(() => import("../modules/MixWave_Chat/src/MixWaveChat"));
import { addTrackToPlaylist, createPlaylist, deletePlaylist, getTrackFile, importAudioFile, listPlaylists, listTracks, removeTrack, type LibraryTrack, type Playlist } from "./library/LocalLibrary";

type DeckState = { name: string; duration: number; playing: boolean; gain: number; low: number; mid: number; high: number; rate: number; cue: number; looping: boolean; filter: number; echo: number; bpm: number | null };

const initialDeck = (): DeckState => ({ name: "Drop a track to begin", duration: 0, playing: false, gain: 0.85, low: 0, mid: 0, high: 0, rate: 1, cue: 0, looping: false, filter: 1, echo: 0, bpm: null });
const fmt = (seconds: number) => {
  if (!Number.isFinite(seconds)) return "00:00";
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

function Deck({ id, state, engine, onChange, syncTargetBpm }: { id: DeckId; state: DeckState; engine: DjEngine; onChange: (next: DeckState) => void; syncTargetBpm: number | null }) {
  const input = useRef<HTMLInputElement>(null);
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
      update({ name: file.name.replace(/\.[^.]+$/, ""), duration, playing: false, bpm: engine.getBpm(id) });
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
  const seek = (value: number) => { engine.seek(id, value); setPosition(value); };
  return (
    <section className="deck-panel">
      <div className="deck-topline"><span className="deck-letter">DECK {id}</span><span className={state.playing ? "status live" : "status"}>{state.playing ? "PLAYING" : "STANDBY"}</span></div>
      <div className="deck-track">
        <div className="record"><div className="record-center"><Disc3 size={30} /></div><div className="record-arm" /></div>
        <div className="track-meta"><h3>{state.name}</h3><p>{state.duration ? "LOCAL AUDIO" : "NO TRACK LOADED"}</p><strong>{fmt(position)} <span>/ {fmt(state.duration)}</span></strong></div>
      </div>
      <div className="waveform" aria-label={`Deck ${id} waveform visualization`}><div className="wave-progress" style={{ width: state.duration ? `${Math.min(100, position / state.duration * 100)}%` : "0%" }} />{Array.from({ length: 84 }, (_, i) => <i key={i} style={{ height: `${18 + Math.abs(Math.sin(i * 12.9898 + (id === "A" ? 0 : 2.4)) * Math.cos(i * 0.43)) * 78}%` }} />)}</div>
      <input className="seek" aria-label={`Seek deck ${id}`} type="range" min="0" max={Math.max(0.1, state.duration)} step="0.1" value={Math.min(position, state.duration || 0)} onChange={e => seek(Number(e.target.value))} />
      <div className="transport">
        <button className="icon-button" onClick={() => { const cue = engine.returnToCue(id); setPosition(cue); }} aria-label="Return to cue point">CUE</button>
        <button className="play-button" onClick={() => void toggle()} disabled={!state.duration}>{state.playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}</button>
        <button className="icon-button" onClick={() => { engine.pause(id); seek(0); update({ playing: false }); }} aria-label="Stop"><span>■</span></button>
        <button className="load-button" onClick={() => input.current?.click()}><FolderOpen size={16} /> LOAD TRACK</button>
        <input ref={input} type="file" accept="audio/*" hidden onChange={e => void load(e.target.files?.[0])} />
      </div>
      <div className="performance-controls">
        <div className="bpm-control"><span>BPM</span><strong>{state.bpm ? state.bpm.toFixed(1) : "--"}</strong><button disabled={!state.bpm || !syncTargetBpm} onClick={() => { if (syncTargetBpm) { const rate = engine.syncBpm(id, syncTargetBpm); if (rate !== null) update({ rate }); } }}>SYNC</button></div>
        <button className="utility-button" disabled={!state.duration} onClick={() => { const cue = engine.setCue(id); update({ cue }); }}>SET CUE <small>{fmt(state.cue)}</small></button>
        <button className={state.looping ? "utility-button utility-active" : "utility-button"} disabled={!state.duration} onClick={() => { const next = !state.looping; engine.setLoop(id, next, 4); update({ looping: next }); }}>4 SEC LOOP {state.looping ? "ON" : "OFF"}</button>
        <label className="tempo-control">PITCH / TEMPO <strong>{state.rate.toFixed(2)}×</strong><input aria-label={`Deck ${id} playback rate`} type="range" min="0.5" max="1.5" step="0.01" value={state.rate} onChange={e => { const v = Number(e.target.value); engine.setRate(id, v); update({ rate: v }); }} /></label>
      </div>
      <div className="deck-controls">
        <label>GAIN <input type="range" min="0" max="1" step="0.01" value={state.gain} onChange={e => { const v = Number(e.target.value); engine.setGain(id, v); update({ gain: v }); }} /></label>
        {(["low", "mid", "high"] as const).map(band => <label key={band}>{band.toUpperCase()} <input type="range" min="-24" max="12" step="1" value={state[band]} onChange={e => { const v = Number(e.target.value); engine.setEq(id, band, v); update({ [band]: v }); }} /></label>)}
      </div>
      <div className="deck-effects">
        <label>FILTER<input type="range" min="0" max="1" step="0.01" value={state.filter} onChange={e => { const value = Number(e.target.value); engine.setFilter(id, value); update({ filter: value }); }} /></label>
        <label>ECHO<input type="range" min="0" max="1" step="0.01" value={state.echo} onChange={e => { const value = Number(e.target.value); engine.setEcho(id, value); update({ echo: value }); }} /></label>
      </div>
    </section>
  );
}

export default function App() {
  const engine = useMemo(() => new DjEngine(), []);
  const [a, setA] = useState(initialDeck);
  const [b, setB] = useState(initialDeck);
  const [c, setC] = useState(initialDeck);
  const [d, setD] = useState(initialDeck);
  const [deckMode, setDeckMode] = useState<2 | 4>(2);
  const toggleDeckMode = () => { if (deckMode === 4) { engine.pause("C"); engine.pause("D"); setC(current => ({ ...current, playing: false })); setD(current => ({ ...current, playing: false })); setDeckMode(2); } else setDeckMode(4); };
  const [cross, setCross] = useState(0);
  const [master, setMaster] = useState(0.8);
  const [muted, setMuted] = useState(false);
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
  const [tab, setTab] = useState("DJ WORKSPACE");
  const [libraryTracks, setLibraryTracks] = useState<LibraryTrack[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [libraryQuery, setLibraryQuery] = useState("");
  const [activePlaylistId, setActivePlaylistId] = useState("");
  const [targetPlaylistId, setTargetPlaylistId] = useState("");
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [importing, setImporting] = useState(false);
  const [libraryError, setLibraryError] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const { skin, setSkin, syncStatus: skinSyncStatus } = useMixWaveSkin(supabase, session?.user.id);
  const [canonicalProfile, setCanonicalProfile] = useState<{ displayName?: string; username?: string; avatarUrl?: string | null } | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [broadcastStatus, setBroadcastStatus] = useState<"idle" | "connecting" | "publishing">("idle");
  const [broadcastRoomTitle, setBroadcastRoomTitle] = useState("");
  const [broadcastError, setBroadcastError] = useState("");
  const broadcastRoomRef = useRef<Room | null>(null);
  const broadcastTrackRef = useRef<LocalTrack | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordingError, setRecordingError] = useState("");
  const broadcastStopInProgressRef = useRef(false);
  const isUnmountingRef = useRef(false);
  const recorderRef = useRef<MixRecorder | null>(null);
  if (!recorderRef.current) recorderRef.current = new MixRecorder(engine, active => {
    setRecording(active);
    if (!active && !broadcastTrackRef.current && !broadcastStopInProgressRef.current && !isUnmountingRef.current) engine.releaseMasterStream();
  }, setRecordingError);
  const embedded = typeof window !== "undefined" && window.parent !== window;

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
      const patch = { name: track.name, duration, playing: false, cue: 0, looping: false, bpm: engine.getBpm(deck) };
      if (deck === "A") setA(current => ({ ...current, ...patch }));
      else if (deck === "B") setB(current => ({ ...current, ...patch }));
      else if (deck === "C") setC(current => ({ ...current, ...patch }));
      else setD(current => ({ ...current, ...patch }));
      setTab("DJ WORKSPACE");
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : "Could not load this track into the deck.");
    }
  };

  const loadDeviceMusicFile = async (file: File, deck: DeckId) => {
    try {
      const duration = await engine.load(deck, file);
      const patch = { name: file.name.replace(/\\.[^.]+$/, ""), duration, playing: false, cue: 0, looping: false, bpm: engine.getBpm(deck) };
      if (deck === "A") setA(current => ({ ...current, ...patch }));
      else if (deck === "B") setB(current => ({ ...current, ...patch }));
      else if (deck === "C") setC(current => ({ ...current, ...patch }));
      else setD(current => ({ ...current, ...patch }));
      setTab("DJ WORKSPACE");
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : "Could not load this device track into the deck.");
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
    try {
      await removeTrack(id);
      await refreshLibrary();
      setLibraryError("");
    } catch (error) { setLibraryError(error instanceof Error ? error.message : "Could not remove track."); }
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

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      if (active) setSession(next);
    });
    void supabase.auth.getSession().then(({ data }) => {
      if (active) setSession(data.session);
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!supabase || !session) {
      if (!embedded) setCanonicalProfile(null);
      return;
    }
    const client = supabase;
    const account = session;
    let active = true;
    const loadCanonicalProfile = async () => {
      const { data, error } = await client
        .from("profiles")
        .select("username,display_name,avatar_url,avatar_path")
        .eq("id", account.user.id)
        .maybeSingle();
      if (!active) return;
      if (error || !data) {
        setCanonicalProfile({
          displayName: String(account.user.user_metadata?.display_name ?? account.user.email ?? "TIKORA user"),
          username: String(account.user.user_metadata?.username ?? ""),
          avatarUrl: null
        });
        return;
      }
      let avatarUrl: string | null = data.avatar_url ?? null;
      if (data.avatar_path) {
        const { data: signed } = await client.storage.from("tikora-media").createSignedUrl(data.avatar_path, 3600);
        if (active && signed?.signedUrl) avatarUrl = signed.signedUrl;
      }
      if (active) setCanonicalProfile({
        displayName: data.display_name || String(account.user.user_metadata?.display_name ?? account.user.email ?? "TIKORA user"),
        username: data.username || String(account.user.user_metadata?.username ?? ""),
        avatarUrl
      });
    };
    void loadCanonicalProfile();
    return () => { active = false; };
  }, [session?.user.id, embedded]);

  useEffect(() => {
    if (!embedded || !supabase) return;
    const receive = (event: MessageEvent) => {
      if (event.origin !== tikoraParentOrigin || event.source !== window.parent) return;
      const message = event.data as { type?: string; session?: { access_token?: string; refresh_token?: string }; profile?: { displayName?: string; username?: string; avatarUrl?: string | null } } | null;
      if (message?.type === "TIKORA_SESSION" && typeof message.session?.access_token === "string" && typeof message.session?.refresh_token === "string") {
        setCanonicalProfile(message.profile ?? null);
        void supabase?.auth.setSession({ access_token: message.session.access_token, refresh_token: message.session.refresh_token })
          .then(({ error }) => { if (error) setAuthError("TIKORA could not securely hand off this session. Reopen MixWave from TIKORA."); });
      } else if (message?.type === "TIKORA_SIGNED_OUT") {
        setCanonicalProfile(null);
        void supabase?.auth.signOut({ scope: "local" });
      }
    };
    window.addEventListener("message", receive);
    window.parent.postMessage({ type: "MIXWAVE_READY" }, tikoraParentOrigin);
    return () => window.removeEventListener("message", receive);
  }, [embedded]);

  const submitSignIn = async () => {
    if (!supabase) { setAuthError("TIKORA account sign-in is not configured on this deployment."); return; }
    setAuthBusy(true);
    setAuthError("");
    const { error } = await supabase.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword });
    setAuthBusy(false);
    if (error) setAuthError(error.message);
    else { setAuthOpen(false); setAuthPassword(""); }
  };

  const signOut = async () => {
    if (broadcastRoomRef.current) await stopStandaloneBroadcast();
    if (embedded) {
      window.parent.postMessage({ type: "MIXWAVE_SIGN_OUT_REQUEST" }, tikoraParentOrigin);
      return;
    }
    if (supabase) await supabase.auth.signOut({ scope: "local" });
    setCanonicalProfile(null);
  };
  const startStandaloneBroadcast = async () => {
    if (!supabase || !session) { setBroadcastError("Sign in with your TIKORA account before publishing a MixWave broadcast."); return; }
    if (broadcastRoomRef.current) return;
    setBroadcastStatus("connecting");
    setBroadcastError("");
    try {
      const { data: liveRoomRecord, error: roomLookupError } = await supabase
        .from("live_rooms")
        .select("id,room_name,title")
        .eq("host_id", session.user.id)
        .eq("status", "live")
        .maybeSingle();
      if (roomLookupError) throw roomLookupError;
      if (!liveRoomRecord) throw new Error("No active TIKORA LIVE room was found for this account. Start your LIVE in TIKORA first, then return here to publish the MixWave master mix.");
      const { data: tokenData, error: tokenError } = await supabase.functions.invoke("livekit-token", {
        body: { roomName: liveRoomRecord.room_name, canPublish: true, connectionId: crypto.randomUUID() },
      });
      if (tokenError) throw tokenError;
      if (!tokenData?.url || !tokenData?.token) throw new Error("TIKORA did not return a valid LiveKit publisher token.");
      const room = new Room({ adaptiveStream: true, dynacast: true, disconnectOnPageLeave: false });
      try {
        await room.connect(tokenData.url, tokenData.token);
        broadcastRoomRef.current = room;
        room.on(RoomEvent.Disconnected, () => {
          if (broadcastRoomRef.current !== room) return;
          broadcastRoomRef.current = null;
          broadcastTrackRef.current = null;
          engine.releaseMasterStream();
          setBroadcastStatus("idle");
          setBroadcastError("The TIKORA LIVE connection ended. Reconnect to publish the MixWave master mix again.");
        });
        await engine.ensureReady();
        const stream = engine.getMasterStream();
        const audioTrack = stream.getAudioTracks()[0];
        if (!audioTrack) throw new Error("The MixWave master output did not provide an audio track.");
        const publication = await room.localParticipant.publishTrack(audioTrack, { source: Track.Source.Microphone, name: "MixWave Master Mix" });
        if (!publication.track) throw new Error("LiveKit did not return a published MixWave audio track.");
        broadcastTrackRef.current = publication.track;
        if (room.state !== "connected") throw new Error("The TIKORA LIVE connection ended before the MixWave master mix finished publishing.");
        setBroadcastRoomTitle(liveRoomRecord.title || "TIKORA LIVE");
        setBroadcastStatus("publishing");
      } catch (error) {
        const track = broadcastTrackRef.current;
        broadcastRoomRef.current = null;
        broadcastTrackRef.current = null;
        if (track) await room.localParticipant.unpublishTrack(track, true).catch(() => undefined);
        await room.disconnect().catch(() => undefined);
        if (!recorderRef.current?.active) engine.releaseMasterStream();
        throw error;
      }
    } catch (error) {
      setBroadcastError(error instanceof Error ? error.message : "MixWave could not connect to the TIKORA LIVE room.");
      setBroadcastStatus("idle");
    }
  };
  const stopStandaloneBroadcast = async () => {
    broadcastStopInProgressRef.current = true;
    const room = broadcastRoomRef.current;
    const track = broadcastTrackRef.current;
    broadcastRoomRef.current = null;
    broadcastTrackRef.current = null;
    try {
      if (room && track) await room.localParticipant.unpublishTrack(track, true);
    } catch (error) {
      setBroadcastError(error instanceof Error ? error.message : "MixWave could not unpublish its master audio track cleanly.");
    } finally {
      await room?.disconnect().catch(() => undefined);
      broadcastStopInProgressRef.current = false;
      if (!recorderRef.current?.active) engine.releaseMasterStream();
      setBroadcastStatus("idle");
      setBroadcastRoomTitle("");
    }
  };
  const startMixRecording = async () => {
    setRecordingError("");
    try { await recorderRef.current?.start(); }
    catch (error) { if (!broadcastTrackRef.current) engine.releaseMasterStream(); setRecordingError(error instanceof Error ? error.message : "MixWave could not start local recording."); }
  };
  const stopMixRecording = () => {
    void recorderRef.current?.stop().catch(error => setRecordingError(error instanceof Error ? error.message : "MixWave could not finish the recording."));
  };
  useEffect(() => () => {
    isUnmountingRef.current = true;
    const room = broadcastRoomRef.current;
    const track = broadcastTrackRef.current;
    broadcastRoomRef.current = null;
    broadcastTrackRef.current = null;
    const stopRecording = recorderRef.current?.stop() ?? Promise.resolve();
    const disconnect = room && track
      ? room.localParticipant.unpublishTrack(track, true).catch(() => undefined).finally(() => room.disconnect())
      : room ? room.disconnect() : Promise.resolve();
    void Promise.all([stopRecording, disconnect]).finally(() => engine.releaseMasterStream());
    engine.stop("A"); engine.stop("B"); engine.stop("C"); engine.stop("D"); engine.stopAllSamplerPads();
  }, [engine]);
  return (
    <main className="app-shell" data-skin={skin}>
      <header className="topbar">
        <a className="brand" href="#" aria-label="MixWave home"><span className="brand-mark"><Waves size={22} /></span><span>mix<span>wave</span><small>DJ PERFORMANCE STUDIO</small></span></a>
        <nav className="top-nav">{["DJ WORKSPACE", "MUSIC LIBRARY", "SAMPLER", "LIBRARY CENTER", "CHAT"].map(item => <button key={item} className={tab === item ? "nav-active" : ""} onClick={() => setTab(item)}>{item}</button>)}</nav>
        <div className="top-actions"><span className="connection"><i /> LOCAL ENGINE</span><button className="round-button" aria-label="Settings" onClick={() => setTab("SETTINGS")}><Settings2 size={18} /></button>{session ? <button className="account-chip" onClick={() => void signOut()} title="Sign out of MixWave">{canonicalProfile?.avatarUrl ? <img src={canonicalProfile.avatarUrl} alt="" /> : <span className="avatar">MW</span>}<span>{canonicalProfile?.displayName || session.user.user_metadata?.display_name || session.user.email || "TIKORA account"}</span><LogOut size={14} /></button> : embedded ? <span className="account-connecting">TIKORA SESSION</span> : <button className="sign-in-button" onClick={() => { setAuthOpen(true); setAuthError(""); }}><LogIn size={15} /> SIGN IN</button>}</div>
      </header>
      <div className="workspace">
        <aside className="sidebar">
          <div className="side-label">WORKSPACES</div>
          {([["DJ WORKSPACE", Disc3], ["MUSIC LIBRARY", Library], ["SAMPLER", AudioLines], ["LIBRARY CENTER", AudioLines], ["BROADCAST", Radio], ["AUDIO DEVICES", Headphones], ["CHAT", AudioLines]] as const).map(([label, Icon]) => <button key={label as string} className={tab === label ? "side-active" : ""} onClick={() => setTab(label as string)}><Icon size={17} />{label as string}</button>)}
          <div className="side-bottom"><div className="side-label">SYSTEM STATUS</div><p><Activity size={14} /> Audio engine ready on interaction</p><p><Mic2 size={14} /> Microphone not connected</p></div>
        </aside>
        <section className="main-stage">
          <div className="page-heading"><div><div className="eyebrow">MIXWAVE / PERFORMANCE</div><h1>{tab === "DJ WORKSPACE" ? "DJ Workspace" : tab.charAt(0) + tab.slice(1).toLowerCase()}</h1><p>Your sound. Your stage. Your mix.</p></div><div className="page-heading-actions">{tab === "DJ WORKSPACE" && <button className="deck-mode-toggle" onClick={toggleDeckMode}>{deckMode} DECK MODE</button>}<div className="session-chip"><span /> STANDALONE SESSION</div></div></div>
          {tab === "DJ WORKSPACE" ? <>
            <div className={deckMode === 4 ? "deck-grid deck-grid-four" : "deck-grid"}>
              <Deck id="A" state={a} engine={engine} onChange={setA} syncTargetBpm={b.bpm ?? c.bpm ?? d.bpm} />
              <Deck id="B" state={b} engine={engine} onChange={setB} syncTargetBpm={a.bpm ?? c.bpm ?? d.bpm} />
              {deckMode === 4 && <>
                <Deck id="C" state={c} engine={engine} onChange={setC} syncTargetBpm={a.bpm ?? b.bpm ?? d.bpm} />
                <Deck id="D" state={d} engine={engine} onChange={setD} syncTargetBpm={a.bpm ?? b.bpm ?? c.bpm} />
              </>}
            </div>
            <section className="mixer">
              <div className="mixer-heading"><div><SlidersHorizontal size={17} /><strong>MASTER MIXER</strong></div><span>{deckMode === 4 ? "4-DECK GROUP MIX" : "2-CHANNEL"}</span></div>
              <div className="mixer-main">
                <div className="channel"><span>{deckMode === 4 ? "DECK A / C" : "DECK A"}</span><div className="meter"><i style={{ height: a.playing || (deckMode === 4 && c.playing) ? "72%" : "8%" }} /></div><strong>{Math.round((a.gain + (deckMode === 4 ? c.gain : 0)) / (deckMode === 4 ? 2 : 1) * 100)}%</strong></div>
                <div className="cross-control"><label htmlFor="crossfader">CROSSFADER</label><input id="crossfader" type="range" min="-1" max="1" step="0.01" value={cross} onChange={e => { const v = Number(e.target.value); setCross(v); engine.setCrossfader(v); }} /><div className="cross-labels"><span>{deckMode === 4 ? "A / C" : "A"}</span><span>CENTER</span><span>{deckMode === 4 ? "B / D" : "B"}</span></div></div>
                <div className="channel"><span>{deckMode === 4 ? "DECK B / D" : "DECK B"}</span><div className="meter"><i style={{ height: b.playing || (deckMode === 4 && d.playing) ? "64%" : "8%" }} /></div><strong>{Math.round((b.gain + (deckMode === 4 ? d.gain : 0)) / (deckMode === 4 ? 2 : 1) * 100)}%</strong></div>
                <div className="master-control"><label>MASTER</label><button className="mute-button" onClick={() => { const next = !muted; setMuted(next); engine.setMaster(next ? 0 : master); }}>{muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button><input aria-label="Master volume" type="range" min="0" max="1" step="0.01" value={master} onChange={e => { const v = Number(e.target.value); setMaster(v); if (!muted) engine.setMaster(v); }} /></div>
              </div>
            </section>
            <div className="lower-grid"><div className="feature-card"><div className="feature-icon"><Music2 /></div><div><strong>LOCAL MUSIC</strong><p>Load audio directly from your device. Your files stay local.</p></div></div><div className="feature-card"><div className="feature-icon"><Headphones /></div><div><strong>HEADPHONE CUEING</strong><p>Dedicated cue output requires a supported multi-output audio device.</p></div></div><div className="feature-card"><div className="feature-icon"><Radio /></div><div><strong>LIVE BROADCAST</strong><p>Publish the processed MixWave master mix to an authorized TIKORA LIVE room.</p></div></div></div>
          </> : tab === "BROADCAST" ? <section className="broadcast-panel"><div className="eyebrow">MIXWAVE / TIKORA LIVE</div><h2>Broadcast your master mix</h2><p>Connect MixWave\u2019s post-mixer audio to a LIVE room you host in TIKORA. Your music files remain local; only the processed live audio is published.</p><div className="broadcast-status"><span className={broadcastStatus === "publishing" ? "broadcast-dot broadcast-dot-live" : "broadcast-dot"} />{broadcastStatus === "publishing" ? `PUBLISHING TO ${broadcastRoomTitle}` : broadcastStatus === "connecting" ? "CONNECTING TO TIKORA LIVE…" : "NO MIXWAVE AUDIO PUBLISHED"}</div>{broadcastError ? <div className="auth-error" role="alert">{broadcastError}</div> : null}<div className="broadcast-record"><div><strong>{recording ? "LOCAL RECORDING ACTIVE" : "LOCAL RECORDING STOPPED"}</strong><span>Save the processed master mix directly to this device.</span></div><button onClick={() => recording ? stopMixRecording() : void startMixRecording()}>{recording ? "STOP & EXPORT MIX" : "RECORD MIX LOCALLY"}</button></div>{recordingError ? <div className="auth-error" role="alert">{recordingError}</div> : null}{broadcastStatus === "publishing" ? <button className="broadcast-stop" onClick={() => void stopStandaloneBroadcast()}>STOP MIXWAVE BROADCAST</button> : <button className="broadcast-start" disabled={broadcastStatus === "connecting" || !session} onClick={() => void startStandaloneBroadcast()}>{broadcastStatus === "connecting" ? "CONNECTING…" : "CONNECT TO MY TIKORA LIVE"}</button>}<div className="broadcast-note"><strong>Secure publishing</strong><span>TIKORA issues a short-lived publisher token after checking the active room and your account permissions.</span><span>This standalone workflow currently publishes to an active room hosted by the signed-in account. Co-host and guest publishing is handled by the embedded TIKORA workspace.</span><span>Stop the broadcast or close MixWave to unpublish and release the capture track.</span></div></section> : tab === "CHAT" ? session && supabase ? <Suspense fallback={<div className="coming-panel" role="status">Loading MixWave Chat…</div>}><MixWaveChat supabase={supabase} userId={session.user.id} displayName={canonicalProfile?.displayName} /></Suspense> : <div className="coming-panel"><h2>MixWave Chat</h2><p>Sign in with your TIKORA account to access private messages.</p></div> : tab === "AUDIO DEVICES" ? <AudioDevicesPanel engine={engine} onMidiAction={handleMidiAction} /> : tab === "SAMPLER" ? <SamplerPanel engine={engine} /> : tab === "LIBRARY CENTER" ? <LibraryCenterPanel engine={engine} deckMode={deckMode} onPresetApplied={(deck, preset) => { const patch = { filter: preset.filter, echo: preset.echo }; if (deck === "A") setA(current => ({ ...current, ...patch })); else if (deck === "B") setB(current => ({ ...current, ...patch })); else if (deck === "C") setC(current => ({ ...current, ...patch })); else setD(current => ({ ...current, ...patch })); }} /> : tab === "SETTINGS" ? <SettingsPanel deckMode={deckMode} onToggleDeckMode={toggleDeckMode} master={master} onMasterChange={value => { setMaster(value); if (!muted) engine.setMaster(value); }} muted={muted} onMutedChange={() => { const next = !muted; setMuted(next); engine.setMaster(next ? 0 : master); }} sampleRate={engine.getSampleRate()} onOpenLibrary={() => setTab("MUSIC LIBRARY")} skin={skin} onSkinChange={setSkin} skinSyncStatus={skinSyncStatus} /> : tab === "MUSIC LIBRARY" ? <MusicLibraryPanel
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
          /> : <div className="coming-panel"><div className="coming-icon"><Waves size={28} /></div><h2>{tab}</h2><p>This workspace is reserved in the MixWave architecture. It will be connected to its dedicated service as that module is implemented.</p><span>FOUNDATION IN PROGRESS</span></div>}
        </section>
      </div>
      {authOpen && !embedded && <div className="auth-backdrop" role="presentation" onClick={() => setAuthOpen(false)}><section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title" onClick={event => event.stopPropagation()}><button className="auth-close" onClick={() => setAuthOpen(false)} aria-label="Close sign-in">×</button><div className="eyebrow">ONE TIKORA ACCOUNT</div><h2 id="auth-title">Sign in to MixWave</h2><p>Use your existing TIKORA account. Your music files remain on this device.</p><label>Email<input type="email" autoComplete="username" value={authEmail} onChange={event => setAuthEmail(event.target.value)} /></label><label>Password<input type="password" autoComplete="current-password" value={authPassword} onChange={event => setAuthPassword(event.target.value)} /></label>{authError && <div className="auth-error" role="alert">{authError}</div>}<button className="sign-in-submit" disabled={authBusy || !authEmail.trim() || !authPassword} onClick={() => void submitSignIn()}>{authBusy ? "SIGNING IN…" : "SIGN IN"}</button></section></div>}
      <footer className="footer"><span>MIXWAVE © 2026</span><span>LOCAL PLAYBACK FOUNDATION <b>•</b> CLOUD SERVICES NOT CONNECTED</span><span>BUILD 0.1.0</span></footer>
    </main>
  );
}
