import { describe, expect, it } from "vitest";
import { clamp, equalPowerCrossfade, loopedPosition } from "./dsp";

describe("audio DSP helpers", () => {
  it("clamps values to the requested range", () => {
    expect(clamp(-2, -1, 1)).toBe(-1);
    expect(clamp(0.25, -1, 1)).toBe(0.25);
    expect(clamp(2, -1, 1)).toBe(1);
  });

  it("uses equal-power crossfade endpoints and center", () => {
    const left = equalPowerCrossfade(-1);
    const center = equalPowerCrossfade(0);
    const right = equalPowerCrossfade(1);
    expect(left.a).toBeCloseTo(1);
    expect(left.b).toBeCloseTo(0);
    expect(center.a).toBeCloseTo(Math.SQRT1_2);
    expect(center.b).toBeCloseTo(Math.SQRT1_2);
    expect(right.a).toBeCloseTo(0);
    expect(right.b).toBeCloseTo(1);
  });

  it("wraps elapsed playback into an active loop", () => {
    expect(loopedPosition(8, 5, 1, 10, 12)).toBe(11);
    expect(loopedPosition(8, 1, 1, 10, 12)).toBe(9);
  });

  it("accounts for playback rate while looping", () => {
    expect(loopedPosition(10, 3, 1.5, 10, 12)).toBe(10.5);
  });
});
