import { bindAudioOutput } from "@/components/audio-output/controller";
import { addToast } from "@heroui/react";
import { shuffle } from "es-toolkit/array";
import { uniqueId } from "es-toolkit/compat";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { immer } from "zustand/middleware/immer";

import { getPlayModeList, PlayMode } from "@/common/constants/audio";
import { getAudioUrl, getDashUrl, isUrlValid } from "@/common/utils/audio";
import { beginPlayReport, endPlayReport, reportHeartbeat } from "@/common/utils/play-report";
import { stripHtml } from "@/common/utils/str";
import { formatUrlProtocol } from "@/common/utils/url";
import { getAudioSongInfo } from "@/service/audio-song-info";
import { getWebInterfaceView } from "@/service/web-interface-view";

import { usePlayProgress } from "./play-progress";
import { linkedFile, resolveLinkedSource, useLocalSources } from "./local-source";

export type PlayDataType = "mv" | "audio";

export interface PlayData {
  /** Imported legacy reference with no unambiguous part; never guess the first CID. */
  importNeedsSelection?: boolean;
  id: string;
  /** 视频标题 */
  title: string;
  /** 类型 */
  type: PlayDataType;
  /** 视频id */
  bvid?: string;
  /** 音频id */
  sid?: number;
  /** 视频aid,部分视频操作需要，例如收藏 */
  aid?: string;
  /** 视频分集id */
  cid?: string;
  /** 视频封面 */
  cover?: string;
  /** UP name */
  ownerName?: string;
  /** up mid */
  ownerMid?: number;
  /** 是否为多集视频 */
  hasMultiPart?: boolean;
  /** 分集标题 */
  pageTitle?: string;
  /** 分集封面 */
  pageCover?: string;
  /** 分集id */
  pageIndex?: number;
  /** 视频总分集数 */
  totalPage?: number;
  /** 视频时长 单位为秒 */
  duration?: number;
  /** 视频音频url */
  audioUrl?: string;
  /** 视频url */
  videoUrl?: string;
  /** 是否为无损音频 */
  isLossless?: boolean;
  /** 是否为杜比音频 */
  isDolby?: boolean;
  /** 来源 */
  source?: "local" | "online";
}

interface State {
  // 播放/暂停
  isPlaying: boolean;
  // 静音
  isMuted: boolean;
  // 音量 0-1
  volume: number;
  // 播放模式
  playMode: PlayMode;
  // 播放速率（0.5x - 2.0x）
  rate: number;
  // 总时长（秒）
  duration: number | undefined;
  /** 播放队列 */
  list: PlayData[];
  /** 当前播放视频id */
  playId?: string;
  /** 下一个播放视频id */
  nextId?: string;
  /** 是否在随机播放模式下保持视频分集顺序 */
  shouldKeepPagesOrderInRandomPlayMode: boolean;
}

export interface PlayItem {
  type: PlayDataType;
  id?: string;
  source?: "local" | "online";
  audioUrl?: string;
  title: string;
  bvid?: string;
  cid?: string;
  aid?: string;
  sid?: number;
  cover?: string;
  ownerName?: string;
  ownerMid?: number;
}

interface Action {
  togglePlay: () => void;
  toggleMute: () => void;
  setVolume: (volume: number) => void; // 0-1
  togglePlayMode: () => void;
  setRate: (rate: number) => void; // 0.5-2.0
  seek: (s: number) => void;
  setShouldKeepPagesOrderInRandomPlayMode: (shouldKeep: boolean) => void;

  init: VoidFunction;
  play: (params: PlayItem) => Promise<void>;
  playListItem: (id: string) => Promise<void>;
  playList: (items: PlayItem[], keepQueue?: boolean) => Promise<void>;
  addToNext: (item: PlayItem) => Promise<"queued" | "already-next" | "current" | "started" | "failed">;
  addList: (items: PlayItem[]) => number;
  removeItems: (ids: string[]) => void;
  delPage: (id: string) => void;
  del: (id: string) => void;
  clear: () => void;
  next: () => Promise<void>;
  prev: () => Promise<void>;

