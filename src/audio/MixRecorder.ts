import type { DjEngine } from "./DjEngine";

export class MixRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private readonly engine: DjEngine;
  private readonly onStateChange: (recording: boolean) => void;
  private readonly onError: (message: string) => void;

  constructor(
    engine: DjEngine,
    onStateChange: (recording: boolean) => void,
    onError: (message: string) => void,
  ) {
    this.engine = engine;
    this.onStateChange = onStateChange;
    this.onError = onError;
  }

  get active(): boolean {
    return this.recorder !== null;
  }

  async start(): Promise<void> {
    if (this.active) return;
    if (typeof MediaRecorder === "undefined") {
      throw new Error("Local recording is not supported by this browser.");
    }
    await this.engine.ensureReady();
    const stream = this.engine.getMasterStream();
    const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
    const mimeType = candidates.find(type => MediaRecorder.isTypeSupported(type));
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    this.chunks = [];
    recorder.ondataavailable = event => {
      if (event.data && event.data.size > 0) this.chunks.push(event.data);
    };
    recorder.onerror = () => this.onError("The browser audio recorder encountered an error.");
    recorder.onstop = () => {
      const blob = new Blob(this.chunks, { type: recorder.mimeType || "audio/webm" });
      this.chunks = [];
      this.recorder = null;
      try {
        if (blob.size > 0) this.download(blob);
        else this.onError("The recording did not contain audio data.");
      } catch (error) {
        this.onError(error instanceof Error ? error.message : "The recording could not be exported.");
      } finally {
        this.onStateChange(false);
      }
    };
    recorder.start(1000);
    this.recorder = recorder;
    this.onStateChange(true);
  }

  stop(): Promise<void> {
    const recorder = this.recorder;
    if (!recorder) return Promise.resolve();
    return new Promise(resolve => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      recorder.addEventListener("stop", finish, { once: true });
      if (recorder.state === "inactive") return;
      try { recorder.stop(); } catch {
        this.recorder = null;
        this.onStateChange(false);
        finish();
      }
    });
  }

  private download(blob: Blob): void {
    const extension = blob.type.includes("mp4") ? "m4a" : "webm";
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `mixwave-mix-${stamp}.${extension}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}
