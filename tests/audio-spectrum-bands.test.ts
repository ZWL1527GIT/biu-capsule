import { expect, it } from "vitest";
import { toSpectrumBands } from "../src/components/audio-waveform/bands";

it("returns null for silence or DC only; no decorative signal", () => {
  const bins = new Uint8Array(256);
  bins[0] = 255;
  expect(toSpectrumBands(bins, 48_000, 512)).toBeNull();
});

it("maps real frequency peaks into six bands using sample rate", () => {
  const bins = new Uint8Array(256);
  bins[4] = 255; // 375 Hz
  bins[30] = 51; // 2812.5 Hz
  expect(toSpectrumBands(bins, 48_000, 512)).toEqual([0, 1, 0, 0, 0.2, 0]);
});