  getAudio: () => HTMLAudioElement;
  getPlayItem: () => PlayData | undefined;
}

const idGenerator = () => `${Date.now()}${uniqueId()}`;

const getMVData = async (bvid: string) => {
  const res = await getWebInterfaceView({ bvid });
  const hasMultiPart = (res?.data?.pages?.length ?? 0) > 1;

  return (
    res?.data?.pages?.map(item => ({
      id: idGenerator(),
      type: "mv" as PlayDataType,
      bvid,
      aid: String(res?.data?.aid),
      cid: String(item.cid),
      title: res?.data?.title,
      cover: formatUrlProtocol(res?.data?.pic),
      ownerName: res?.data?.owner?.name,
      ownerMid: res?.data?.owner?.mid,
      hasMultiPart,

      pageIndex: item.page,
      pageTitle: hasMultiPart ? item.part : res?.data?.title,
      pageCover: hasMultiPart
        ? formatUrlProtocol(item.first_frame || res?.data?.pic)
        : formatUrlProtocol(res?.data?.pic),
      totalPage: res?.data?.pages?.length,
      duration: item.duration,
    })) || []
  );
};

const getAudioData = async (sid: number) => {
  const res = await getAudioSongInfo({ sid });

  return [
    {
      id: idGenerator(),
      type: "audio" as PlayDataType,
      sid,
      title: res?.data?.title || "",
      cover: formatUrlProtocol(res?.data?.cover || ""),
      duration: res?.data?.duration || 0,
      ownerName: res?.data?.author || "",
      ownerMid: res?.data?.uid || 0,
    },
  ];
};

const toastError = (title: string) => {
  addToast({
    title,
    color: "danger",
  });
};

const sanitizeTitle = (title: string) => stripHtml(title);

const handlePlayError = (error: any) => {
  const errorMsg = error?.message || error?.name || "";
  if (!errorMsg.includes("interrupted") && !errorMsg.includes("NotAllowed")) {
    toastError(error instanceof Error ? error.message : "获取播放链接失败");
  }
};

const updateMediaSession = ({ title, artist, cover }: { title: string; artist?: string; cover?: string }) => {
  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title,
      artist,
      artwork: cover ? [{ src: cover }] : [],
    });
  }
};

const createAudio = (): HTMLAudioElement => {
  const audio = new Audio();
  audio.preload = "metadata";
  audio.controls = false;
  audio.crossOrigin = "anonymous";
  return audio;
};

export const audio = createAudio();
bindAudioOutput(audio);

const updatePlaybackState = () => {
  if ("mediaSession" in navigator) {
    navigator.mediaSession.playbackState = audio.paused ? "paused" : "playing";
  }

  if (window.electron && window.electron.updatePlaybackState) {
    window.electron.updatePlaybackState(!audio.paused);
  }
};

// Increment on every playback intent, including A → B → A and pause during loading.
let playbackRevision = 0;
let loadingRevision: number | undefined;
let selectionRevision = 0;

const updatePositionState = () => {
  if ("mediaSession" in navigator) {
    const dur = audio.duration;
    if (Number.isFinite(dur) && dur > 0) {
      navigator.mediaSession.setPositionState({
        duration: dur,
        playbackRate: audio.playbackRate,
        position: Math.min(dur, Math.max(0, audio.currentTime)),
      });
    }
  }
};

export const isSame = (
  item1?: { type: "mv" | "audio"; sid?: number; bvid?: string; cid?: string; source?: "local" | "online"; id?: string },
  item2?: { type: "mv" | "audio"; sid?: number; bvid?: string; cid?: string; source?: "local" | "online"; id?: string },
) => {
  if (!item1 || !item2) {
    return false;
  }
  if (item1.source === "local" || item2.source === "local") {
    return Boolean(item1.id) && Boolean(item2.id) && item1.id === item2.id;
  }
  if (item1.type !== item2.type) {
    return false;
  }
  if (item1.type === "mv") {
    return Boolean(item1.bvid) && Boolean(item2.bvid) && item1.bvid === item2.bvid &&
      (!item1.cid || !item2.cid || item1.cid === item2.cid);
  }
  if (item1.type === "audio") {
    return item1.sid !== undefined && item2.sid !== undefined && item1.sid === item2.sid;
  }
  return false;
};

