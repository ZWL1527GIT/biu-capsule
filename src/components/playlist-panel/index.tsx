import { useSettings } from "@/store/settings";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { addToast, Button, Checkbox, Dropdown, DropdownItem, DropdownMenu, DropdownTrigger, Input, Switch } from "@heroui/react";
import {
  RiAddLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiDownloadLine,
  RiFocus3Line,
  RiFolderAddLine,
  RiFileSearchLine,
  RiMoreFill,
  RiMusic2Line,
  RiPlayFill,
} from "@remixicon/react";
import clx from "classnames";
import { uniqBy } from "es-toolkit/array";

import { openBiliVideoLink } from "@/common/utils/url";
import DiscoverPanel from "@/components/discover-panel";
import Image from "@/components/image";
import IconButton from "@/components/icon-button";
import { getMenus } from "@/components/music-playlist-drawer/menu";
import { useModalStore } from "@/store/modal";
import { songKeyOf, usePlaylistGroups, type GroupBy } from "@/store/playlist-groups";
import { isSame, usePlayList, type PlayData } from "@/store/play-list";
import { useUser } from "@/store/user";
import { getPlayerPagelist } from "@/service/player-pagelist";
import { planBatchDownload } from "./batch-download";

interface GroupSection {
  key: string;
  color: string;
  items: PlayData[];
}

const GROUP_BY_LABEL: Record<GroupBy, string> = {
  source: "按来源",
  artist: "按UP主",
  custom: "自定义",
};

