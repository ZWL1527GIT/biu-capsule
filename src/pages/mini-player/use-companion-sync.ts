import { useEffect } from "react";

import { createBroadcastChannel, type MiniPlayerCommandFromMini, type MiniPlayerMessageFromMain } from "@/common/utils/mini-player";
import { usePlayProgress } from "@/store/play-progress";

import { usePlayState } from "./play-state";

let companionChannel: BroadcastChannel | undefined;

export function sendCompanionCommand(type: MiniPlayerCommandFromMini, state?: { currentTime: number } | { volume: number }) {
  companionChannel?.postMessage({ from: "mini", data: { type, state }, ts: Date.now() });
}

export function useCompanionSync() {
  useEffect(() => {
    const channel = createBroadcastChannel();
    companionChannel = channel;
    channel.onmessage = ({ data }: MessageEvent<MiniPlayerMessageFromMain>) => {
      if (data?.from !== "main" || !data.state) return;
      const { currentTime, ...state } = data.state;
      usePlayState.getState().update(state);
      if (Number.isFinite(currentTime)) usePlayProgress.getState().setCurrentTime(currentTime);
    };
    sendCompanionCommand("init");
    return () => {
      channel.close();
      if (companionChannel === channel) companionChannel = undefined;
    };
  }, []);
}