function matchesSelection(row: PlayData, item: PlayItem) {
  return !row.importNeedsSelection && (!item.cid || item.cid === row.cid) && isSame(row, item);
}

function queueEntry(item: PlayItem): PlayData {
  return {
    ...item,
    title: sanitizeTitle(item.title),
    cover: item.cover ? formatUrlProtocol(item.cover) : undefined,
    id: item.source === "local" && item.id ? item.id : idGenerator(),
  };
}

const shouldReportPlayRecord = (item?: PlayData) =>
  item?.type === "mv" && item.source !== "local" && item.id !== useLocalSources.getState().playingId;

export const usePlayList = create<State & Action>()(
  persist(
    immer((set, get) => {
      return {
        isPlaying: false,
        isMuted: false,
        volume: 0.5,
        playMode: PlayMode.Loop,
        rate: 1,
        duration: undefined,
        shouldKeepPagesOrderInRandomPlayMode: true,
        list: [],
        init: async () => {
          if (audio) {
            audio.volume = get().volume;
            audio.muted = get().isMuted;
            audio.playbackRate = get().rate;
            audio.loop = get().playMode === PlayMode.Single;

            audio.ondurationchange = () => {
              const dur = audio.duration;
              if (!Number.isNaN(dur) && dur !== Infinity) {
                set({ duration: Math.round(dur * 100) / 100 });
                updatePositionState();
              }
            };

            audio.ontimeupdate = () => {
              const currentTime = Math.round(audio.currentTime * 100) / 100;
              usePlayProgress.getState().setCurrentTime(currentTime);
              const playItem = get().getPlayItem?.();
              if (shouldReportPlayRecord(playItem)) {
                void reportHeartbeat(playItem, currentTime, audio.duration, 0);
              }
            };

            audio.onseeked = () => {
              updatePositionState();
            };

            audio.onratechange = () => {
              updatePositionState();
            };

            audio.onplay = () => {
              set({ isPlaying: true });
              updatePlaybackState();
              updatePositionState();
              const playItem = get().getPlayItem?.();
              if (shouldReportPlayRecord(playItem)) {
                void reportHeartbeat(playItem, audio.currentTime, audio.duration, 1);
              }
            };

            audio.onpause = () => {
              set({ isPlaying: false });
              updatePlaybackState();
              updatePositionState();
              const playItem = get().getPlayItem?.();
              if (shouldReportPlayRecord(playItem)) {
                void reportHeartbeat(playItem, audio.currentTime, audio.duration, 2);
              }
            };

            audio.onended = () => {
              if (get().playMode === PlayMode.Single) {
                return;
              }

              const playItem = get().getPlayItem?.();
              if (shouldReportPlayRecord(playItem)) {
                void reportHeartbeat(playItem, audio.duration, audio.duration, 4);
                endPlayReport();
              }

              const currentIndex = get().list.findIndex(item => item.id === get().playId);
              if (get().playMode === PlayMode.Sequence && !get().list.slice(currentIndex + 1).some(row => !row.importNeedsSelection)) {
                audio.currentTime = 0;
                audio.pause();
                return;
              }

              get().next();
            };

            if ("mediaSession" in navigator) {
              navigator.mediaSession.setActionHandler("play", () => { if (audio.paused && loadingRevision !== playbackRevision) void get().togglePlay(); });
              navigator.mediaSession.setActionHandler("pause", () => { if (!audio.paused || loadingRevision === playbackRevision) void get().togglePlay(); });
              navigator.mediaSession.setActionHandler("previoustrack", () => get().prev());
              navigator.mediaSession.setActionHandler("nexttrack", () => {
                if (get().list.length > 1) {
                  get().next();
                }
              });
              navigator.mediaSession.setActionHandler("seekto", details => {
                if (details.seekTime) get().seek(Math.round(details.seekTime * 100) / 100);
                updatePositionState();
              });
              navigator.mediaSession.setActionHandler("seekbackward", details => {
                const offset = details?.seekOffset || 10;
                get().seek(Math.round((audio.currentTime - offset) * 100) / 100);
              });
              navigator.mediaSession.setActionHandler("seekforward", details => {
                const offset = details?.seekOffset || 10;
                get().seek(Math.round((audio.currentTime + offset) * 100) / 100);
              });
            }

            const { list, nextId, playId } = get();
            if (nextId && !list.some(item => item.id === nextId && !item.importNeedsSelection)) set({ nextId: undefined });
            if (playId && !list.some(item => item.id === playId && !item.importNeedsSelection)) {
              set({ playId: undefined });
            } else if (playId) {
              await loadCurrentTrack("restore");
            }
          }
        },
        toggleMute: () => {
          if (audio) {
            audio.muted = !audio.muted;
          }
          set(s => ({ isMuted: !s.isMuted }));
        },
        setVolume: volume => {
          if (audio) {
            audio.volume = volume;
          }
          set(state => {
            state.volume = volume;
          });
        },
        togglePlayMode: () => {
          const playModeList = getPlayModeList();
          const currentIndex = playModeList.findIndex(item => item.value === get().playMode);
          const nextIndex = (currentIndex + 1) % playModeList.length;
          const nextPlayMode = playModeList[nextIndex].value;

          if (audio) {
            audio.loop = nextPlayMode === PlayMode.Single;
          }
          set(state => {
            state.playMode = nextPlayMode;
          });
        },
        setRate: rate => {
          if (audio) {
            audio.playbackRate = rate;
          }
          set(state => {
            state.rate = rate;
          });
        },
        seek: s => {
          usePlayProgress.getState().setCurrentTime(s);
          if (audio) {
            audio.currentTime = s;
          }
        },
        togglePlay: async () => {
          selectionRevision++;
          if (!get().getPlayItem()) return;
          if (audio.paused && loadingRevision !== playbackRevision) {
            await loadCurrentTrack("resume");
          } else {
            playbackRevision++;
            audio.pause();
            set({ isPlaying: false });
          }
        },
        setShouldKeepPagesOrderInRandomPlayMode: shouldKeep => {
          set({ shouldKeepPagesOrderInRandomPlayMode: shouldKeep });
        },
        play: async item => {
          const request = ++selectionRevision;
          const existing = get().list.find(row => matchesSelection(row, item));
          if (existing) return get().playListItem(existing.id);
          if (loadingRevision === playbackRevision) playbackRevision++;
          let entries = [queueEntry(item)];
          try {
            if (item.source !== "local" && !linkedFile(entries[0]) && (!item.cover || !item.ownerName || !item.ownerMid)) {
              if (item.type === "mv" && item.bvid && !item.cid) entries = await getMVData(item.bvid);
              if (item.type === "audio" && item.sid) entries = await getAudioData(item.sid);
            }
          } catch (error) {
            if (request === selectionRevision) handlePlayError(error);
            return;
          }
          if (request !== selectionRevision) return;
          if (!entries.length) { toastError("播放失败：无法获取播放信息"); return; }
          set(state => {
            state.list.push(...entries);
            state.playId = entries[0].id;
          });
        },
        playListItem: async id => {
          const row = get().list.find(item => item.id === id);
          if (!row) return;
          if (row.importNeedsSelection) { toastError("备份缺少准确分集 CID，请补全资料后再播放"); return; }
          selectionRevision++;
          if (get().playId === id) {
            if (audio.paused && loadingRevision !== playbackRevision) await loadCurrentTrack("resume");
            return;
          }
          set(state => {
            state.playId = id;
            if (state.nextId === id) state.nextId = undefined;
          });
        },
        playList: async (items, keepQueue = false) => {
          if (!items.length) return;
          const { list, playId } = get();
          const selected: PlayData[] = [];
          const used = new Set<string>();
          const targets = new Set<string>();
          for (const item of items) {
            const target = item.source === "local" ? "local:" + item.id
              : item.type === "mv" ? "mv:" + item.bvid + ":" + (item.cid ?? "") : "audio:" + item.sid;
            if (targets.has(target)) continue;
            targets.add(target);
            const match = keepQueue ? (list.find(row => row.id === item.id && matchesSelection(row, item))
              ?? list.find(row => matchesSelection(row, item))) : undefined;
            const row = match ?? queueEntry(item);
            if (used.has(row.id) || row.importNeedsSelection) continue;
            used.add(row.id);
            selected.push(row);
          }
          if (!selected.length) return;
          selectionRevision++;
          const remaining = keepQueue ? list.filter(row => !used.has(row.id)) : [];
          set({ list: [...selected, ...remaining], playId: selected[0].id, nextId: undefined });
          if (playId === selected[0].id && audio.paused && loadingRevision !== playbackRevision) {
            await loadCurrentTrack("resume");
          }
        },
        next: async () => {
          selectionRevision++;
          const { playMode, list, playId, nextId, shouldKeepPagesOrderInRandomPlayMode } = get();
          if (!list.length || !playId) return;
          const current = get().getPlayItem();
          const available = list.filter(row => !row.importNeedsSelection);
          if (!available.length) { audio.pause(); toastError("没有可播放的歌曲，请先补全分集"); return; }
          let next = available.find(row => row.id === nextId && row.id !== playId);
          if (nextId) set({ nextId: undefined });
          if (!next && playMode === PlayMode.Random) {
            if (shouldKeepPagesOrderInRandomPlayMode && current?.pageIndex) {
              next = available.find(row => row.bvid === current.bvid && row.pageIndex === current.pageIndex! + 1);
            }
            next ??= shuffle(available.filter(row => row.id !== playId))[0];
          }
          const index = available.findIndex(row => row.id === playId);
          next ??= available[(index + 1) % available.length];
          if (next.id === playId) {
            get().seek(0);
            if (audio.paused) await get().playListItem(next.id);
            return;
          }
          await get().playListItem(next.id);
        },
        prev: async () => {
          selectionRevision++;
          const { playId, list } = get();
          const available = list.filter(row => !row.importNeedsSelection);
          if (!available.length || !playId) return;
          const index = available.findIndex(row => row.id === playId);
          await get().playListItem(available[index > 0 ? index - 1 : available.length - 1].id);
        },
        addToNext: async candidate => {
          const { type, bvid, cid, sid, source, cover, ownerName, ownerMid } = candidate;
          const place = (newItems: PlayData[] = []) => {
            const { playId, nextId, list } = get();
            if (isSame(candidate, list.find(item => item.id === playId))) return "current" as const;
            if (isSame(candidate, list.find(item => item.id === nextId))) return "already-next" as const;
            const existing = list.find(item => matchesSelection(item, candidate));
            const items = existing ? [existing] : newItems;
            if (!items.length) return "failed" as const;
            if (!list.length) {
              set({ playId: items[0].id, list: items });
              return "started" as const;
            }
            const queue = existing ? list.filter(item => item.id !== existing.id) : [...list];
            const active = queue.findIndex(item => item.id === playId);
            queue.splice(active + 1, 0, ...items);
            set({ list: queue, nextId: items[0].id });
            return "queued" as const;
          };
          const existing = place();
          if (existing !== "failed") return existing;

          let nextPlayItem = [queueEntry(candidate)];
          try {
            if (source !== "local" && (!cover || !ownerName || !ownerMid)) {
              if (type === "mv" && bvid && !cid) nextPlayItem = await getMVData(bvid);
              if (type === "audio" && sid) nextPlayItem = await getAudioData(sid);
            }
          } catch {
            return "failed";
          }
          // The user may have switched songs or edited the queue while details loaded.
          return place(nextPlayItem);
        },
        addList: items => {
          const { list } = get();
          const additions: PlayData[] = [];
          for (const item of items) {
            if (list.some(row => matchesSelection(row, item)) || additions.some(row => matchesSelection(row, item))) continue;
            additions.push(queueEntry(item));
          }
          if (additions.length) set(list.length ? { list: [...list, ...additions] } : { list: additions, playId: additions[0].id, nextId: undefined });
          return additions.length;
        },
        delPage: id => get().removeItems([id]),
        del: id => get().removeItems([id]),
        removeItems: ids => {
          const { list, playId, nextId } = get();
          const remove = new Set(ids);
          const kept = list.filter(row => !remove.has(row.id));
          if (kept.length === list.length) return;
          if (!kept.length) { get().clear(); return; }
          const queued = kept.find(row => row.id === nextId && !row.importNeedsSelection);
          if (!playId || !remove.has(playId)) {
            set({ list: kept, nextId: queued?.id });
            return;
          }
          const index = list.findIndex(row => row.id === playId);
          const next = queued ?? list.slice(index + 1).find(row => !remove.has(row.id) && !row.importNeedsSelection)
            ?? kept.find(row => !row.importNeedsSelection);
          set({ list: kept, playId: next?.id, nextId: undefined });
        },
        clear: () => {
          selectionRevision++;
          playbackRevision++;
          if (!audio.paused) audio.pause();
          audio.src = "";
          set(state => {
            state.isPlaying = false;
            state.duration = undefined;
            state.list = [];
            state.playId = undefined;
            state.nextId = undefined;
          });
          usePlayProgress.getState().setCurrentTime(0);
        },
        getPlayItem: () => {
          const { playId, list } = get();
          const playItem = list.find(item => item.id === playId);
          return playItem;
        },
        getAudio: () => audio,
      };
    }),
    {
      name: "play-list-store",
      partialize: state => ({
        isMuted: state.isMuted,
        volume: state.volume,
        playMode: state.playMode,
        rate: state.rate,
        duration: state.duration,
        list: state.list,
        playId: state.playId,
        nextId: state.nextId,
        shouldKeepPagesOrderInRandomPlayMode: state.shouldKeepPagesOrderInRandomPlayMode,
      }),
    },
  ),
);

