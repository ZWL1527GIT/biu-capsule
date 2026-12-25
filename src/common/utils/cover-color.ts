export type Rgb = { r: number; g: number; b: number };

// Keep a bounded cache of colors only. Never retain the decoded artwork or canvas.
const colors = new Map<string, Rgb>();
const pending = new Map<string, Promise<Rgb>>();

async function sample(src: string): Promise<Rgb> {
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

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 180) continue;
    const rr = data[i];
    const gg = data[i + 1];
    const bb = data[i + 2];

    const lum = (0.2126 * rr + 0.7152 * gg + 0.0722 * bb) / 255;
    if (lum < 0.06 || lum > 0.96) continue;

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

  return { r: Math.round(r / count), g: Math.round(g / count), b: Math.round(b / count) };
}

export function extractDominantColorFromImage(src: string): Promise<Rgb> {
  const cached = colors.get(src);
  if (cached) return Promise.resolve(cached);
  const loading = pending.get(src);
  if (loading) return loading;
  const request = sample(src).then(rgb => {
    if (colors.size >= 32) colors.delete(colors.keys().next().value!);
    colors.set(src, rgb);
    return rgb;
  }).finally(() => pending.delete(src));
  pending.set(src, request);
  return request;
}
