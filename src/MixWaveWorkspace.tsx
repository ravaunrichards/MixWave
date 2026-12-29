import { useEffect, useMemo, useRef, useState } from "react";
import { Disc3, FolderOpen, Pause, Play, SlidersHorizontal, Volume2, VolumeX, Waves } from "lucide-react";
import { DjEngine, type DeckId } from "./audio/DjEngine";
import "./embedded.css";

type DeckState = {
  name: string; duration: number; playing: boolean; gain: number;
  low: number; mid: number; high: number; rate: number; cue: number; looping: boolean;
};
type Profile = { displayName?: string; username?: string; avatarUrl?: string | null };
type Props = { profile?: Profile; onClose?: () => void; showHeader?: boolean };

const initialDeck = (): DeckState => ({
  name: "Load a track to begin", duration: 0, playing: false, gain: 0.85,
  low: 0, mid: 0, high: 0, rate: 1, cue: 0, looping: false
});
const time = (value: number) => {
  const seconds = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
};

function PerformanceDeck({ id, state, engine, onChange }: {
  id: DeckId; state: DeckState; engine: DjEngine; onChange: (next: DeckState) => void;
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
      update({ name: file.name.replace(/\.[^.]+$/, ""), duration, playing: false, cue: 0, looping: false });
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
        <div className="mw-record"><div><Disc3 size={28} /></div></div>
        <div className="mw-track-info"><h3 title={state.name}>{state.name}</h3><small>{state.duration ? "LOCAL AUDIO" : "NO TRACK LOADED"}</small><strong>{time(position)} <span>/ {time(state.duration)}</span></strong></div>
      </div>
      <div className="mw-wave" aria-label={`Deck ${id} waveform`}>
        <div className="mw-wave-progress" style={{ width: state.duration ? `${Math.min(100, position / state.duration * 100)}%` : "0%" }} />
        {Array.from({ length: 84 }, (_, i) => <i key={i} style={{ height: `${18 + Math.abs(Math.sin(i * 12.9898 + (id === "A" ? 0 : 2.4)) * Math.cos(i * .43)) * 78}%` }} />)}
      </div>
      <input className="mw-range mw-seek" aria-label={`Seek deck ${id}`} type="range" min="0" max={Math.max(.1, state.duration)} step=".1" value={Math.min(position, state.duration || 0)} onChange={e => { const value = Number(e.target.value); engine.seek(id, value); setPosition(value); }} />
      <div className="mw-transport">
        <button className="mw-utility" disabled={!state.duration} onClick={() => { const cue = engine.returnToCue(id); setPosition(cue); }}>CUE</button>
        <button className="mw-play" disabled={!state.duration} onClick={() => void toggle()}>{state.playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}</button>
        <button className="mw-utility" disabled={!state.duration} onClick={() => { engine.stop(id); setPosition(0); update({ playing: false, looping: false }); }}>STOP</button>
        <button className="mw-load" onClick={() => fileInput.current?.click()}><FolderOpen size={15} /> LOAD TRACK</button>
        <input ref={fileInput} type="file" accept="audio/*" hidden onChange={e => void load(e.target.files?.[0])} />
      </div>
      <div className="mw-performance">
        <button className="mw-utility" disabled={!state.duration} onClick={() => update({ cue: engine.setCue(id) })}>SET CUE <small>{time(state.cue)}</small></button>
        <button className={state.looping ? "mw-utility mw-active" : "mw-utility"} disabled={!state.duration} onClick={() => { const next = !state.looping; engine.setLoop(id, next, 4); update({ looping: next }); }}>4 SEC LOOP {state.looping ? "ON" : "OFF"}</button>
        <label className="mw-tempo">PITCH / TEMPO <b>{state.rate.toFixed(2)}×</b><input className="mw-range" type="range" min=".5" max="1.5" step=".01" value={state.rate} onChange={e => { const value = Number(e.target.value); engine.setRate(id, value); update({ rate: value }); }} /></label>
      </div>
      <div className="mw-eq">
        <label>GAIN<input className="mw-range" type="range" min="0" max="1" step=".01" value={state.gain} onChange={e => { const value = Number(e.target.value); engine.setGain(id, value); update({ gain: value }); }} /></label>
        {(["low", "mid", "high"] as const).map(band => <label key={band}>{band.toUpperCase()}<input className="mw-range" type="range" min="-24" max="12" step="1" value={state[band]} onChange={e => { const value = Number(e.target.value); engine.setEq(id, band, value); update({ [band]: value }); }} /></label>)}
      </div>
    </section>
  );
}

export default function MixWaveWorkspace({ profile, onClose, showHeader = true }: Props) {
  const engine = useMemo(() => new DjEngine(), []);
  const [a, setA] = useState(initialDeck);
  const [b, setB] = useState(initialDeck);
  const [cross, setCross] = useState(0);
  const [master, setMaster] = useState(.8);
  const [muted, setMuted] = useState(false);
  useEffect(() => () => { engine.stop("A"); engine.stop("B"); }, [engine]);
  return (
    <main className="mixwave-embedded-workspace">
      {showHeader && <header className="mw-workspace-header"><div className="mw-brand"><span><Waves size={20} /></span><strong>mix<span>wave</span><small>DJ PERFORMANCE STUDIO</small></strong></div><div className="mw-profile">{profile?.avatarUrl ? <img src={profile.avatarUrl} alt="" /> : null}<span>{profile?.displayName || profile?.username || "TIKORA DJ"}</span></div>{onClose && <button onClick={onClose}>BACK TO TIKORA</button>}</header>}
      <div className="mw-workspace-body">
        <div className="mw-workspace-title"><div><small>MIXWAVE / PERFORMANCE</small><h1>DJ Workspace</h1><p>Your sound. Your stage. Your mix.</p></div><span>LOCAL AUDIO ENGINE</span></div>
        <div className="mw-deck-grid">
          <PerformanceDeck id="A" state={a} engine={engine} onChange={setA} />
          <PerformanceDeck id="B" state={b} engine={engine} onChange={setB} />
        </div>
        <section className="mw-mixer">
          <div className="mw-mixer-heading"><span><SlidersHorizontal size={16} /> MASTER MIXER</span><small>2 CHANNEL</small></div>
          <div className="mw-mixer-controls">
            <div className="mw-channel"><span>DECK A</span><strong>{Math.round(a.gain * 100)}%</strong><i><b style={{ height: a.playing ? "72%" : "8%" }} /></i></div>
            <label className="mw-cross">CROSSFADER<input className="mw-range" type="range" min="-1" max="1" step=".01" value={cross} onChange={e => { const value = Number(e.target.value); setCross(value); engine.setCrossfader(value); }} /><span><small>A</small><small>CENTER</small><small>B</small></span></label>
            <div className="mw-channel"><span>DECK B</span><strong>{Math.round(b.gain * 100)}%</strong><i><b style={{ height: b.playing ? "68%" : "8%" }} /></i></div>
            <label className="mw-master">MASTER <button onClick={() => { const next = !muted; setMuted(next); engine.setMaster(next ? 0 : master); }}>{muted ? <VolumeX size={15} /> : <Volume2 size={15} />}</button><input className="mw-range" type="range" min="0" max="1" step=".01" value={master} onChange={e => { const value = Number(e.target.value); setMaster(value); if (!muted) engine.setMaster(value); }} /></label>
          </div>
        </section>
        <div className="mw-workspace-foot"><span>LOCAL-FIRST PLAYBACK</span><span>Cloud services remain separate from the audio engine.</span></div>
      </div>
    </main>
  );
}
