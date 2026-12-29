import { useState } from "react";
import "./fx-library.css";
import type { DjEngine, DeckId } from "../audio/DjEngine";

type Preset = { id: string; name: string; description: string; filter: number; echo: number; character: string };
const presets: Preset[] = [
  { id: "clean-cut", name: "Clean Cut", description: "Open filter with no delay for clear transitions and precise blends.", filter: 1, echo: 0, character: "TRANSPARENT" },
  { id: "warm-blend", name: "Warm Blend", description: "Soft low-pass warmth with a subtle echo tail.", filter: .72, echo: .12, character: "WARM" },
  { id: "low-pass-sweep", name: "Low-Pass Sweep", description: "A focused low-pass sweep for controlled breakdowns and builds.", filter: .22, echo: .08, character: "SWEEP" },
  { id: "echo-lift", name: "Echo Lift", description: "Bright filter with a pronounced delay send for transitions.", filter: .92, echo: .78, character: "TRANSITION" },
  { id: "deep-space", name: "Deep Space", description: "Darker filter and a longer-feeling echo texture.", filter: .55, echo: .5, character: "ATMOSPHERIC" }
];

export default function LibraryCenterPanel({ engine, deckMode, onPresetApplied }: {
  engine: DjEngine;
  deckMode: 2 | 4;
  onPresetApplied: (deck: DeckId, preset: Preset) => void;
}) {
  const [targetDeck, setTargetDeck] = useState<DeckId>("A");
  return (
    <section className="fx-library-view">
      <div className="fx-library-heading"><div><span className="eyebrow">LIBRARY CENTER / ORIGINAL MIXWAVE</span><h2>Effect Presets</h2><p>Apply original MixWave filter and echo combinations to any active deck.</p></div><span className="fx-library-count">5 BUILT-IN PRESETS</span></div>
      <div className="fx-target"><label htmlFor="fx-target-deck">TARGET DECK</label><select id="fx-target-deck" value={targetDeck} onChange={event => setTargetDeck(event.target.value as DeckId)}>{(["A", "B", ...(deckMode === 4 ? ["C", "D"] : [])] as DeckId[]).map(deck => <option key={deck} value={deck}>DECK {deck}</option>)}</select></div>
      <div className="fx-preset-grid">
        {presets.map(preset => <article className="fx-preset-card" key={preset.id}>
          <div className="fx-preset-top"><span>{preset.character}</span><span>MW / FX</span></div>
          <div className="fx-preset-visual"><i style={{ width: `${preset.filter * 100}%` }} /><b style={{ width: `${preset.echo * 100}%` }} /></div>
          <h3>{preset.name}</h3><p>{preset.description}</p>
          <div className="fx-preset-values"><span>FILTER <strong>{Math.round(preset.filter * 100)}%</strong></span><span>ECHO <strong>{Math.round(preset.echo * 100)}%</strong></span></div>
          <button onClick={() => { engine.setFilter(targetDeck, preset.filter); engine.setEcho(targetDeck, preset.echo); onPresetApplied(targetDeck, preset); }}>APPLY TO DECK {targetDeck}</button>
        </article>)}
      </div>
      <p className="fx-library-note">These are original MixWave presets. Third-party plug-ins and installable extensions remain subject to compatibility, provenance and licensing review.</p>
    </section>
  );
}
