import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import { extractDominantColorFromImage, type Rgb } from "@/common/utils/cover-color";
export type { Rgb } from "@/common/utils/cover-color";

export type GlassEffectsProfile = {
  enableFullEffects: boolean;
  blurPx: number;
  transitionMs: number;
};

export type GlassBackgroundLayer = {
  coverSrc?: string;
  gradientBackground: string;
};

function clamp01(n: number) {
  return Math.min(1, Math.max(0, n));
}

function getRelativeLuminance({ r, g, b }: Rgb) {
  const srgb = [r, g, b].map(v => v / 255);
  const linear = srgb.map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function mix(a: number, b: number, t: number) {
  return Math.round(a + (b - a) * clamp01(t));
}

function normalizeGlowColor(rgb: Rgb): Rgb {
  const l = getRelativeLuminance(rgb);
  if (l < 0.22) {
    const t = clamp01((0.22 - l) / 0.22) * 0.55;
    return { r: mix(rgb.r, 255, t), g: mix(rgb.g, 255, t), b: mix(rgb.b, 255, t) };
  }
  if (l > 0.88) {
    const t = clamp01((l - 0.88) / 0.12) * 0.45;
    return { r: mix(rgb.r, 0, t), g: mix(rgb.g, 0, t), b: mix(rgb.b, 0, t) };
  }
  return rgb;
}

function hexToRgb(hex: string): Rgb | null {
  const v = hex.trim();
  if (!v.startsWith("#")) return null;
  const raw = v.slice(1);
  if (raw.length === 3) {
    const r = parseInt(raw[0] + raw[0], 16);
    const g = parseInt(raw[1] + raw[1], 16);
    const b = parseInt(raw[2] + raw[2], 16);
    return { r, g, b };
  }
  if (raw.length === 6) {
    const r = parseInt(raw.slice(0, 2), 16);
    const g = parseInt(raw.slice(2, 4), 16);
    const b = parseInt(raw.slice(4, 6), 16);
    return { r, g, b };
  }
  return null;
}

function getEffectsProfile(): GlassEffectsProfile {
  const deviceMemory = navigator?.deviceMemory;
  const cores = navigator?.hardwareConcurrency;
  const reduceMotion =
    typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const lowEnd =
    (typeof deviceMemory === "number" && deviceMemory > 0 && deviceMemory <= 4) ||
    (typeof cores === "number" && cores > 0 && cores <= 4);

  const enableFullEffects = !reduceMotion && !lowEnd;
  return {
    enableFullEffects,
    blurPx: enableFullEffects ? 12 : 8,
    transitionMs: reduceMotion ? 0 : 700,
  };
}

function buildGradientBackground(glowRgb: Rgb, overlayAlpha: number) {
  return `radial-gradient(1100px circle at 50% 18%, rgb(${glowRgb.r} ${glowRgb.g} ${glowRgb.b} / 0.42), transparent 62%),
radial-gradient(900px circle at 14% 86%, rgb(${glowRgb.r} ${glowRgb.g} ${glowRgb.b} / 0.22), transparent 58%),
radial-gradient(900px circle at 86% 92%, rgb(${glowRgb.r} ${glowRgb.g} ${glowRgb.b} / 0.16), transparent 60%),
rgb(0 0 0 / ${overlayAlpha})`;
}

export function useGlassmorphism(coverSrc: string | undefined, fallbackHex: string, enabled: boolean = true) {
  const [dominantRgb, setDominantRgb] = useState<Rgb | null>(null);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    const fallback = () => {
      const rgb = hexToRgb(fallbackHex) || { r: 30, g: 215, b: 96 };
      if (!cancelled) setDominantRgb(normalizeGlowColor(rgb));
    };

    if (!coverSrc) {
      fallback();
      return () => {
        cancelled = true;
      };
    }

    extractDominantColorFromImage(coverSrc)
      .then(rgb => {
        if (!cancelled) setDominantRgb(normalizeGlowColor(rgb));
      })
      .catch(() => {
        fallback();
      });

    return () => {
      cancelled = true;
    };
  }, [coverSrc, fallbackHex, enabled]);

  const effectsProfile = useMemo(() => getEffectsProfile(), []);

  const glowRgb = useMemo(() => {
    return (
      dominantRgb || (hexToRgb(fallbackHex) ? normalizeGlowColor(hexToRgb(fallbackHex)!) : { r: 30, g: 215, b: 96 })
    );
  }, [dominantRgb, fallbackHex]);

  const glowL = useMemo(() => getRelativeLuminance(glowRgb), [glowRgb]);
  const glassAlpha = glowL > 0.65 ? 0.24 : 0.34;
  const overlayAlpha = glowL > 0.7 ? 0.62 : 0.72;

  const gradientBackground = useMemo(() => buildGradientBackground(glowRgb, overlayAlpha), [glowRgb, overlayAlpha]);

  const bgKey = useMemo(() => {
    return `${coverSrc || ""}:${glowRgb.r},${glowRgb.g},${glowRgb.b}:${overlayAlpha.toFixed(2)}`;
  }, [coverSrc, glowRgb.b, glowRgb.g, glowRgb.r, overlayAlpha]);

  const [bgLayerA, setBgLayerA] = useState<GlassBackgroundLayer>(() => ({ coverSrc, gradientBackground }));
  const [bgLayerB, setBgLayerB] = useState<GlassBackgroundLayer>(() => ({ coverSrc, gradientBackground }));
  const [activeBgLayer, setActiveBgLayer] = useState<"a" | "b">("a");
  const lastBgKeyRef = useRef(bgKey);

  useEffect(() => {
    if (lastBgKeyRef.current === bgKey) return;
    lastBgKeyRef.current = bgKey;

    const next = { coverSrc, gradientBackground };
    if (activeBgLayer === "a") {
      setBgLayerB(next);
      setActiveBgLayer("b");
    } else {
      setBgLayerA(next);
      setActiveBgLayer("a");
    }
  }, [activeBgLayer, bgKey, coverSrc, gradientBackground]);

  const cssVars = useMemo(() => {
    return {
      ["--glow-rgb" as any]: `${glowRgb.r} ${glowRgb.g} ${glowRgb.b}`,
      ["--glass-alpha" as any]: glassAlpha,
    } as CSSProperties;
  }, [glowRgb.b, glowRgb.g, glowRgb.r, glassAlpha]);

  return {
    effectsProfile,
    glowRgb,
    glassAlpha,
    overlayAlpha,
    gradientBackground,
    bgLayerA,
    bgLayerB,
    activeBgLayer,
    cssVars,
  };
}
