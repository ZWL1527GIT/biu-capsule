import { useEffect } from "react";
import { create } from "zustand";
import { mergeTracks, type SavedTrack, trackKey } from "./tracks";

export interface Collection {
  id: string;
  name: string;
  tracks: SavedTrack[];
}

interface Snapshot {
  revision: number;
  lists: Collection[];
}
interface Library {
  snapshot?: Snapshot;
  busy: boolean;
  error?: string;
  undo?: { lists: Collection[]; label: string };
}

const useLibrary = create<Library>(() => ({ busy: false }));
const storageError = "无法读写本地歌单，请检查存储空间和应用权限。";

// A single read/write transaction covers both ends of a move. Only changed lists
// are written. The revision prevents an older window from overwriting newer edits.
async function access(before?: Snapshot, lists?: Collection[]) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("biu-local-collections", 1);
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(new Error(storageError));
    };
    request.onupgradeneeded = () => {
      request.result.createObjectStore("lists", { keyPath: "id" });
      request.result.createObjectStore("meta");
    };
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(new Error(storageError));
  });
  try {
    return await new Promise<Snapshot>((resolve, reject) => {
      const tx = db.transaction(["lists", "meta"], before ? "readwrite" : "readonly");
      const store = tx.objectStore("lists");
      const meta = tx.objectStore("meta");
      const version = meta.get("revision");
      let result: Snapshot;
      let error = storageError;
      tx.onabort = () => reject(new Error(error));
      tx.oncomplete = () => resolve(result);
      version.onsuccess = () => {
        const revision = version.result ?? 0;
        if (!before || !lists) {
          const read = store.getAll();
          read.onsuccess = () => {
            const order = meta.get("order");
            order.onsuccess = () => {
              const positions = new Map<string, number>((order.result ?? []).map((id: string, i: number) => [id, i]));
              const items: Collection[] = read.result;
              items.sort((a, b) => (positions.get(a.id) ?? 0) - (positions.get(b.id) ?? 0));
              result = { revision, lists: items };
            };
          };
          return;
        }
        if (revision !== before.revision) {
          error = "歌单已在其他窗口修改，请重新读取后再操作。";
          tx.abort();
          return;
        }
        const original = new Map(before.lists.map(list => [list.id, list]));
        for (const list of lists) {
          if (list !== original.get(list.id)) store.put(list);
          original.delete(list.id);
        }
        for (const id of original.keys()) store.delete(id);
        result = { revision: revision + 1, lists };
        meta.put(result.revision, "revision");
        meta.put(lists.map(list => list.id), "order");
      };
    });
  } finally {
    db.close();
  }
}

export async function refreshLibrary() {
  if (useLibrary.getState().busy) return;
  useLibrary.setState({ busy: true, error: undefined });
  try {
    const snapshot = await access();
    useLibrary.setState({ snapshot, undo: undefined });
  } catch {
    useLibrary.setState({ error: storageError });
  } finally {
    useLibrary.setState({ busy: false });
  }
}

export function useCollections() {
  const state = useLibrary();
  useEffect(() => {
    if (!useLibrary.getState().snapshot) void refreshLibrary();
  }, []);
  return state;
}

export async function commit(before: Snapshot, lists: Collection[], label?: string) {
  const state = useLibrary.getState();
  if (state.busy || before !== state.snapshot || state.error) throw new Error("歌单状态已变化，请稍后重试。");
  useLibrary.setState({ busy: true });
  try {
    const snapshot = await access(before, lists);
    useLibrary.setState({ snapshot, undo: label ? { lists: before.lists, label } : undefined });
  } catch (reason) {
    const error = reason instanceof Error && reason.message.startsWith("歌单已") ? reason.message : storageError;
    useLibrary.setState({ error });
    throw new Error(error);
  } finally {
    useLibrary.setState({ busy: false });
  }
}

export function checkedName(name: string, lists: Collection[], except?: string) {
  const clean = name.trim();
  if (!clean || clean.length > 48) throw new Error("请输入 1 到 48 个字符的歌单名。");
  const normalized = (value: string) => value.normalize("NFKC").toLowerCase();
  if (lists.some(list => list.id !== except && normalized(list.name) === normalized(clean))) {
    throw new Error("已有同名歌单，请更换名称或选择已有歌单。");
  }
  return clean;
}

export async function saveTracks(before: Snapshot, name: string, targetId: string, songs: SavedTrack[]) {
  const target = before.lists.find(list => list.id === targetId);
  if (targetId && !target) throw new Error("目标歌单已不存在。");
  const current = target?.tracks ?? [];
  const tracks = mergeTracks(current, songs);
  const saved = target ? { ...target, tracks } : {
    id: crypto.randomUUID(), name: checkedName(name, before.lists), tracks,
  };
  if (!target || tracks !== current) {
    const next = target ? before.lists.map(list => list === target ? saved : list) : [saved, ...before.lists];
    await commit(before, next, target ? "添加歌曲" : "新建歌单");
  }
  return { saved, count: tracks.length - current.length };
}

export function transferTracks(lists: Collection[], source: Collection, ids: Set<string>, targetId: string, move: boolean) {
  const target = lists.find(list => list.id === targetId);
  if (!target || target === source) throw new Error("请选择另一个歌单。");
  const selected = source.tracks.filter(track => ids.has(trackKey(track)));
  const tracks = mergeTracks(target.tracks, selected);
  const added = tracks.length - target.tracks.length;
  const next = lists.map(list => {
    if (list === target) return { ...target, tracks };
    if (list !== source || !move) return list;
    return { ...source, tracks: source.tracks.filter(track => !ids.has(trackKey(track))) };
  });
  return { next, added, duplicates: selected.length - added };
}
