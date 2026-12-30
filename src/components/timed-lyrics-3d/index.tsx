import { useMemo, type CSSProperties } from "react";
import { parseTimedLyrics, type TimedLyricLine, type TranslationTrack } from "./timing";
import { LyricWheel, StageLightfield } from "./wheel";
import { materials, useStageMaterial } from "./material";
import { useLyricPan, type ScrollingTextProps } from "./use-lyric-pan";
import "./style.css";

export { parseTimedLyrics } from "./timing";
export type { TimedLyricLine } from "./timing";

function StageText(props: Omit<ScrollingTextProps, "scroll"> & { translation?: boolean }) {
  const { text, words, translation } = props;
  const { viewport, content, trackStyle, active, progress, fadeStart, fadeEnd } =
    useLyricPan<HTMLDivElement>({ ...props, scroll: true, wrapBeforePan: true });
  return (
    <div ref={viewport} className={translation ? "focus-translation" : "timed-lyrics-3d"}
      data-timing={words?.length ? "word" : "line"} title={translation ? text : undefined}
      data-fade-start={fadeStart} data-fade-end={fadeEnd}>
      <div ref={content} className="focus-track" style={trackStyle}>
        {words?.length ? words.map((word, i) => (
          <span key={i} data-word="" aria-hidden="true" data-state={i === active ? "active" : i < active ? "past" : "future"}
            data-timed={i === active && progress !== undefined || undefined}
            style={i === active && progress !== undefined ? { "--stage-fill": progress + "%" } as CSSProperties : undefined}>
            {word.text}
          </span>
        )) : text}
      </div>
    </div>
  );
}

export function TimedLyrics3D({
  text, lines, currentTime, offsetMs = 0, className = "", translations, onSeek,
}: {
  text?: string | null;
  lines?: TimedLyricLine[];
  currentTime: number;
  offsetMs?: number;
  className?: string;
  translations?: TranslationTrack;
  onSeek?: (seconds: number) => void;
}) {
  const { material, changeMaterial } = useStageMaterial();
  const parsed = useMemo(() => lines ?? parseTimedLyrics(text), [lines, text]);
  const offset = Number.isFinite(offsetMs) ? offsetMs : 0;
  const now = Math.round(currentTime * 1000) + offset;
  if (!parsed.length) return null;
  return (
    <div className={`lyric-material ${className}`} data-material={material}>
      <select aria-label="歌词材质" value={material} onChange={event => changeMaterial(event.target.value)}>
        {Object.entries(materials).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
      <div className="focus-wheel">
        <StageLightfield material={material} />
        <LyricWheel lines={parsed} now={now} offset={offset} onSeek={onSeek} translations={translations}>
          {(line, position, secondary) => (
            <StageText translation={secondary} text={line.text} words={line.words} now={now}
              lineStart={line.time} lineEnd={parsed[position + 1]?.time} />
          )}
        </LyricWheel>
      </div>
    </div>
  );
}
