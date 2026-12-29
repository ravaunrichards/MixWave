import { clamp, equalPowerCrossfade, loopedPosition } from "./dsp";\n\nexport type DeckId = "A" | "B";

type DeckNodes = {
  source: AudioBufferSourceNode | null;
  gain: GainNode;
  low: BiquadFilterNode;
  mid: BiquadFilterNode;
  high: BiquadFilterNode;
  buffer: AudioBuffer | null;
  startedAt: number;
  offset: number;
  playing: boolean;
};

export class DjEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private crossA: GainNode | null = null;
  private crossB: GainNode | null = null;
  private decks: Record<DeckId, DeckNodes> | null = null;

  async ensureReady(): Promise<void> {
    if (!this.context) {
      const context = new AudioContext({ latencyHint: "interactive" });
      const master = context.createGain();
      const crossA = context.createGain();
      const crossB = context.createGain();
      const makeDeck = (): DeckNodes => {
        const gain = context.createGain();
        const low = context.createBiquadFilter();
        const mid = context.createBiquadFilter();
        const high = context.createBiquadFilter();
        low.type = "lowshelf";
        low.frequency.value = 180;
        mid.type = "peaking";
        mid.frequency.value = 1000;
        mid.Q.value = 0.8;
        high.type = "highshelf";
        high.frequency.value = 6500;
        low.connect(mid).connect(high).connect(gain);
        return { source: null, gain, low, mid, high, buffer: null, startedAt: 0, offset: 0, playing: false, rate: 1, cue: 0, loop: null };
      };
      master.gain.value = 0.8;
      this.context = context;
      this.master = master;
      this.crossA = crossA;
      this.crossB = crossB;
      this.decks = { A: makeDeck(), B: makeDeck() };
      this.decks.A.gain.gain.value = 0.85;
      this.decks.B.gain.gain.value = 0.85;
      this.decks.A.gain.connect(crossA).connect(master);
      this.decks.B.gain.connect(crossB).connect(master);
      master.connect(context.destination);
      this.setCrossfader(0);
    }
    if (this.context.state !== "running") await this.context.resume();
  }

  async load(id: DeckId, file: File): Promise<number> {
    await this.ensureReady();
    const data = await file.arrayBuffer();
    const buffer = await this.context!.decodeAudioData(data);
    this.stop(id);
    const deck = this.getDeck(id);
    deck.buffer = buffer;
    deck.offset = 0;
    return buffer.duration;
  }

  play(id: DeckId): void {
    const deck = this.getDeck(id);
    if (!this.context || !deck.buffer || deck.playing) return;
    const source = this.context.createBufferSource();
    source.buffer = deck.buffer;
    source.connect(deck.low);
    source.onended = () => {
      if (deck.source === source) {
        deck.source = null;
        deck.playing = false;
        deck.offset = 0;
      }
    };
    deck.source = source;
    deck.startedAt = this.context.currentTime;
    deck.playing = true;
    source.start(0, Math.min(deck.offset, Math.max(0, deck.buffer.duration - 0.01)));
  }

  pause(id: DeckId): void {
    const deck = this.getDeck(id);
    if (!this.context || !deck.playing) return;
    deck.offset = this.position(id);
    if (deck.source) deck.source.onended = null;
    deck.source?.stop();
    deck.source = null;
    deck.playing = false;
  }

  stop(id: DeckId): void {
    const deck = this.getDeck(id);
    if (deck.source) {
      deck.source.onended = null;
      try { deck.source.stop(); } catch { /* already stopped */ }
    }
    deck.source = null;
    deck.playing = false;
    deck.offset = 0;
    deck.startedAt = 0;
  }

  seek(id: DeckId, seconds: number): void {
    const deck = this.getDeck(id);
    const wasPlaying = deck.playing;
    this.pause(id);
    const maxPosition = Math.max(0, (deck.buffer?.duration ?? 0) - 0.01);
    deck.offset = Math.max(0, Math.min(seconds, maxPosition));
    if (wasPlaying) this.play(id);
  }

  isPlaying(id: DeckId): boolean {
    return this.getDeck(id).playing;
  }

  position(id: DeckId): number {
    const deck = this.getDeck(id);
    if (!deck.buffer) return 0;
    if (!deck.playing || !this.context) return deck.offset;
    const elapsed = this.context.currentTime - deck.startedAt;\n    if (deck.loop?.enabled) return loopedPosition(deck.offset, elapsed, deck.rate, deck.loop.start, deck.loop.end);\n    return Math.min(deck.buffer.duration, deck.offset + elapsed * deck.rate);
  }

  duration(id: DeckId): number {
    return this.getDeck(id).buffer?.duration ?? 0;
  }

  setRate(id: DeckId, value: number): void {\n    const deck = this.getDeck(id);\n    const next = clamp(value, 0.5, 1.5);\n    if (deck.playing && this.context && deck.source) {\n      deck.offset = this.position(id);\n      deck.startedAt = this.context.currentTime;\n      deck.source.playbackRate.setTargetAtTime(next, this.context.currentTime, 0.015);\n    }\n    deck.rate = next;\n  }\n\n  setCue(id: DeckId): number {\n    const deck = this.getDeck(id);\n    deck.cue = this.position(id);\n    return deck.cue;\n  }\n\n  returnToCue(id: DeckId): number {\n    const deck = this.getDeck(id);\n    this.seek(id, deck.cue);\n    return deck.cue;\n  }\n\n  setLoop(id: DeckId, enabled: boolean, seconds = 4): void {\n    const deck = this.getDeck(id);\n    if (!deck.buffer) return;\n    if (!enabled) {\n      const current = this.position(id);\n      deck.loop = null;\n      if (deck.playing) this.seek(id, current);\n      return;\n    }\n    const end = Math.min(deck.buffer.duration, Math.max(0.05, this.position(id) + seconds));\n    const start = Math.max(0, end - seconds);\n    if (end - start < 0.05) return;\n    deck.loop = { enabled: true, start, end };\n    if (deck.playing) {\n      this.pause(id);\n      deck.offset = start;\n      this.play(id);\n    }\n  }\n\n  isLooping(id: DeckId): boolean {\n    return Boolean(this.getDeck(id).loop?.enabled);\n  }\n\n  setGain(id: DeckId, value: number): void {
    this.getDeck(id).gain.gain.setTargetAtTime(value, this.context?.currentTime ?? 0, 0.015);
  }

  setEq(id: DeckId, band: "low" | "mid" | "high", value: number): void {
    const deck = this.getDeck(id);
    deck[band].gain.setTargetAtTime(value, this.context?.currentTime ?? 0, 0.015);
  }

  setCrossfader(value: number): void {
    const x = Math.max(-1, Math.min(1, value));
    this.crossA?.gain.setTargetAtTime(Math.cos((x + 1) * Math.PI / 4), this.context?.currentTime ?? 0, 0.015);
    this.crossB?.gain.setTargetAtTime(Math.cos((1 - x) * Math.PI / 4), this.context?.currentTime ?? 0, 0.015);
  }

  setMaster(value: number): void {
    this.master?.gain.setTargetAtTime(Math.max(0, Math.min(1, value)), this.context?.currentTime ?? 0, 0.015);
  }

  private getDeck(id: DeckId): DeckNodes {
    if (!this.decks) throw new Error("Start the audio engine before controlling a deck.");
    return this.decks[id];
  }
}