// Use one guarded path for startup, resume, track switches and expired URLs.
async function loadCurrentTrack(mode: "switch" | "restore" | "resume", networkOnly = false) {
  const item = usePlayList.getState().getPlayItem();
  if (!item) return;
  if (item.importNeedsSelection) { toastError("备份缺少准确分集 CID，请补全资料后再播放"); return; }
  const revision = ++playbackRevision;
  const current = () => revision === playbackRevision && usePlayList.getState().playId === item.id;
  if (mode !== "restore") loadingRevision = revision;
  try {
    let track = item;
    if (item.source !== "local" && item.type === "mv" && item.bvid && !item.cid) {
      const [first, ...others] = await getMVData(item.bvid);
      if (!current()) return;
      if (!first?.cid) throw new Error("无法获取视频分集");
      // Keep the selected row ID. Do not trigger a second playback subscription.
      track = { ...first, id: item.id };
      usePlayList.setState(state => {
        const index = state.list.findIndex(row => row.id === item.id);
        if (index < 0) return;
        const existing = new Set(state.list.filter(row => row.bvid === item.bvid).map(row => row.cid));
        state.list.splice(index, 1, track, ...others.filter(row => !existing.has(row.cid)));
      });
    }
    if (!current()) return;
    audio.onerror = null;
    const startTime = mode === "restore" ? usePlayProgress.getState().initCurrentTime()
      : mode === "resume" ? usePlayProgress.getState().currentTime : 0;
    const local = track.source === "local";
    const linked = networkOnly ? undefined : linkedFile(track);
    const wasLinked = useLocalSources.getState().playingId === track.id;
    const metadata = { title: track.pageTitle || track.title, artist: track.ownerName, cover: track.pageCover || track.cover };
    if (linked) {
      const fileUrl = await resolveLinkedSource(track, linked).catch(() => undefined);
      if (!current()) return;
      if (fileUrl) {
        // Retain the online identity for lyrics, favorites and the queue. Never persist the local URL on this row.
        if (!wasLinked) endPlayReport();
        useLocalSources.setState({ playingId: track.id });
        try {
          if (mode === "switch" || audio.src !== fileUrl || audio.error) {
            audio.src = fileUrl;
            audio.load();
          }
          audio.currentTime = startTime;
          updateMediaSession(metadata);
          if (mode === "restore") return;
          await audio.play();
          if (!current()) return;
          audio.onerror = () => {
            if (!current() || !audio.error || audio.error.code === 1 || audio.src !== fileUrl) return;
            addToast({ title: "本地音频无法继续播放，正在切换至网络来源", color: "warning" });
            void loadCurrentTrack("resume", true);
          };
          return;
        } catch (error) {
          if (!current()) return;
          const reason = (error as DOMException)?.name;
          if (reason === "AbortError" || reason === "NotAllowedError") throw error;
        }
      }
      if (mode !== "restore" && linked === linkedFile(track)) {
        addToast({ title: "关联文件不可用，正在尝试网络来源", color: "warning" });
      }
    }
    const switchingToNetwork = useLocalSources.getState().playingId === track.id;
    if (switchingToNetwork) useLocalSources.setState({ playingId: undefined });
    if ((mode === "switch" || (mode === "resume" && switchingToNetwork)) && shouldReportPlayRecord(track)) {
      void beginPlayReport(track);
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      let url = track.audioUrl;
      if (!local && (attempt || !isUrlValid(url))) {
        let patch: Partial<PlayData>;
        if (track.type === "mv" && track.bvid && track.cid) {
          const media = await getDashUrl(track.bvid, track.cid);
          patch = { audioUrl: media?.audioUrl, videoUrl: media?.videoUrl, isLossless: media?.isLossless, isDolby: media?.isDolby };
        } else if (track.type === "audio" && track.sid) {
          const media = await getAudioUrl(track.sid);
          patch = { audioUrl: media?.audioUrl, isLossless: media?.isLossless };
        } else throw new Error("歌曲缺少播放标识");
        if (!current()) return;
        url = patch.audioUrl;
        if (url) usePlayList.setState(state => {
          const row = state.list.find(row => row.id === item.id);
          if (row) Object.assign(row, patch);
        });
      }
      if (!current()) return;
      if (!url) throw new Error("无法获取音频播放链接");
      if (mode === "switch" || attempt || audio.src !== url) {
        audio.src = url;
        audio.load();
      }
      audio.currentTime = startTime;
      updateMediaSession(metadata);
      if (mode === "restore") return;
      try {
        await audio.play();
        return;
      } catch (error) {
        if (!current()) return;
        if (local || attempt || (error as DOMException)?.name !== "NotSupportedError") throw error;
      }
    }
  } catch (error) {
    if (current()) {
      usePlayList.setState({ isPlaying: false });
      handlePlayError(error);
    }
  } finally {
    if (loadingRevision === revision) loadingRevision = undefined;
  }
}

usePlayList.subscribe((state, prevState) => {
  if (state.playId === prevState.playId) return;
  selectionRevision++;
  playbackRevision++;
  if (!audio.paused) audio.pause();
  if (audio.src && Number.isFinite(audio.duration)) audio.currentTime = 0;
  usePlayProgress.getState().setCurrentTime(0);
  usePlayList.setState({ duration: undefined, isPlaying: false });
  const track = state.getPlayItem();
  audio.onerror = null;
  if (shouldReportPlayRecord(prevState.list.find(row => row.id === prevState.playId))) endPlayReport();
  if (useLocalSources.getState().playingId) useLocalSources.setState({ playingId: undefined });
  if (!track) return;
  void loadCurrentTrack("switch");
});
