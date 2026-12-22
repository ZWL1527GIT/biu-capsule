import { useMemo, useState } from "react";
import { activeLyric, parseTimedLyrics, type TimedLyricLine } from "./timing";
import "./style.css";

export { parseTimedLyrics } from "./timing";
export type { TimedLyricLine } from "./timing";

export function TimedLyrics3D({
  text,
  lines,
  currentTime,
  offsetMs = 0,
  className = "",
}: {
  text?: string | null;
  lines?: TimedLyricLine[];
  currentTime: number;
  offsetMs?: number;
  className?: string;
}) {
  const [material, setMaterial] = useState(() => {
    try { const value = localStorage.getItem("biu.lyric.material"); return ["light", "water", "aurora"].includes(value ?? "") ? value! : "light"; }
    catch { return "light"; }
  });
  const parsed = useMemo(() => lines ?? parseTimedLyrics(text), [lines, text]);
  const now = currentTime * 1000 + (Number.isFinite(offsetMs) ? offsetMs : 0);
  const line = activeLyric(parsed, now);
  const active = line?.words?.findLastIndex(word => word.time <= now) ?? -1;
  return (
    <div className="lyric-material" data-material={material}>
      {parsed.length > 0 && <select aria-label="歌词材质" value={material} onChange={event => {
        const value = event.target.value;
        setMaterial(value);
        try { localStorage.setItem("biu.lyric.material", value); } catch { /* Storage can be unavailable; keep the current selection. */ }
      }}>
        <option value="light">柔光</option><option value="water">水纹</option><option value="aurora">极光</option>
      </select>}
    <div
      className={`timed-lyrics-3d ${className}`}
      title={line?.text}
      aria-label={line?.text}
      data-timing={line?.words ? "word" : "line"}
    >
      {line?.words
        ? line.words.map((word, index) => (
            <span
              key={index}
              aria-hidden="true"
              data-state={index === active ? "active" : index < active ? "past" : "future"}
            >
              {word.text}
            </span>
          ))
        : line?.text}
    </div>
    </div>
  );
}
