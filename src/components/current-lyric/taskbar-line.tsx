import type { CSSProperties } from "react";
import type { TaskbarLayout } from "@shared/taskbar-layout";
import type { TimedLyricLine } from "../timed-lyrics-3d";
import { useLyricPan, type ScrollingTextProps } from "../timed-lyrics-3d/use-lyric-pan";

function ScrollingText(props: ScrollingTextProps) {
  const { text, words, scroll } = props;
  const { viewport, content, moving, fadeStart, fadeEnd, trackStyle, active, progress } = useLyricPan<HTMLSpanElement>(props);
  return (
    <span ref={viewport} className="taskbar-text-viewport" data-scroll={scroll} data-moving={moving} title={text}
      data-fade-start={fadeStart} data-fade-end={fadeEnd}>
      <span ref={content} className="taskbar-text-track" style={trackStyle}>
        {words?.length ? words.map((word, i) => (
          <span key={i} data-word="" data-reached={i <= active} data-active={i === active || undefined}
            data-timed={i === active && progress !== undefined || undefined}
            style={i === active && progress !== undefined ? { "--biu-word-fill": progress + "%" } as CSSProperties : undefined}>
            {word.text}
          </span>
        )) : text}
      </span>
    </span>
  );
}

export function TaskbarLine({ line, now, end, translation, mode, scroll }: {
  line: TimedLyricLine;
  now: number;
  end?: number;
  translation?: TimedLyricLine;
  mode: TaskbarLayout["text"];
  scroll: boolean;
}) {
  const primary = mode === "translated" && translation ? translation : line;
  const bilingual = mode === "bilingual" && Boolean(translation);
  return (
    <span className="taskbar-text" data-bilingual={bilingual}>
      <ScrollingText text={primary.text} words={primary.words}
        now={now} lineStart={primary.time} lineEnd={end} scroll={scroll} />
      {bilingual && translation && <ScrollingText text={translation.text} words={translation.words}
        now={now} lineStart={translation.time} lineEnd={end} scroll={scroll} />}
    </span>
  );
}
