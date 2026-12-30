import { useEffect } from "react";

import { createBroadcastChannel, type MiniPlayerCommandFromMini, type MiniPlayerMessageFromMain } from "@/common/utils/mini-player";
import { usePlayProgress } from "@/store/play-progress";

import { usePlayState } from "./play-state";

let companionChannel: BroadcastChannel | undefined;

export function sendCompanionCommand(type: MiniPlayerCommandFromMini, state?: { currentTime: number; playId?: string; cid?: string | null } | { volume: number }) {
  companionChannel?.postMessage({ from: "mini", data: { type, state }, ts: Date.now() });
}

export function seekCompanion(currentTime: number, playId?: string, cid?: string) {
  const current = usePlayState.getState();
  if (current.playId !== playId || current.lyricTrack?.cid !== cid || !Number.isFinite(currentTime)) return;
  sendCompanionCommand("seek", { currentTime, playId, cid: cid ?? null });
}

export function useCompanionSync({ deferWhenHidden = false } = {}) {
  useEffect(() => {
    const channel = createBroadcastChannel();
    companionChannel = channel;
    // Each broadcast contains the complete player state. While the inline window is
    // hidden, keep only the latest snapshot without driving lyrics or cover decoding.
    let pending: MiniPlayerMessageFromMain["state"] | undefined;
    const apply = (snapshot: MiniPlayerMessageFromMain["state"]) => {
      pending = undefined;
      const { currentTime, rate, ...state } = snapshot;
      usePlayState.getState().update({ ...state, rate: typeof rate === "number" && rate > 0 && Number.isFinite(rate) ? rate : 1 });
      if (Number.isFinite(currentTime)) usePlayProgress.getState().setCurrentTime(currentTime);
    };
    const resume = () => {
      if (document.hidden) return;
      if (pending) apply(pending);
      else if (!usePlayState.getState().hasSnapshot) sendCompanionCommand("init");
    };
    channel.onmessage = ({ data }: MessageEvent<MiniPlayerMessageFromMain>) => {
      if (data?.from !== "main" || !data.state) return;
      if (deferWhenHidden && document.hidden) pending = data.state;
      else apply(data.state);
    };
    if (deferWhenHidden) document.addEventListener("visibilitychange", resume);
    sendCompanionCommand("init");
    return () => {
      if (deferWhenHidden) document.removeEventListener("visibilitychange", resume);
      channel.close();
      if (companionChannel === channel) companionChannel = undefined;
    };
  }, [deferWhenHidden]);
}
