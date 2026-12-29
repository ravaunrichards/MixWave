import { useEffect, useRef, useState } from "react";
import type { DjEngine } from "../audio/DjEngine";

type PadState = { name: string; duration: number; loaded: boolean; playing: boolean; volume: number };
const emptyPad = (): PadState => ({ name: "Empty sampler pad", duration: 0, loaded: false, playing: false, volume: .8 });
const formatTime = (seconds: number) => {
  const value = Math.max(0, Math.floor(seconds || 0));
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
};

export default function SamplerPanel({ engine }: { engine: DjEngine }) {
  const [pads, setPads] = useState<PadState[]>(() => Array.from({ length: 4 }, emptyPad));
  const inputs = useRef<Array<HTMLInputElement | null>>([]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      setPads(current => current.map((pad, index) => ({ ...pad, playing: engine.isSamplerPlaying(index) })));
    }, 180);
    return () => window.clearInterval(timer);
  }, [engine]);
  const load = async (index: number, file?: File) => {
    if (!file) return;
    try {
      const duration = await engine.loadSamplerPad(index, file);
      setPads(current => current.map((pad, i) => i === index ? { ...pad, name: file.name.replace(/\.[^.]+$/, ""), duration, loaded: true, playing: false } : pad));
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Could not load this sampler sound.");
    }
    if (inputs.current[index]) inputs.current[index]!.value = "";
  };
  const toggle = async (index: number) => {
    await engine.ensureReady();
    if (engine.isSamplerPlaying(index)) engine.stopSamplerPad(index);
    else engine.playSamplerPad(index);
    setPads(current => current.map((pad, i) => i === index ? { ...pad, playing: !engine.isSamplerPlaying(index) } : pad));
  };
  const stop = (index: number) => {
    engine.stopSamplerPad(index);
    setPads(current => current.map((pad, i) => i === index ? { ...pad, playing: false } : pad));
  };
  return (
    <section className="sampler-view">
      <div className="sampler-heading"><div><span className="eyebrow">PERFORMANCE TOOLS</span><h2>Sampler</h2><p>Load one-shots, drops, loops and sound effects into four instant trigger pads.</p></div><span className="sampler-count">4 PADS</span></div>
      <div className="sampler-grid">
        {pads.map((pad, index) => <article className={pad.playing ? "sampler-pad sampler-playing" : "sampler-pad"} key={index}>
          <div className="sampler-pad-top"><span>PAD {index + 1}</span><span>{pad.loaded ? formatTime(pad.duration) : "EMPTY"}</span></div>
          <div className="sampler-pad-center"><span>{pad.playing ? "♫" : "♪"}</span><strong>{pad.name}</strong></div>
          <div className="sampler-pad-actions">
            <button disabled={!pad.loaded} onClick={() => void toggle(index)}>{pad.playing ? "PAUSE" : "TRIGGER"}</button>
            <button disabled={!pad.loaded} onClick={() => stop(index)}>STOP</button>
            <button onClick={() => inputs.current[index]?.click()}>LOAD</button>
            <input ref={node => { inputs.current[index] = node; }} hidden type="file" accept="audio/*,.flac,.aiff,.aif" onChange={event => void load(index, event.target.files?.[0])} />
          </div>
          <label className="sampler-volume">PAD VOLUME <input type="range" min="0" max="1" step=".01" value={pad.volume} onChange={event => { const volume = Number(event.target.value); engine.setSamplerVolume(index, volume); setPads(current => current.map((item, i) => i === index ? { ...item, volume } : item)); }} /></label>
        </article>)}
      </div>
      <p className="sampler-note">Sampler audio is mixed into the master output. Pad sounds remain local to this browser session unless separately saved in your local music library.</p>
    </section>
  );
}
