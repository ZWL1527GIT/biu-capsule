import { create } from "zustand";
import { persist } from "zustand/middleware";

/** 播放列表分组方式 */
export type GroupBy = "source" | "artist" | "custom";

/** 一个自定义分组 */
export interface PlaylistGroup {
  id: string;
  name: string;
  color: string;
}

interface PlaylistGroupsState {
  groups: PlaylistGroup[];
  /** songKey -> groupId，歌曲的分组归属 */
  assignments: Record<string, string>;
  groupBy: GroupBy;
  /** 切歌时左侧列表自动滚动到当前播放项 */
  autoFollow: boolean;
  /** 左侧面板是否折叠 */
  panelCollapsed: boolean;
}

interface PlaylistGroupsAction {
  addGroup: (name: string) => boolean;
  removeGroup: (id: string) => void;
  assignSong: (songKey: string, groupId: string | null) => void;
  setGroupBy: (value: GroupBy) => void;
  setAutoFollow: (value: boolean) => void;
  setPanelCollapsed: (value: boolean) => void;
}

export const GROUP_COLORS = ["#1ed760", "#f5a623", "#4aa3ff", "#ff6b81", "#a06bff", "#37d6c0", "#ff9f43", "#7d8cff"];

/**
 * 生成一首歌的稳定标识，和播放列表去重（uniqBy）的规则保持一致。
 * 这样自定义分组的归属不会因为同一首歌反复加入队列而丢失。
 */
export const songKeyOf = (item: {
  id?: string;
  type?: "mv" | "audio";
  bvid?: string;
  cid?: string;
  sid?: number;
  source?: "local" | "online";
}) => {
  if (item.source === "local") return `local:${item.id}`;
  if (item.type === "mv") return item.cid ? `mv:${item.bvid}:${item.cid}` : `mv:${item.bvid}`;
  return `audio:${item.sid}`;
};

// Existing BVID-only groups are inherited until a part is explicitly reassigned or removed.
export function groupOf(item: Parameters<typeof songKeyOf>[0], assignments: Record<string, string>) {
  return assignments[songKeyOf(item)] ?? (item.type === "mv" && item.cid ? assignments["mv:" + item.bvid] : undefined);
}

/**
 * 播放列表分组状态。用 zustand + persist 落到本地（localStorage），重启应用不丢。
 * 与 search-history.ts 使用相同的持久化方式。
 */
export const usePlaylistGroups = create<PlaylistGroupsState & PlaylistGroupsAction>()(
  persist(
    set => ({
      groups: [],
      assignments: {},
      groupBy: "source",
      autoFollow: true,
      panelCollapsed: false,

      addGroup: name => {
        const value = name.trim();
        if (!value) return false;
        let added = false;
        set(state => {
          if (state.groups.some(g => g.name === value)) return state;
          added = true;
          return {
            groups: [...state.groups, { id: `g_${Date.now()}`, name: value, color: GROUP_COLORS[state.groups.length % GROUP_COLORS.length] }],
          };
        });
        return added;
      },

      removeGroup: id =>
        set(state => {
          const assignments = { ...state.assignments };
          Object.keys(assignments).forEach(key => {
            if (assignments[key] === id) delete assignments[key];
          });
          return { groups: state.groups.filter(g => g.id !== id), assignments };
        }),

      assignSong: (songKey, groupId) =>
        set(state => {
          const assignments = { ...state.assignments };
          if (groupId) assignments[songKey] = groupId;
          else if (songKey.startsWith("mv:") && songKey.split(":").length === 3) assignments[songKey] = "";
          else delete assignments[songKey];
          return { assignments };
        }),

      setGroupBy: groupBy => set({ groupBy }),
      setAutoFollow: autoFollow => set({ autoFollow }),
      setPanelCollapsed: panelCollapsed => set({ panelCollapsed }),
    }),
    {
      name: "playlist-groups",
      partialize: state => ({
        groups: state.groups,
        assignments: state.assignments,
        groupBy: state.groupBy,
        autoFollow: state.autoFollow,
        panelCollapsed: state.panelCollapsed,
      }),
    },
  ),
);