const formatDuration = (seconds?: number) => {
  if (!seconds || seconds < 0) return "";
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/**
 * 左侧固定播放列表面板。
 * 四个改造点：① 列表在左侧 ② 切歌自动跟随 ③ 自定义分组(本地保存) ④ 歌名两行完整显示。
 */
const PlaylistPanel = () => {
  const listWrapRef = useRef<HTMLDivElement>(null);

  const list = usePlayList(s => s.list);
  const playId = usePlayList(s => s.playId);
  const clear = usePlayList(s => s.clear);
  const playListItem = usePlayList(s => s.playListItem);
  const user = useUser(s => s.user);

  const groups = usePlaylistGroups(s => s.groups);
  const assignments = usePlaylistGroups(s => s.assignments);
  const groupBy = usePlaylistGroups(s => s.groupBy);
  const autoFollow = usePlaylistGroups(s => s.autoFollow);
  const panelCollapsed = usePlaylistGroups(s => s.panelCollapsed);
  const setGroupBy = usePlaylistGroups(s => s.setGroupBy);
  const setAutoFollow = usePlaylistGroups(s => s.setAutoFollow);
  const setPanelCollapsed = usePlaylistGroups(s => s.setPanelCollapsed);
  const addGroup = usePlaylistGroups(s => s.addGroup);
  const removeGroup = usePlaylistGroups(s => s.removeGroup);
  const assignSong = usePlaylistGroups(s => s.assignSong);

  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupMenu, setNewGroupMenu] = useState<string | null>(null);
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const [flashKey, setFlashKey] = useState<string | null>(null);
  const [collapsedKeys, setCollapsedKeys] = useState<Set<string>>(new Set());
  const [discoverOpen, setDiscoverOpen] = useState(false);
  /** 勾选的歌曲 key 集合（下载与删除共用） */
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());

  const [downloadingSelection, setDownloadingSelection] = useState(false);
  const downloadLock = useRef(false);

  const pureList = useMemo(() => uniqBy(list, item => songKeyOf(item)), [list]);
  const availableKeys = useMemo(() => new Set(pureList.map(songKeyOf)), [pureList]);

  // The queue can also be changed outside this panel.
  useEffect(() => {
    setSelectedKeys(previous => {
      if (!previous.size) return previous;
      const remaining = new Set([...previous].filter(key => availableKeys.has(key)));
      return remaining.size === previous.size ? previous : remaining;
    });
  }, [availableKeys]);

  const playItem = useMemo(() => list.find(item => item.id === playId), [list, playId]);

  const groupColorOf = useCallback(
    (key: string) => {
      if (groupBy === "custom") {
        const g = groups.find(x => x.name === key);
        if (g) return g.color;
        return key === "未分组" ? "bg-default-400" : "bg-primary";
      }
      if (key === "本地音乐") return "bg-default-400";
      return "bg-primary";
    },
    [groupBy, groups],
  );

  const sections = useMemo<GroupSection[]>(() => {
    const buckets = new Map<string, PlayData[]>();
    for (const item of pureList) {
      let key: string;
      if (groupBy === "source") {
        key = item.source === "local" ? "本地音乐" : item.type === "mv" ? "视频" : "音频";
      } else if (groupBy === "artist") {
        key = item.source === "local" ? "本地音乐" : item.ownerName || "未知UP主";
      } else {
        const gid = assignments[songKeyOf(item)];
        key = gid ? groups.find(g => g.id === gid)?.name || "未分组" : "未分组";
      }
      const bucket = buckets.get(key);
      if (bucket) bucket.push(item);
      else buckets.set(key, [item]);
    }

    const result = Array.from(buckets, ([key, items]) => ({ key, items, color: "" }));
    if (groupBy === "custom") {
      const order = [...groups.map(g => g.name), "未分组"];
      result.sort((a, b) => {
        const ia = order.indexOf(a.key);
        const ib = order.indexOf(b.key);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
    }
    return result;
  }, [pureList, groupBy, assignments, groups]);

  /** 滚动到当前播放项（自动跟随 & 手动定位共用） */
  const locateCurrent = useCallback(() => {
    if (!playItem) {
      addToast({ title: "当前没有正在播放的歌曲", color: "warning" });
      return;
    }
    const key = songKeyOf(playItem);
    const node = listWrapRef.current?.querySelector<HTMLElement>(`[data-songkey="${key}"]`);
    if (!node) return;
    node.scrollIntoView({ behavior: "smooth", block: "center" });
    setFlashKey(key);
    window.setTimeout(() => setFlashKey(null), 1000);
  }, [playItem]);

  // 切歌 / 分组方式变化时自动跟随
  useEffect(() => {
    if (!autoFollow || !playId) return;
    const timer = window.setTimeout(locateCurrent, 60);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playId, autoFollow, groupBy, groups, assignments]);

  const handleAction = useCallback(async (key: string, item: PlayData) => {
    switch (key) {
      case "favorite":
        useModalStore.getState().onOpenFavSelectModal({
          rid: item.id,
          type: item.type === "mv" ? 2 : 12,
          title: item.title,
        });
        break;
      case "download-audio":
        await window.electron.addMediaDownloadTask({
          outputFileType: "audio",
          title: item.title,
          cover: item.cover,
          bvid: item.bvid,
          sid: item.type === "audio" ? item.id : undefined,
        });
        addToast({ title: "已添加下载任务", color: "success" });
        break;
      case "download-video":
        await window.electron.addMediaDownloadTask({
          outputFileType: "video",
          title: item.title,
          cover: item.cover,
          bvid: item.bvid,
        });
        addToast({ title: "已添加下载任务", color: "success" });
        break;
      case "bililink":
        openBiliVideoLink(item);
        break;
      case "del":
        usePlayList.getState().del(item.id);
        break;
      default:
        break;
    }
  }, []);

  const isCurrent = (item: PlayData) =>
    item.source === "local" ? playItem?.id === item.id : isSame(playItem, item);

  /** 勾选/取消单个歌曲 */
  const toggleSelect = useCallback((key: string) => {
    setSelectedKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  /** 全选 / 反选（基于当前 pureList） */
  const toggleSelectAll = useCallback(() => {
    setSelectedKeys(prev =>
      prev.size === availableKeys.size && [...prev].every(key => availableKeys.has(key))
        ? new Set()
        : new Set(availableKeys),
    );
  }, [availableKeys]);

  /** 批量删除勾选的歌曲 */
  const batchDelete = useCallback(() => {
    if (!selectedKeys.size) return;
    const store = usePlayList.getState();
    for (const item of pureList) {
      if (selectedKeys.has(songKeyOf(item))) {
        store.del(item.id);
      }
    }
    setSelectedKeys(new Set());
    addToast({ title: "已删除勾选的歌曲", color: "success" });
  }, [selectedKeys, pureList]);

  const batchDownload = async (output: MediaDownloadOutputFileType) => {
    if (!selectedKeys.size || downloadLock.current) return;
    downloadLock.current = true;
    setDownloadingSelection(true);
    try {
      const selected = usePlayList.getState().list.filter(item => selectedKeys.has(songKeyOf(item)));
      const existing = await window.electron.getMediaDownloadTaskList();
      const { tasks, skipped } = await planBatchDownload(selected, output, existing, async bvid => {
        const response = await getPlayerPagelist({ bvid });
        return response.code === 0 && Array.isArray(response.data) && response.data.length === 1
          ? response.data[0]?.cid : undefined;
      }, useSettings.getState().downloadAudioFormat || "source");
      if (tasks.length) await window.electron.addMediaDownloadTaskList(tasks);
      const notes = [
        skipped.local && `本地文件 ${skipped.local}`,
        skipped.incompatible && `仅有音频 ${skipped.incompatible}`,
        skipped.unresolved && `分集或来源未确认 ${skipped.unresolved}`,
        skipped.duplicate && `已在下载记录或本批中 ${skipped.duplicate}（失败可到下载记录重试）`,
      ].filter(Boolean).join("、");
      addToast({
        title: tasks.length ? `已加入下载队列 ${tasks.length} 项` : "没有可加入下载队列的项目",
        description: notes ? `已跳过：${notes}` : undefined,
        color: tasks.length ? "success" : "warning",
      });
    } catch {
      addToast({ title: "未能确认批量任务已加入", description: "请先检查下载记录，避免重复提交。", color: "danger" });
    } finally {
      downloadLock.current = false;
      setDownloadingSelection(false);
    }
  };

  if (panelCollapsed) {
    return (
      <div className="border-divider/40 bg-content1 flex h-full w-10 flex-none flex-col items-center gap-3 border-r py-3">
        <IconButton tooltip="展开播放列表" onPress={() => setPanelCollapsed(false)}>
          <RiArrowRightSLine size={18} />
        </IconButton>
        <span className="text-default-500 text-xs" style={{ writingMode: "vertical-rl" }}>
          播放列表 ({pureList.length})
        </span>
      </div>
    );
  }

  return (
    <aside className="border-divider/40 bg-content1 flex h-full w-[320px] flex-none flex-col border-r">
      {/* 头部 */}
      <div className="border-divider/40 shrink-0 space-y-2 border-b px-3 py-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold">
            播放列表 <span className="text-default-500 text-sm">({pureList.length})</span>
          </h3>
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="flat"
              color="primary"
              startContent={<RiFileSearchLine size={15} />}
              onPress={() => setDiscoverOpen(true)}
            >
              音乐发现
            </Button>
            <IconButton tooltip="收起播放列表" onPress={() => setPanelCollapsed(true)}>
              <RiArrowLeftSLine size={18} />
            </IconButton>
          </div>
        </div>

        {/* 分组方式 + 定位 + 清空 */}
        <div className="flex items-center gap-1.5">
          <div className="bg-default-100 flex flex-1 gap-0.5 rounded-lg p-0.5">
            {(Object.keys(GROUP_BY_LABEL) as GroupBy[]).map(key => (
              <button
                key={key}
                className={clx(
                  "flex-1 rounded-md px-1 py-1 text-xs transition-colors",
                  groupBy === key ? "bg-primary/15 text-primary font-medium" : "text-default-500 hover:text-foreground",
                )}
                onClick={() => {
                  setGroupBy(key);
                  setCollapsedKeys(new Set());
                }}
              >
                {GROUP_BY_LABEL[key]}
              </button>
            ))}
          </div>
          {Boolean(pureList.length) && (
            <>
              <IconButton tooltip="定位当前播放" onPress={locateCurrent}>
                <RiFocus3Line size={16} />
              </IconButton>
              <IconButton tooltip="清空播放列表" onPress={clear} className="hover:text-danger">
                <RiDeleteBinLine size={16} />
              </IconButton>
            </>
          )}
        </div>

        {/* 勾选批量操作栏：固定可见 */}
        {Boolean(pureList.length) && (
          <div className="bg-default-50 border-divider/40 flex items-center gap-2 rounded-lg border px-2 py-1.5">
            <Checkbox
              size="sm"
              isSelected={selectedKeys.size > 0 && selectedKeys.size === pureList.length}
              isIndeterminate={selectedKeys.size > 0 && selectedKeys.size < pureList.length}
              onValueChange={toggleSelectAll}
              aria-label="全选"
            />
            <span className="text-default-500 min-w-0 flex-1 whitespace-nowrap text-[11px]">
              已勾选 {selectedKeys.size} / {pureList.length}
            </span>
            <Dropdown>
              <DropdownTrigger>
                <Button size="sm" className="min-w-0 px-2" color="primary" variant="flat"
                  isDisabled={!selectedKeys.size || downloadingSelection} isLoading={downloadingSelection}
                  startContent={<RiDownloadLine size={14} />}>
                  下载勾选
                </Button>
              </DropdownTrigger>
              <DropdownMenu aria-label="勾选歌曲下载格式" onAction={key => {
                if (key === "audio" || key === "video") void batchDownload(key);
              }}>
                <DropdownItem key="audio">下载为音频</DropdownItem>
                <DropdownItem key="video">下载为视频</DropdownItem>
              </DropdownMenu>
            </Dropdown>
            <Button
              size="sm"
              className="min-w-0 px-2"
              color="danger"
              variant="flat"
              startContent={<RiDeleteBinLine size={14} />}
              onPress={batchDelete}
              isDisabled={!selectedKeys.size}
            >
              删除勾选
            </Button>
          </div>
        )}

        <Switch size="sm" isSelected={autoFollow} onValueChange={setAutoFollow}>
          <span className="text-small">自动跟随当前播放</span>
        </Switch>

        {/* 自定义分组管理 */}
        {groupBy === "custom" && (
          <div className="bg-default-50 border-divider/40 space-y-2 rounded-lg border p-2">
            <div className="text-default-500 flex items-center gap-1 text-[11px]">
              <RiFolderAddLine size={13} /> 自定义分组 · 保存在本地
            </div>
            <div className="flex gap-1">
              <Input
                size="sm"
                placeholder="输入分组名"
                value={newGroupName}
                maxLength={16}
                onValueChange={setNewGroupName}
                onKeyDown={e => {
                  if (e.key === "Enter") {
                    if (addGroup(newGroupName)) setNewGroupName("");
                  }
                }}
              />
              <Button
                size="sm"
                color="primary"
                isIconOnly
                onPress={() => {
                  if (addGroup(newGroupName)) setNewGroupName("");
                }}
              >
                <RiAddLine size={16} />
              </Button>
            </div>
            <div className="flex flex-wrap gap-1">
              {groups.length === 0 ? (
                <span className="text-default-400 text-[11px]">还没有分组，在上方输入名字新建。</span>
              ) : (
                groups.map(g => {
                  const count = Object.values(assignments).filter(id => id === g.id).length;
                  return (
                    <span
                      key={g.id}
                      className="bg-default-200/50 inline-flex items-center gap-1 rounded-full py-0.5 pr-1 pl-2 text-[11px]"
                    >
                      <i className="h-2 w-2 rounded-full" style={{ background: g.color }} />
                      {g.name}
                      <span className="text-default-400">{count}</span>
                      <button
                        className="hover:bg-default-300 flex h-4 w-4 items-center justify-center rounded-full"
                        title="删除分组"
                        onClick={() => removeGroup(g.id)}
                      >
                        <RiCloseLine size={11} />
                      </button>
                    </span>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* 歌曲列表 */}
      <div ref={listWrapRef} className="min-h-0 flex-1 overflow-y-auto px-1.5 py-1">
        {!pureList.length ? (
          <div className="text-default-400 flex h-full items-center justify-center text-sm">播放列表为空</div>
        ) : (
          sections.map(section => {
            const closed = collapsedKeys.has(section.key);
            return (
              <div key={section.key} className="mb-1">
                <div
                  className="text-default-500 flex cursor-pointer items-center gap-2 px-2 py-1.5 text-[11px] font-semibold tracking-wide select-none"
                  onClick={() =>
                    setCollapsedKeys(prev => {
                      const next = new Set(prev);
                      if (next.has(section.key)) next.delete(section.key);
                      else next.add(section.key);
                      return next;
                    })
                  }
                >
                  <i className={clx("h-2 w-2 rounded-full", groupColorOf(section.key))} />
                  <span className="min-w-0 flex-1 truncate">{section.key}</span>
                  <span className="text-default-400 font-normal">{section.items.length}</span>
                  <span className={clx("transition-transform", closed && "-rotate-90")}>▾</span>
                </div>
                {!closed &&
                  section.items.map(item => {
                    const current = isCurrent(item);
                    const key = songKeyOf(item);
                    const assignedGroupId = assignments[key];
                    return (
                      <div
                        key={key}
                        data-songkey={key}
                        className={clx(
                          "group flex cursor-pointer items-center gap-2 rounded-md p-1.5 transition-colors",
                          current ? "bg-primary/10" : "hover:bg-default-100",
                          flashKey === key && "ring-primary ring-2",
                        )}
                        onClick={() => playListItem(item.id)}
                      >
                        <div onClick={e => e.stopPropagation()}>
                          <Checkbox
                            size="sm"
                            isSelected={selectedKeys.has(key)}
                            onValueChange={() => toggleSelect(key)}
                            aria-label={`选择 ${item.title}`}
                          />
                        </div>
                        <div className="relative h-10 w-10 flex-none">
                          <Image
                            removeWrapper
                            radius="md"
                            src={item.cover}
                            alt={item.title}
                            width={40}
                            height={40}
                            emptyPlaceholder={<RiMusic2Line className="text-default-500" />}
                          />
                          {!current && (
                            <div className="absolute inset-0 z-20 flex items-center justify-center rounded-md bg-black/35 opacity-0 group-hover:opacity-100">
                              <RiPlayFill size={18} className="text-white" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <span
                            title={item.title}
                            className={clx("line-clamp-2 break-all text-[13px] leading-tight", current && "text-primary font-medium")}
                          >
                            {item.title}
                          </span>
                          <span className="text-default-500 mt-0.5 block truncate text-[11px]">
                            {item.source === "local" ? "本地音乐" : item.ownerName || "未知"}
                            {groupBy === "custom" && assignedGroupId && (
                              <i
                                className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle"
                                style={{ background: groups.find(g => g.id === assignedGroupId)?.color }}
                              />
                            )}
                          </span>
                        </div>
                        <span className="text-default-400 flex-none text-[10px] tabular-nums">{formatDuration(item.duration)}</span>

                        {/* 自定义分组：加入分组按钮 */}
                        {groupBy === "custom" && (
                          <div className="relative flex-none">
                            <button
                              className="text-default-400 hover:text-primary flex h-6 w-6 items-center justify-center rounded-md border border-divider opacity-0 group-hover:opacity-100"
                              title="加入分组"
                              onClick={e => {
                                e.stopPropagation();
                                setNewGroupMenu(prev => (prev === key ? null : key));
                              }}
                            >
                              <RiAddLine size={14} />
                            </button>
                            {newGroupMenu === key && (
                              <div
                                className="bg-content2 border-divider absolute top-7 right-0 z-50 min-w-32 rounded-lg border p-1 shadow-xl"
                                onClick={e => e.stopPropagation()}
                              >
                                {groups.map(g => (
                                  <div
                                    key={g.id}
                                    className="hover:bg-default-100 flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs"
                                    onClick={() => {
                                      assignSong(key, g.id);
                                      setNewGroupMenu(null);
                                    }}
                                  >
                                    <i className="h-2 w-2 rounded-full" style={{ background: g.color }} />
                                    {g.name}
                                  </div>
                                ))}
                                {assignedGroupId && (
                                  <div
                                    className="text-default-500 hover:bg-default-100 mt-1 cursor-pointer border-t border-divider px-2 py-1.5 text-xs"
                                    onClick={() => {
                                      assignSong(key, null);
                                      setNewGroupMenu(null);
                                    }}
                                  >
                                    移出分组
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {/* 操作菜单 */}
                        <Dropdown
                          disableAnimation
                          classNames={{ content: "min-w-fit" }}
                          isOpen={openMenuKey === key}
                          onOpenChange={open => setOpenMenuKey(open ? key : null)}
                        >
                          <DropdownTrigger>
                            <button
                              className="text-default-400 hover:text-foreground flex-none opacity-0 group-hover:opacity-100"
                              onClick={e => e.stopPropagation()}
                            >
                              <RiMoreFill size={16} />
                            </button>
                          </DropdownTrigger>
                          <DropdownMenu
                            aria-label="播放列表操作菜单"
                            items={getMenus({ isLogin: Boolean(user?.isLogin), isLocal: item.source === "local" })}
                            // @ts-ignore 忽略onAction类型问题
                            onAction={actionKey => handleAction(actionKey, item)}
                          >
                            {menu => (
                              <DropdownItem key={menu.key} color={menu.color} startContent={menu.icon}>
                                {menu.label}
                              </DropdownItem>
                            )}
                          </DropdownMenu>
                        </Dropdown>
                      </div>
                    );
                  })}
              </div>
            );
          })
        )}
      </div>

      <DiscoverPanel
        isOpen={discoverOpen}
        onClose={() => setDiscoverOpen(false)}
        currentSong={playItem}
      />
    </aside>
  );
};

export default PlaylistPanel;
