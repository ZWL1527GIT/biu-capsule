import { useEffect, useState } from "react";

// Publish only the changed identity. Each window reads the authoritative cache itself.
const channelName = "biu-lyrics-changed";
export function notifyLyricsChanged(key: string) {
  if (typeof BroadcastChannel === "undefined") return;
  try {
    const channel = new BroadcastChannel(channelName);
    channel.postMessage(key);
    channel.close();
  } catch { /* Cache persistence succeeds even when this window is closing. */ }
}

export function useLyricChanges(bvid?: string, cid?: string) {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!bvid || !cid || typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(channelName);
    channel.onmessage = event => {
      if (event.data === bvid + "-" + cid) setRevision(old => old + 1);
    };
    return () => channel.close();
  }, [bvid, cid]);
  return revision;
}
