import { clamp, equalPowerCrossfade, loopedPosition } from "./dsp.ts";
import { estimateBpm } from "./analyze.ts";

export type DeckId = "A" | "B" | "C" | "D";

type SamplerPadNodes = { buffer: AudioBuffer | null; gain: GainNode; source: AudioBufferSourceNode | null; playing: boolean };

type DeckNodes = {
  source: AudioBufferSourceNode | null;
  gain: GainNode;
  low: BiquadFilterNode;
  mid: BiquadFilterNode;
  high: BiquadFilterNode;
  filter: BiquadFilterNode;
  delay: DelayNode;
  delayFeedback: GainNode;
  delayWet: GainNode;
  buffer: AudioBuffer | null;
  bpm: number | null;
  startedAt: number;
  offset: number;
  playing: boolean;
  rate: number;
  cue: number;
  hotCues: (number | null)[];
  loop: { enabled: boolean; start: number; end: number } | null;
};

export class DjEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private crossA: GainNode | null = null;
  private crossB: GainNode | null = null;
  private decks: Record<DeckId, DeckNodes> | null = null;
  private samplerPads: SamplerPadNodes[] | null = null;
  private masterStreamDestination: MediaStreamAudioDestinationNode | null = null;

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
        const filter = context.createBiquadFilter();
        const delay = context.createDelay(2);
        const delayFeedback = context.createGain();
        const delayWet = context.createGain();
        low.type = "lowshelf";
        low.frequency.value = 180;
        mid.type = "peaking";
        mid.frequency.value = 1000;
        mid.Q.value = 0.8;
        high.type = "highshelf";
        high.frequency.value = 6500;
        filter.type = "lowpass";
        filter.frequency.value = 20000;
        delay.delayTime.value = 0.35;
        delayFeedback.gain.value = 0;
        delayWet.gain.value = 0;
        low.connect(mid).connect(high).connect(filter);
        filter.connect(gain);
        filter.connect(delay);
        delay.connect(delayWet).connect(gain);
        delay.connect(delayFeedback).connect(delay);
        return { source: null, gain, low, mid, high, filter, delay, delayFeedback, delayWet, buffer: null, bpm: null, startedAt: 0, offset: 0, playing: false, rate: 1, cue: 0, hotCues: [null, null, null, null], loop: null };
      };
      master.gain.value = 0.8;
      this.context = context;
      this.master = master;
      this.crossA = crossA;
      this.crossB = crossB;
      this.decks = { A: makeDeck(), B: makeDeck(), C: makeDeck(), D: makeDeck() };
      this.samplerPads = Array.from({ length: 4 }, () => {
        const gain = context.createGain();
        gain.gain.value = 0.8;
        gain.connect(master);
        return { buffer: null, gain, source: null, playing: false };
      });
      for (const deck of Object.values(this.decks)) deck.gain.gain.value = 0.85;
      this.decks.A.gain.connect(crossA);
      this.decks.C.gain.connect(crossA);
      this.decks.B.gain.connect(crossB);
      this.decks.D.gain.connect(crossB);
      crossA.connect(master);
      crossB.connect(master);
      master.connect(context.destination);
      this.setCrossfader(0);
    }
    if (this.context.state !== "running") await this.context.resume();
  }

  /** Create a local-only capture of the post-mixer master output for an authorized live publisher. */
  getMasterStream(): MediaStream {
    if (!this.context || !this.master) throw new Error("Start the MixWave audio engine before publishing its master mix.");
    if (!this.masterStreamDestination) {
      const destination = this.context.createMediaStreamDestination();
      this.master.connect(destination);
      this.masterStreamDestination = destination;
    }
    return this.masterStreamDestination.stream;
  }

  /** Release the capture destination and its tracks when the live publication ends. */
  releaseMasterStream(): void {
    const destination = this.masterStreamDestination;
    if (!destination) return;
    try { this.master?.disconnect(destination); } catch { /* destination may already be disconnected */ }
    for (const track of destination.stream.getTracks()) track.stop();
    this.masterStreamDestination = null;
  }

  supportsOutputSelection(): boolean {
    const context = this.context as (AudioContext & { setSinkId?: (sinkId: string) => Promise<void> }) | null;
    return Boolean(context && typeof context.setSinkId === "function");
  }

  async setOutputDevice(deviceId: string): Promise<void> {
    await this.ensureReady();
    const context = this.context as (AudioContext & { setSinkId?: (sinkId: string) => Promise<void> }) | null;
    if (!context || typeof context.setSinkId !== "function") {
      throw new Error("This browser does not support selecting an audio output device for the MixWave audio engine.");
    }
    await context.setSinkId(deviceId);
  }

  getBpm(id: DeckId): number | null {
    return this.decks ? this.getDeck(id).bpm : null;
  }

  syncBpm(id: DeckId, targetBpm: number): number | null {
    const deck = this.decks ? this.getDeck(id) : null;
    if (!deck?.bpm || !Number.isFinite(targetBpm) || targetBpm <= 0) return null;
    const rate = clamp(targetBpm / deck.bpm, 0.5, 1.5);
    this.setRate(id, rate);
    return rate;
  }

  getSampleRate(): number | null {
    return this.context?.sampleRate ?? null;
  }

  async load(id: DeckId, file: File): Promise<number> {
    await this.ensureReady();
    const data = await file.arrayBuffer();
    const buffer = await this.context!.decodeAudioData(data);
    this.stop(id);
    const deck = this.getDeck(id);
    deck.buffer = buffer;
    deck.bpm = estimateBpm(buffer);
    deck.offset = 0;
    deck.cue = 0;
    deck.hotCues = [null, null, null, null];
    deck.loop = null;
    return buffer.duration;
  }

  play(id: DeckId): void {
    const deck = this.getDeck(id);
    if (!this.context || !deck.buffer || deck.playing) return;
    const source = this.context.createBufferSource();
    source.buffer = deck.buffer;
    source.playbackRate.value = deck.rate;
    if (deck.loop?.enabled) {
      source.loop = true;
      source.loopStart = deck.loop.start;
      source.loopEnd = deck.loop.end;
    }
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
    if (!this.decks) return;
    const deck = this.getDeck(id);
    if (!this.context || !deck.playing) return;
    deck.offset = this.position(id);
    if (deck.source) deck.source.onended = null;
    deck.source?.stop();
    deck.source = null;
    deck.playing = false;
  }

  stop(id: DeckId): void {
    if (!this.decks) return;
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
    if (!this.decks) return;
    const deck = this.getDeck(id);
    const wasPlaying = deck.playing;
    this.pause(id);
    const maxPosition = Math.max(0, (deck.buffer?.duration ?? 0) - 0.01);
    deck.offset = Math.max(0, Math.min(seconds, maxPosition));
    if (wasPlaying) this.play(id);
  }

  isPlaying(id: DeckId): boolean {
    return this.decks ? this.getDeck(id).playing : false;
  }

  position(id: DeckId): number {
    if (!this.decks) return 0;
    const deck = this.getDeck(id);
    if (!deck.buffer) return 0;
    if (!deck.playing || !this.context) return deck.offset;
    const elapsed = this.context.currentTime - deck.startedAt;
    if (deck.loop?.enabled) return loopedPosition(deck.offset, elapsed, deck.rate, deck.loop.start, deck.loop.end);
    return Math.min(deck.buffer.duration, deck.offset + elapsed * deck.rate);
  }

  duration(id: DeckId): number {
    return this.decks ? (this.getDeck(id).buffer?.duration ?? 0) : 0;
  }

  /** Return normalized peak amplitudes sampled from the decoded track, not decorative placeholder bars. */
  waveform(id: DeckId, barCount = 84): number[] {
    if (!Number.isInteger(barCount) || barCount < 1 || barCount > 4096) {
      throw new Error("Waveform bar count must be an integer between 1 and 4096.");
    }
    const buffer = this.decks ? this.getDeck(id).buffer : null;
    if (!buffer) return Array.from({ length: barCount }, () => 0);
    const samples = buffer.getChannelData(0);
    const bars: number[] = [];
    for (let bar = 0; bar < barCount; bar += 1) {
      const start = Math.floor(bar * samples.length / barCount);
      const end = Math.max(start + 1, Math.floor((bar + 1) * samples.length / barCount));
      let peak = 0;
      for (let sample = start; sample < Math.min(end, samples.length); sample += 1) {
        peak = Math.max(peak, Math.abs(samples[sample]));
      }
      bars.push(Math.round(Math.min(1, peak) * 10000) / 10000);
    }
    return bars;
  }

  setRate(id: DeckId, value: number): void {
    if (!this.decks) { void this.ensureReady().then(() => this.setRate(id, value)); return; }
    const deck = this.getDeck(id);
    const next = clamp(value, 0.5, 1.5);
    if (deck.playing && this.context && deck.source) {
      deck.offset = this.position(id);
      deck.startedAt = this.context.currentTime;
      deck.source.playbackRate.setTargetAtTime(next, this.context.currentTime, 0.015);
    }
    deck.rate = next;
  }

  setCue(id: DeckId): number {
    if (!this.decks) return 0;
    const deck = this.getDeck(id);
    deck.cue = this.position(id);
    return deck.cue;
  }

  returnToCue(id: DeckId): number {
    if (!this.decks) return 0;
    const deck = this.getDeck(id);
    this.seek(id, deck.cue);
    return deck.cue;
  }

  setHotCue(id: DeckId, slot: number): number {
    if (!Number.isInteger(slot) || slot < 0 || slot > 3) throw new Error("Hot cue slot must be between 0 and 3.");
    const deck = this.getDeck(id);
    const position = this.position(id);
    deck.hotCues[slot] = position;
    return position;
  }

  triggerHotCue(id: DeckId, slot: number): number | null {
    if (!Number.isInteger(slot) || slot < 0 || slot > 3) throw new Error("Hot cue slot must be between 0 and 3.");
    const deck = this.getDeck(id);
    const position = deck.hotCues[slot];
    if (position === null) return null;
    this.seek(id, position);
    return position;
  }

  getHotCues(id: DeckId): (number | null)[] {
    return [...this.getDeck(id).hotCues];
  }

  setLoop(id: DeckId, enabled: boolean, seconds = 4): void {
    if (!this.decks) return;
    const deck = this.getDeck(id);
    if (!deck.buffer) return;
    const wasPlaying = deck.playing;
    const current = this.position(id);

    if (!enabled) {
      deck.loop = null;
      deck.offset = current;
      if (wasPlaying) {
        if (deck.source) {
          deck.source.onended = null;
          try { deck.source.stop(); } catch { /* already stopped */ }
        }
        deck.source = null;
        deck.playing = false;
        this.play(id);
      }
      return;
    }

    if (!Number.isFinite(seconds) || seconds <= 0) return;
    const end = Math.min(deck.buffer.duration, Math.max(0.05, current + seconds));
    const start = Math.max(0, end - seconds);
    if (end - start < 0.05) return;

    deck.loop = { enabled: true, start, end };
    deck.offset = start;
    if (wasPlaying) {
      if (deck.source) {
        deck.source.onended = null;
        try { deck.source.stop(); } catch { /* already stopped */ }
      }
      deck.source = null;
      deck.playing = false;
      this.play(id);
    }
  }

  isLooping(id: DeckId): boolean {
    return Boolean(this.getDeck(id).loop?.enabled);
  }

  async loadSamplerPad(index: number, file: File): Promise<number> {
    await this.ensureReady();
    const buffer = await this.context!.decodeAudioData(await file.arrayBuffer());
    this.stopSamplerPad(index);
    const pad = this.getSamplerPad(index);
    pad.buffer = buffer;
    return buffer.duration;
  }

  playSamplerPad(index: number): void {
    const pad = this.getSamplerPad(index);
    if (!this.context || !pad.buffer || pad.playing) return;
    const source = this.context.createBufferSource();
    source.buffer = pad.buffer;
    source.connect(pad.gain);
    source.onended = () => {
      if (pad.source === source) {
        pad.source = null;
        pad.playing = false;
      }
    };
    pad.source = source;
    pad.playing = true;
    source.start();
  }

  stopSamplerPad(index: number): void {
    const pad = this.getSamplerPad(index);
    if (pad.source) {
      pad.source.onended = null;
      try { pad.source.stop(); } catch { /* already stopped */ }
    }
    pad.source = null;
    pad.playing = false;
  }

  stopAllSamplerPads(): void {
    if (!this.samplerPads) return;
    for (let index = 0; index < this.samplerPads.length; index += 1) this.stopSamplerPad(index);
  }

  setSamplerVolume(index: number, value: number): void {
    if (!this.samplerPads) { void this.ensureReady().then(() => this.setSamplerVolume(index, value)); return; }
    const pad = this.getSamplerPad(index);
    pad.gain.gain.setTargetAtTime(clamp(value, 0, 1), this.context?.currentTime ?? 0, 0.015);
  }

  isSamplerLoaded(index: number): boolean {
    if (!this.samplerPads) return false;
    return Boolean(this.getSamplerPad(index).buffer);
  }

  isSamplerPlaying(index: number): boolean {
    if (!this.samplerPads) return false;
    return this.getSamplerPad(index).playing;
  }

  private getSamplerPad(index: number): SamplerPadNodes {
    if (!this.samplerPads || !Number.isInteger(index) || index < 0 || index >= this.samplerPads.length) {
      throw new Error("Sampler pad index must be between 0 and 3.");
    }
    return this.samplerPads[index];
  }

  setFilter(id: DeckId, value: number): void {
    if (!this.decks) { void this.ensureReady().then(() => this.setFilter(id, value)); return; }
    const deck = this.getDeck(id);
    const frequency = 200 * Math.pow(100, clamp(value, 0, 1));
    deck.filter.frequency.setTargetAtTime(frequency, this.context?.currentTime ?? 0, 0.02);
  }

  setEcho(id: DeckId, value: number): void {
    if (!this.decks) { void this.ensureReady().then(() => this.setEcho(id, value)); return; }
    const deck = this.getDeck(id);
    const amount = clamp(value, 0, 1);
    deck.delay.delayTime.setTargetAtTime(0.35, this.context?.currentTime ?? 0, 0.02);
    deck.delayFeedback.gain.setTargetAtTime(amount * 0.55, this.context?.currentTime ?? 0, 0.02);
    deck.delayWet.gain.setTargetAtTime(amount * 0.45, this.context?.currentTime ?? 0, 0.02);
  }

  setGain(id: DeckId, value: number): void {
    if (!this.decks) { void this.ensureReady().then(() => this.setGain(id, value)); return; }
    this.getDeck(id).gain.gain.setTargetAtTime(value, this.context?.currentTime ?? 0, 0.015);
  }

  setEq(id: DeckId, band: "low" | "mid" | "high", value: number): void {
    if (!this.decks) { void this.ensureReady().then(() => this.setEq(id, band, value)); return; }
    const deck = this.getDeck(id);
    deck[band].gain.setTargetAtTime(value, this.context?.currentTime ?? 0, 0.015);
  }

  setCrossfader(value: number): void {
    if (!this.crossA || !this.crossB) { void this.ensureReady().then(() => this.setCrossfader(value)); return; }
    const levels = equalPowerCrossfade(value);
    this.crossA?.gain.setTargetAtTime(levels.a, this.context?.currentTime ?? 0, 0.015);
    this.crossB?.gain.setTargetAtTime(levels.b, this.context?.currentTime ?? 0, 0.015);
  }

  setMaster(value: number): void {
    if (!this.master) { void this.ensureReady().then(() => this.setMaster(value)); return; }
    this.master.gain.setTargetAtTime(Math.max(0, Math.min(1, value)), this.context?.currentTime ?? 0, 0.015);
  }

  private getDeck(id: DeckId): DeckNodes {
    if (!this.decks) throw new Error("Start the audio engine before controlling a deck.");
    return this.decks[id];
  }
}
