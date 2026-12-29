export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export const equalPowerCrossfade = (value: number): { a: number; b: number } => {
  const x = clamp(value, -1, 1);
  return {
    a: Math.cos((x + 1) * Math.PI / 4),
    b: Math.cos((1 - x) * Math.PI / 4)
  };
};

export const loopedPosition = (start: number, elapsed: number, rate: number, loopStart: number, loopEnd: number): number => {
  const raw = start + elapsed * rate;
  const length = loopEnd - loopStart;
  if (length <= 0 || raw < loopStart) return raw;
  return loopStart + ((raw - loopStart) % length);
};
