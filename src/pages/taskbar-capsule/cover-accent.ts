import { useEffect, useState, type CSSProperties } from "react";
import { extractDominantColorFromImage, type Rgb } from "@/common/utils/cover-color";
import { formatUrlProtocol } from "@/common/utils/url";

// Keep the hue, but use separate lightness levels for the two system themes.
function hueOf({ r, g, b }: Rgb) {
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b);
  if (range < 12) return;
  const sector = max === r ? (g - b) / range : max === g ? 2 + (b - r) / range : 4 + (r - g) / range;
  return Math.round((sector + 6) * 60) % 360;
}

export function useCoverHue(cover: string | undefined, enabled: boolean) {
  const src = enabled ? formatUrlProtocol(cover) : undefined;
  const [sample, setSample] = useState<{ src: string; hue?: number }>();
  useEffect(() => {
    if (!src || !/^https?:\/\//i.test(src)) return;
    let stale = false;
    // Let rapid track changes settle before decoding an image.
    const timer = window.setTimeout(() => {
      void extractDominantColorFromImage(src).then(rgb => {
        if (!stale) setSample({ src, hue: hueOf(rgb) });
      }).catch(() => {
        if (!stale) setSample(undefined);
      });
    }, 120);
    return () => { stale = true; window.clearTimeout(timer); };
  }, [src]);
  return src && sample?.src === src ? sample.hue : undefined;
}

export function coverAccent(hue?: number): CSSProperties {
  if (hue === undefined) return {};
  return {
    "--cover-dark": `hsl(${hue} 68% 77%)`,
    "--cover-light": `hsl(${hue} 67% 28%)`,
  } as CSSProperties;
}
