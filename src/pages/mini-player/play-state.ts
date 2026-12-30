import { create } from "zustand";

import type { PlayMode } from "@/common/constants/audio";
import type { LyricTrack } from "@/components/current-lyric";

interface State {
  isPlaying: boolean;
  rate?: number;
  isSingle: boolean;
  title?: string;
  artist?: string;
  cover?: string;
  duration: number;
  volume: number;
  isMuted: boolean;
  playMode?: PlayMode;
  playId?: string;
  lyricTrack?: LyricTrack;
}

interface CompanionStore extends State {
  hasSnapshot: boolean;
  update: (state: State) => void;
}

export const usePlayState = create<CompanionStore>(set => ({
  hasSnapshot: false,
  isPlaying: false,
  rate: 1,
  isSingle: false,
  duration: 0,
  volume: 0.75,
  isMuted: false,
  update: state => set({ ...state, hasSnapshot: true }),
}));
