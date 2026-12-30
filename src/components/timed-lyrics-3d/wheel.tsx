import { memo, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { formatDuration } from "@/common/utils/time";
import { materials, type StageMaterial } from "./material";
import { cueIndexAt, translationAt, type TimedLyricLine, type TranslationTrack } from "./timing";
import { useLyricBrowse } from "./use-lyric-browse";
import "./wheel.css";
import "./lightfield.css";

// Keep each texture in place so quick material changes reverse the fade
// without resetting the cylinder or decoding any more artwork.
export const StageLightfield = memo(function StageLightfield({ material }: { material: StageMaterial }) {
  return (
    <div className="stage-lightfield" aria-hidden="true">
      {Object.keys(materials).map(name => (
        <i key={name} data-texture={name} data-lit={name === material} />
      ))}
    </div>
  );
});

interface Props {
  lines: TimedLyricLine[];
  now: number;
  offset: number;
  panel?: boolean;
  scrubbing?: boolean;
  translations?: TranslationTrack;
  preferTranslation?: boolean;
  onSeek?: (seconds: number) => void;
  children: (line: TimedLyricLine, position: number, secondary: boolean) => ReactNode;
}

function turnDuration(lines: TimedLyricLine[], index: number, now: number) {
  const next = lines[index + 1];
  if (index < 0 || !next) return "405ms";
  // A playback update may arrive well into a short cue. Leave at least the
  // final quarter of the remaining interval for reading the settled line.
  const span = next.time - lines[index].time;
  const budget = Math.max(0, Math.min(span * .45, (next.time - now) * .75));
  return `min(405ms, calc(${budget}ms / var(--lyric-rate, 1)))`;
}

// Two rows on either side of the current lyric and one offstage row per edge.
// Keys follow the lyric, so a line rotates through the center in either direction.
export function LyricWheel({ lines, now, offset, panel, scrubbing, translations, preferTranslation, onSeek, children }: Props) {
  const playing = cueIndexAt(lines, now);
  const browse = useLyricBrowse(lines, playing, Boolean(onSeek) && !scrubbing && lines.length > 1);
  const browsing = browse.position !== undefined;
  const index = browse.position ?? playing;
  const center = Math.max(0, index);
  // Snapshot the timing only on entry. Later word ticks must not retime the
  // turn, and a jump must already be marked when children measure their text.
  const [turn, setTurn] = useState(() => ({ lines, index, browsing, duration: turnDuration(lines, index, now), jump: false }));
  if (turn.lines !== lines || turn.index !== index || turn.browsing !== browsing) {
    const jump = turn.lines !== lines || Math.abs(center - Math.max(0, turn.index)) > 1;
    setTurn({ lines, index, browsing, duration: browsing ? "165ms" : turnDuration(lines, index, now), jump });
  }
  const rows = useMemo(() => {
    const first = Math.max(0, center - 3);
    return lines.slice(first, center + 4).map((line, i) => {
      const seconds = Math.max(0, (line.time - offset) / 1000);
      const translated = translationAt(translations, line.time);
      const primary = preferTranslation && translated ? translated : line;
      const secondary = preferTranslation ? undefined : translated;
      return { primary, secondary, position: first + i, seconds, time: formatDuration(seconds) };
    });
  }, [center, lines, offset, translations, preferTranslation]);
  return <>
    <div ref={browse.wheel} className={panel ? "lyric-wheel panel-lyrics" : "lyric-wheel"}
      data-browsing={browsing || undefined} data-waiting={index < 0} data-jump={turn.jump}
      data-dual-track={!preferTranslation && translations?.size ? true : undefined} style={{ "--row-duration": turn.duration } as CSSProperties}>
      {rows.map(({ primary, secondary, position, seconds, time }) => {
        const distance = position - center;
        const text = distance === 0 && secondary ? primary.text + " · " + secondary.text : primary.text;
        const hidden = Math.abs(distance) > 2;
        return (
          <button key={position} type="button" className={panel ? "panel-line" : "focus-row"} data-distance={distance}
            data-paired={secondary ? true : undefined}
            aria-current={position === playing ? "true" : undefined}
            aria-hidden={hidden} tabIndex={hidden ? -1 : 0} disabled={!onSeek || hidden}
            aria-label={onSeek ? "跳转到 " + time + "，" + text : text}
            title={onSeek ? time + " · " + text + (lines.length > 1 ? "（滚轮浏览，点击跳转）" : "") : text}
            onKeyDown={event => browse.onKeyDown(event, position)}
            onClick={() => {
              browse.follow();
              onSeek?.(seconds);
            }}>
            {distance === 0 && !browsing ? children(primary, position, false) : <div className="wheel-neighbor">{primary.text}</div>}
            {/* Keep the slot through a turn, but measure and animate words only at the front. */}
            {secondary && (
              <div className="wheel-secondary" aria-hidden="true">
                <div className="wheel-secondary-clip">
                  {distance === 0 && !browsing ? children(secondary, position, true) : <div className="wheel-neighbor">{secondary.text}</div>}
                </div>
              </div>
            )}
          </button>
        );
      })}
    </div>
    {browsing && (
      <button type="button" className="wheel-follow" onClick={() => browse.follow(true)}
        title="返回正在播放的歌词" onKeyDown={event => browse.onKeyDown(event, center)}>
        <time>{formatDuration(Math.max(0, (lines[center].time - offset) / 1000))}</time>
        <span>回到当前</span>
      </button>
    )}
  </>;
}
