import { create } from "zustand";
import { addToast } from "@heroui/react";
import { usePlayList, type PlayData } from "@/store/play-list";

interface Removal {
  original: PlayData[];
  kept: PlayData[];
  nextId?: string;
  playId?: string;
  count: number;
  expiresAt: number;
}

// One in-memory undo, shared by the drawer and the sidebar. Never persist playback URLs here.
const useUndo = create<{ removal?: Removal }>(() => ({}));
let expire: ReturnType<typeof setTimeout> | undefined;
let unsubscribe: (() => void) | undefined;

function discard() {
  clearTimeout(expire);
  unsubscribe?.();
  unsubscribe = undefined;
  useUndo.setState({ removal: undefined });
}

function unchanged(kept: PlayData[], current: PlayData[]) {
  return kept === current || (kept.length === current.length && kept.every((row, i) => {
    const next = current[i];
    return row.id === next.id && row.bvid === next.bvid && row.cid === next.cid &&
      row.sid === next.sid && row.source === next.source;
  }));
}

export function removeFromQueue(ids: string[]) {
  const before = usePlayList.getState();
  before.removeItems(ids);
  const after = usePlayList.getState();
  const count = before.list.length - after.list.length;
  if (count <= 0) return;
  discard();
  useUndo.setState({ removal: {
    original: before.list, kept: after.list, count, expiresAt: Date.now() + 30000, playId: before.playId, nextId: before.nextId,
  } });
  unsubscribe = usePlayList.subscribe((state, previous) => {
    if (state.list !== previous.list && !unchanged(after.list, state.list)) discard();
  });
  expire = setTimeout(discard, 30000);
}

function restore() {
  const { removal } = useUndo.getState();
  const state = usePlayList.getState();
  discard();
  if (!removal || Date.now() >= removal.expiresAt) {
    addToast({ title: "撤销时间已过", color: "warning" });
    return;
  }
  if (!unchanged(removal.kept, state.list)) {
    addToast({ title: "队列已变化，未覆盖当前列表", color: "warning" });
    return;
  }
  // Preserve any media metadata refreshed while the undo was available.
  const live = new Map(state.list.map(row => [row.id, row]));
  const list = removal.original.map(row => live.get(row.id) ?? row);
  const restoreNext = state.playId && state.playId === removal.playId && !state.nextId &&
    removal.nextId && !live.has(removal.nextId) && list.some(row => row.id === removal.nextId && !row.importNeedsSelection);
  usePlayList.setState({ list, nextId: restoreNext ? removal.nextId : state.nextId });
  addToast({ title: `已恢复 ${removal.count} 首，播放状态保持不变`, color: "success" });
}

export function QueueUndo() {
  const count = useUndo(state => state.removal?.count);
  if (!count) return null;
  return (
    <div className="bg-primary/10 flex shrink-0 items-center justify-between rounded-lg px-3 py-1.5 text-xs" role="status">
      <span>已移除 {count} 首 · 30 秒内可撤销</span>
      <button type="button" className="text-primary font-medium" onClick={restore}>撤销</button>
    </div>
  );
}
