import { useLayoutEffect, useState, type CSSProperties } from "react";
import type { TaskbarMotion } from "@shared/taskbar-layout";
import { cachedCoverSample, getCoverSample } from "@/common/utils/cover-color";
import { formatUrlProtocol } from "@/common/utils/url";

export function useCoverHue(cover: string | undefined, enabled: boolean, motion: TaskbarMotion) {
  const src = enabled ? formatUrlProtocol(cover) : undefined;
  const blend = motion !== "still";
  const [hue, setHue] = useState<number>();
  useLayoutEffect(() => {
    if (!src || !/^https?:\/\//i.test(src)) {
      setHue(undefined);
      return;
    }
    // Return trips to recently played tracks should paint with the right color immediately.
    const cached = cachedCoverSample(src);
    if (cached) {
      setHue(cached.hue);
      return;
    }

    // Blend directly from the last accent for fast loads. A slow or failed image
    // must not leave the previous track's color on screen indefinitely.
    if (!blend) setHue(undefined);
    let stale = false;
    const fallback = blend ? window.setTimeout(() => setHue(undefined), 420) : undefined;
    const finish = (next: number | undefined) => {
      if (stale) return;
      window.clearTimeout(fallback);
      setHue(next);
    };
    // Let rapid track changes settle before decoding an image.
    const timer = window.setTimeout(() => {
      void getCoverSample(src).then(sample => finish(sample.hue)).catch(() => finish(undefined));
    }, 120);
    return () => {
      stale = true;
      window.clearTimeout(timer);
      window.clearTimeout(fallback);
    };
  }, [src, blend]);
  return hue;
}

export function coverAccent(hue?: number): CSSProperties {
  if (hue === undefined) return {};
  return {
    "--cover-dark": `hsl(${hue} 68% 77%)`,
    "--cover-light": `hsl(${hue} 67% 28%)`,
  } as CSSProperties;
}
