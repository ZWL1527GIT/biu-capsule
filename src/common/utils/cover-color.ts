export type Rgb = { r: number; g: number; b: number };
type CoverSample = { average: Rgb; hue: number | undefined };

// Keep a bounded cache of colors only. Never retain the decoded artwork or canvas.
const colors = new Map<string, CoverSample>();
const pending = new Map<string, Promise<CoverSample>>();

// Read an existing sample without scheduling an image decode or retaining artwork.
export function cachedCoverSample(src: string): Readonly<CoverSample> | undefined {
  return colors.get(src);
}

// Cap the influence of individual vivid pixels. A fully saturated patch must
// cover more than 1/32 of the opaque sample to tint an otherwise neutral cover.
const maxChromaWeight = 96;

// Opposing colors can average to gray. Find a strong local hue instead, with
// overlapping windows so reds on either side of 0° contribute to the same peak.
function accentHue(weights: Uint32Array, opaque: number) {
  let hue: number | undefined;
  let best = opaque * maxChromaWeight / 32;
  for (let center = 0; center < 360; center += 15) {
    let score = 0;
    let moment = 0;
    for (let delta = -30; delta <= 30; delta++) {
      const weight = weights[(center + delta + 360) % 360];
      score += weight;
      moment += delta * weight;
    }
    if (score > best) {
      best = score;
      hue = (Math.round(center + moment / score) + 360) % 360;
    }
  }
  return hue;
}

async function sample(src: string): Promise<CoverSample> {
  const img = new window.Image();
  img.crossOrigin = "anonymous";
  img.decoding = "async";
  img.referrerPolicy = "no-referrer";
  img.src = src;
  await img.decode();
  const canvas = document.createElement("canvas");
  const size = 32;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Canvas not supported");
  }
  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  let opaque = 0;
  const weights = new Uint32Array(360);

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 180) continue;
    opaque++;
    const rr = data[i];
    const gg = data[i + 1];
    const bb = data[i + 2];

    const lum = (0.2126 * rr + 0.7152 * gg + 0.0722 * bb) / 255;
    if (lum < 0.06 || lum > 0.96) continue;

    const max = Math.max(rr, gg, bb);
    const chroma = max - Math.min(rr, gg, bb);
    if (chroma >= 12) {
      const sector = max === rr ? (gg - bb) / chroma : max === gg ? 2 + (bb - rr) / chroma : 4 + (rr - gg) / chroma;
      const degree = Math.round((sector + 6) * 60) % 360;
      weights[degree] += Math.min(maxChromaWeight, chroma);
    }

    r += rr;
    g += gg;
    b += bb;
    count += 1;
  }

  if (count === 0) {
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 180) continue;
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      count += 1;
    }
  }

  if (count === 0) {
    throw new Error("Empty image");
  }

  return {
    average: { r: Math.round(r / count), g: Math.round(g / count), b: Math.round(b / count) },
    hue: accentHue(weights, opaque),
  };
}

export function getCoverSample(src: string): Promise<CoverSample> {
  const cached = colors.get(src);
  if (cached) return Promise.resolve(cached);
  const loading = pending.get(src);
  if (loading) return loading;
  const request = sample(src).then(result => {
    if (colors.size >= 32) colors.delete(colors.keys().next().value!);
    colors.set(src, result);
    return result;
  }).finally(() => pending.delete(src));
  pending.set(src, request);
  return request;
}

// The full-screen glass background still uses the original average RGB.
export async function extractDominantColorFromImage(src: string): Promise<Rgb> {
  return (await getCoverSample(src)).average;
}
