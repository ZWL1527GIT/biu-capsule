import { createContext, useContext } from "react";
import { LyricWheel } from "../timed-lyrics-3d/wheel";
import type { TaskbarLayout } from "@shared/taskbar-layout";
import type { TimedLyricLine, TranslationTrack } from "../timed-lyrics-3d/timing";
import { TaskbarLine } from "./taskbar-line";

// Scoped to one panel. Never publish a drag position to the playback store.
export const PanelPlayback = createContext<{
  preview?: number;
  seek?: (seconds: number) => void;
}>({});

interface Props {
  lyrics: TimedLyricLine[];
  now: number;
  offset: number;
  translations?: TranslationTrack;
  layout?: TaskbarLayout;
  onSeek?: (seconds: number) => void;
}

export function PanelLines({ lyrics, now, offset, translations, layout, onSeek }: Props) {
  const preferTranslation = layout?.text === "translated";
  const playback = useContext(PanelPlayback);
  const preview = playback.preview;
  const time = preview === undefined ? now : Math.round(preview * 1000) + offset;
  return (
    <LyricWheel panel lines={lyrics} now={time} offset={offset} scrubbing={preview !== undefined} onSeek={playback.seek ?? onSeek}
      translations={translations} preferTranslation={preferTranslation}>
      {(line, position) => (
        <TaskbarLine line={line} now={time} end={lyrics[position + 1]?.time} mode="original"
          scroll={layout?.scroll ?? true} />
      )}
    </LyricWheel>
  );
}
