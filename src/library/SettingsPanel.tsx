import { MIXWAVE_SKINS, type MixWaveSkin } from "../settings/skins";

type Props = {
  skin: MixWaveSkin;
  onSkinChange: (skin: MixWaveSkin) => void;
  skinSyncStatus: "local" | "syncing" | "synced" | "error";
  deckMode: 2 | 4;
  onToggleDeckMode: () => void;
  master: number;
  onMasterChange: (value: number) => void;
  muted: boolean;
  onMutedChange: () => void;
  sampleRate: number | null;
  onOpenLibrary: () => void;
};

export default function SettingsPanel({ deckMode, onToggleDeckMode, master, onMasterChange, muted, onMutedChange, sampleRate, onOpenLibrary, skin, onSkinChange, skinSyncStatus }: Props) {
  return (
    <section className="settings-view">
      <div className="settings-heading"><div><span className="eyebrow">MIXWAVE / SYSTEM</span><h2>Settings</h2><p>Configure your local performance workspace.</p></div><span className="settings-local"><i /> LOCAL-FIRST</span></div>
      <div className="settings-grid">
        <article className="settings-card">
          <div className="settings-card-icon">♫</div><h3>Audio output</h3><p>Browser audio engine. Separate low-latency multi-channel cue buses require a native desktop audio engine.</p>
          <div className="settings-readout"><span>ENGINE SAMPLE RATE</span><strong>{sampleRate ? `${(sampleRate / 1000).toFixed(1)} kHz` : "NOT INITIALIZED"}</strong></div>
          <label className="settings-slider">MASTER OUTPUT <strong>{muted ? "MUTED" : `${Math.round(master * 100)}%`}</strong><input type="range" min="0" max="1" step=".01" value={master} onChange={event => onMasterChange(Number(event.target.value))} /></label>
          <button className="settings-secondary" onClick={onMutedChange}>{muted ? "UNMUTE MASTER" : "MUTE MASTER"}</button>
        </article>
        <article className="settings-card">
          <div className="settings-card-icon">▤</div><h3>Deck layout</h3><p>Choose the number of visible decks. In four-deck mode, A/C and B/D share the left and right crossfader groups.</p>
          <div className="settings-readout"><span>ACTIVE LAYOUT</span><strong>{deckMode} DECKS</strong></div>
          <button className="settings-primary" onClick={onToggleDeckMode}>SWITCH TO {deckMode === 2 ? "FOUR" : "TWO"} DECKS</button>
        </article>
        <article className="settings-card">
          <div className="settings-card-icon">♫</div><h3>Local music library</h3><p>Imported audio and manual playlists are stored in this browser's IndexedDB. Audio files are not uploaded.</p>
          <button className="settings-primary" onClick={onOpenLibrary}>OPEN MUSIC LIBRARY</button>
        </article>
        <article className="settings-card">
          <div className="settings-card-icon">◈</div><h3>Account & privacy</h3><p>Standalone sign-in uses the existing TIKORA Supabase identity provider. Browser sessions and local libraries remain origin-scoped.</p>
          <div className="settings-readout"><span>DATA STORAGE</span><strong>LOCAL BROWSER + TIKORA AUTH</strong></div>
        </article>
        <article className="settings-card settings-skin-card">
          <div className="settings-card-icon">◈</div><h3>Skin library</h3><p>Choose a built-in performance skin. Your preference is cached locally and synchronized through your existing TIKORA account when available.</p><div className="settings-skin-sync" role="status">{skinSyncStatus === "synced" ? "SYNCED TO TIKORA ACCOUNT" : skinSyncStatus === "syncing" ? "SYNCING ACCOUNT PREFERENCE…" : skinSyncStatus === "error" ? "ACCOUNT SYNC UNAVAILABLE · SAVED LOCALLY" : "SAVED LOCALLY"}</div>
          <div className="settings-skin-options">
            {MIXWAVE_SKINS.map(option => <button key={option.id} className={skin === option.id ? "settings-skin-active" : ""} aria-pressed={skin === option.id} onClick={() => onSkinChange(option.id)}><span className={`settings-skin-swatch settings-skin-${option.id}`} /><strong>{option.label}</strong><small>{option.description}</small></button>)}
          </div>
        </article>
      </div>
    </section>
  );
}
