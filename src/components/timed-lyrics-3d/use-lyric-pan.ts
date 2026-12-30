import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { cueIndexAt, type TimedLyricLine } from "./timing";

export interface ScrollingTextProps {
  text: string;
  words?: TimedLyricLine["words"];
  now: number;
  lineStart: number;
  lineEnd?: number;
  scroll: boolean;
  wrapBeforePan?: boolean;
}

type PanRange = { from: number; to: number };
const stationary = { overflow: 0, positions: [] as PanRange[] };
// Allow ordinary timeupdate ticks, including ~500 ms of media time at 2x.
const maxContinuousStepMs = 600;

function wordRange(word: HTMLElement, width: number, overflow: number): PanRange {
  // A trailing time tag ends the fill but its empty span has no reliable position.
  if (!word.nextElementSibling && !word.textContent?.trim()) return { from: overflow, to: overflow };
  const left = word.offsetLeft;
  const size = word.offsetWidth;
  // Leave room for the edge fades. A single time tag may cover an entire phrase.
  const inset = Math.min(10, width / 4);
  const clamp = (x: number) => Math.max(0, Math.min(overflow, x));
  const from = clamp(left - inset);
  const to = clamp(left + size - width + inset);
  if (to > from) return { from, to };
  const center = Math.max(to, Math.min(from, left + size / 2 - width * 0.46));
  return { from: center, to: center };
}

export function useLyricPan<T extends HTMLElement>({ text, words, now, lineStart, lineEnd, scroll, wrapBeforePan }: ScrollingTextProps) {
  const viewport = useRef<T>(null);
  const content = useRef<T>(null);
  const [metrics, setMetrics] = useState(stationary);
  const active = words ? cueIndexAt(words, now) : -1;
  const previous = useRef({ now, active });

  // A seek can stay on the same row. Settle both the track and its word fill before paint.
  useLayoutEffect(() => {
    const delta = now - previous.current.now;
    const jump = delta < 0 || delta > maxContinuousStepMs || active - previous.current.active > 1;
    content.current?.toggleAttribute("data-lyric-snap", jump);
    previous.current = { now, active };
  }, [now, active]);

  // New geometry has no valid starting position. Resume easing on the next playback tick.
  useLayoutEffect(() => {
    content.current?.setAttribute("data-lyric-snap", "");
  }, [metrics, text, words, scroll]);

  useLayoutEffect(() => {
    const frame = viewport.current;
    const line = content.current;
    if (!frame || !line || !scroll) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const measure = () => {
      // Restore the wrapped layout first. A wider stage may now fit a line
      // that needed panning before the resize. Each language fits independently.
      if (wrapBeforePan) {
        frame.removeAttribute("data-stage-pan");
        if (!reduced?.matches && frame.scrollHeight > frame.clientHeight + 1) {
          frame.setAttribute("data-stage-pan", "");
        }
      }
      const width = frame.clientWidth;
      const overflow = reduced?.matches || !width ? 0 : Math.max(0, line.scrollWidth - width);
      // Offsets are relative to the moving line. Re-measure only on resize, not every progress tick.
      const positions = overflow && words?.length
        ? Array.from(line.querySelectorAll<HTMLElement>("[data-word]"), word => wordRange(word, width, overflow))
        : [];
      setMetrics(overflow ? { overflow, positions } : stationary);
    };
    measure();
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : undefined;
    observer?.observe(frame);
    observer?.observe(line);
    reduced?.addEventListener("change", measure);
    return () => {
      observer?.disconnect();
      reduced?.removeEventListener("change", measure);
    };
  }, [text, words, scroll, wrapBeforePan]);

  const start = words?.[active]?.time;
  const stop = words?.[active + 1]?.time;
  const span = start !== undefined && stop !== undefined && stop > start ? stop - start : undefined;
  const progress = start !== undefined && span !== undefined
    ? Math.min(100, Math.max(0, (now - start) * 100 / span)) : undefined;
  const moving = scroll && metrics.overflow > 0;
  let offset = 0;
  const range = metrics.positions[active];
  if (moving && !words?.length) {
    offset = metrics.overflow * lineFraction(now, lineStart, lineEnd);
  } else if (moving && range && start !== undefined) {
    // An open-ended final phrase may scroll, but never synthesize its word fill.
    const fraction = progress === undefined ? lineFraction(now, start, lineEnd) : progress / 100;
    offset = range.from + (range.to - range.from) * fraction;
  }
  return {
    viewport, content, active, progress, moving,
    // Short cues should settle earlier. Both surfaces use the same measured pan
    // and explicit word span, without adding another playback timer.
    trackStyle: {
      "--pan-x": moving ? -offset + "px" : undefined,
      "--word-span": span === undefined ? undefined : `calc(${span}ms / var(--lyric-rate, 1))`,
    } as CSSProperties,
    fadeStart: moving && offset > 3 || undefined,
    fadeEnd: moving && metrics.overflow - offset > 3 || undefined,
  };
}

// Hold each end briefly. A line without word timestamps pans without inventing word timings.
export function lineFraction(now: number, start: number, end?: number) {
  const span = end !== undefined && end > start ? end - start : 6500;
  return Math.min(1, Math.max(0, ((now - start) / span - 0.1) / 0.75));
}
