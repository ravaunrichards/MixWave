export type AudioBufferLike = {
  length: number;
  sampleRate: number;
  numberOfChannels: number;
  getChannelData: (channel: number) => Float32Array;
};

export function estimateBpm(buffer: AudioBufferLike): number | null {
  const frameSize = 1024;
  const frameRate = buffer.sampleRate / frameSize;
  const analysisLength = Math.min(buffer.length, buffer.sampleRate * 90);
  const frameCount = Math.floor(analysisLength / frameSize);
  if (!Number.isFinite(frameRate) || frameRate <= 0 || frameCount < frameRate * 6 || !buffer.numberOfChannels) return null;

  const channels = Array.from({ length: buffer.numberOfChannels }, (_, channel) => buffer.getChannelData(channel));
  const energy = new Float32Array(frameCount);
  for (let frame = 0; frame < frameCount; frame += 1) {
    const start = frame * frameSize;
    let sum = 0;
    let samples = 0;
    for (const channel of channels) {
      for (let i = start; i < start + frameSize; i += 1) {
        const sample = channel[i] ?? 0;
        sum += sample * sample;
        samples += 1;
      }
    }
    energy[frame] = Math.sqrt(sum / Math.max(1, samples));
  }

  const onset = new Float32Array(frameCount);
  let previous = energy[0] ?? 0;
  let onsetTotal = 0;
  for (let i = 1; i < frameCount; i += 1) {
    const rise = Math.max(0, energy[i] - previous);
    onset[i] = rise;
    onsetTotal += rise;
    previous = energy[i];
  }
  if (onsetTotal < 0.0001) return null;

  const minLag = Math.max(1, Math.floor(frameRate * 60 / 190));
  const maxLag = Math.min(Math.floor(frameCount / 2), Math.ceil(frameRate * 60 / 55));
  let bestLag = 0;
  let bestScore = 0;
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let score = 0;
    for (let i = lag; i < frameCount; i += 1) score += onset[i] * onset[i - lag];
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }
  if (!bestLag || bestScore < 1e-8) return null;

  let bpm = 60 * frameRate / bestLag;
  if (bpm < 70) bpm *= 2;
  else if (bpm > 180) bpm /= 2;
  if (bpm < 60 || bpm > 200) return null;
  return Math.round(bpm * 10) / 10;
}
