import { useLayoutEffect, useRef, useState } from "react";
import type { TaskbarLayout } from "@shared/taskbar-layout";
import type { TimedLyricLine } from "../timed-lyrics-3d";

interface ScrollingTextProps {
  text: string;
  words?: TimedLyricLine["words"];
  now: number;
  fraction: number;
  scroll: boolean;
}

function ScrollingText({ text, words, now, fraction, scroll }: ScrollingTextProps) {
  const viewport = useRef<HTMLSpanElement>(null);
  const content = useRef<HTMLSpanElement>(null);
  const [metrics, setMetrics] = useState({ overflow: 0, positions: [] as number[] });
  useLayoutEffect(() => {
    const frame = viewport.current;
    const line = content.current;
    if (!frame || !line || !scroll) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const measure = () => {
      const width = frame.clientWidth;
      const overflow = reduced?.matches || !width ? 0 : Math.max(0, line.scrollWidth - width);
      // Offsets are relative to the moving line. Re-measure only on resize, not every progress tick.
      const positions = overflow && words?.length
        ? Array.from(line.querySelectorAll<HTMLElement>("[data-word]"), word =>
            Math.min(overflow, Math.max(0, word.offsetLeft + word.offsetWidth / 2 - width * 0.46)))
        : [];
      setMetrics({ overflow, positions });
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
  }, [text, words, scroll]);

  const active = words?.findLastIndex(word => word.time <= now) ?? -1;
  const moving = scroll && metrics.overflow > 0;
  const offset = words?.length ? metrics.positions[active] ?? 0 : metrics.overflow * fraction;
  return (
    <span ref={viewport} className="taskbar-text-viewport" data-moving={moving} title={text}>
      <span ref={content} className="taskbar-text-track" style={moving ? { transform: `translateX(-${offset}px)` } : undefined}>
        {words?.length ? words.map((word, i) => (
          <span key={i} data-word="" data-reached={i <= active}>{word.text}</span>
        )) : text}
      </span>
    </span>
  );
}

export function TaskbarLine({ line, now, end, translation, mode, scroll }: {
  line: TimedLyricLine;
  now: number;
  end?: number;
  translation: string;
  mode: TaskbarLayout["text"];
  scroll: boolean;
}) {
  // Line-only sources pan the text without inventing word timing. Hold both ends briefly.
  const span = end && end > line.time ? end - line.time : 6500;
  const fraction = Math.min(1, Math.max(0, ((now - line.time) / span - 0.1) / 0.75));
  const translated = mode === "translated" && Boolean(translation);
  const bilingual = mode === "bilingual" && Boolean(translation);
  return (
    <span className="taskbar-text" data-bilingual={bilingual}>
      <ScrollingText text={translated ? translation : line.text} words={translated ? undefined : line.words}
        now={now} fraction={fraction} scroll={scroll} />
      {bilingual && <ScrollingText text={translation} now={now} fraction={fraction} scroll={scroll} />}
    </span>
  );
}
