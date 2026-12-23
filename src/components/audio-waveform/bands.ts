const boundaries = [80, 250, 500, 1000, 2000, 4000, 10000];

export function toSpectrumBands(data: Uint8Array, sampleRate: number, fftSize: number): number[] | null {
  if (!data.length || !Number.isFinite(sampleRate) || sampleRate <= 0 || fftSize <= 0) return null;
  const hzPerBin = sampleRate / fftSize;
  const levels = boundaries.slice(0, -1).map((lower, band) => {
    const from = Math.max(1, Math.ceil(lower / hzPerBin));
    const to = Math.min(data.length, Math.ceil(boundaries[band + 1] / hzPerBin));
    let peak = 0;
    for (let bin = from; bin < to; bin++) peak = Math.max(peak, data[bin]);
    return peak / 255;
  });
  return levels.some(Boolean) ? levels : null;
}
