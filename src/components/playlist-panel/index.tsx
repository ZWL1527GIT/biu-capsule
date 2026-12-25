import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { addToast, Button, Checkbox, Dropdown, DropdownItem, DropdownMenu, DropdownTrigger, Input, Switch } from "@heroui/react";
import {
  RiAddLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiFocus3Line,
  RiFolderAddLine,
  RiFileSearchLine,
  RiMoreFill,
  RiMusic2Line,
  RiPlayFill,
} from "@remixicon/react";
import clx from "classnames";
import { useNavigate } from "react-router";
import SaveDialog from "@/pages/song-management/local-collection/save-dialog";

import { QueueUndo, removeFromQueue } from "./queue-undo";
import { collectParts, CollectionRows } from "./collection-rows";
import PartRepair from "@/pages/song-management/part-repair";
import { confirmClearQueue, enqueueSelection, handleQueueAction, queueTitle } from "./queue-actions";
import DiscoverPanel from "@/components/discover-panel";
import Image from "@/components/image";
import IconButton from "@/components/icon-button";
import { getMenus } from "@/components/music-playlist-drawer/menu";
import { groupOf, songKeyOf, usePlaylistGroups, type GroupBy } from "@/store/playlist-groups";
import { usePlayList, type PlayData } from "@/store/play-list";
import { linkedFile, useLocalSources } from "@/store/local-source";
import { useUser } from "@/store/user";

interface GroupSection {
  key: string;
  color: string;
  items: PlayData[];
  blocks: PlayData[][];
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
  const navigate = useNavigate();
  const [saveRows, setSaveRows] = useState<PlayData[]>();
  const listWrapRef = useRef<HTMLDivElement>(null);

  const list = usePlayList(s => s.list);
  const playId = usePlayList(s => s.playId);
  const playListItem = usePlayList(s => s.playListItem);
  const links = useLocalSources(state => state.links);
  const localId = useLocalSources(state => state.playingId);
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
  const [normalSections, setNormalSections] = useState(() => new Set<string>());
  const [searchSections, setSearchSections] = useState(() => new Set<string>());
  const [query, setQuery] = useState("");
  const keyword = query.trim().normalize("NFKC").toLowerCase();
  const [normalParts, setNormalParts] = useState(() => new Set<string>());
  const [searchParts, setSearchParts] = useState(() => new Set<string>());
  const collapsedKeys = keyword ? searchSections : normalSections;
  const setCollapsedKeys = keyword ? setSearchSections : setNormalSections;
  const folded = keyword ? searchParts : normalParts;
  const setFolded = keyword ? setSearchParts : setNormalParts;
  const [repair, setRepair] = useState<PlayData>();
  const [discoverOpen, setDiscoverOpen] = useState(false);
  /** 勾选的歌曲 key 集合（下载与删除共用） */
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());

  const [downloadingSelection, setDownloadingSelection] = useState(false);
  const downloadLock = useRef(false);

  const availableKeys = useMemo(() => new Set(list.map(row => row.id)), [list]);

  const matchedKeys = useMemo(() => {
    if (!keyword) return availableKeys;
    const words = keyword.split(/\s+/).map(word => ({
      word, part: /^p[1-9]\d*$/.test(word) ? Number(word.slice(1)) : undefined,
    }));
    const keys = new Set<string>();
    for (const row of list) {
      const text = [row.title, row.ownerName, row.pageTitle, row.bvid, row.pageIndex && "P" + row.pageIndex]
        .join(" ").normalize("NFKC").toLowerCase();
      if (words.every(({ word, part }) => part === undefined ? text.includes(word) : row.pageIndex === part)) keys.add(row.id);
    }
    return keys;
  }, [list, keyword, availableKeys]);
  const checked = useMemo(() => new Set([...selectedKeys].filter(id => matchedKeys.has(id))), [matchedKeys, selectedKeys]);
  const hiddenCount = selectedKeys.size - checked.size;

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

  const allSections = useMemo<GroupSection[]>(() => {
    const buckets = new Map<string, PlayData[]>();
    for (const item of list) {
      let key: string;
      if (groupBy === "source") {
        key = item.source === "local" ? "本地音乐" : item.type === "mv" ? "视频" : "音频";
      } else if (groupBy === "artist") {
        key = item.source === "local" ? "本地音乐" : item.ownerName || "未知UP主";
      } else {
        const gid = groupOf(item, assignments);
        key = gid ? groups.find(g => g.id === gid)?.name || "未分组" : "未分组";
      }
      const bucket = buckets.get(key);
      if (bucket) bucket.push(item);
      else buckets.set(key, [item]);
    }

    const result = Array.from(buckets, ([key, items]) => ({ key, items, blocks: collectParts(items), color: "" }));
    if (groupBy === "custom") {
      const order = [...groups.map(g => g.name), "未分组"];
      result.sort((a, b) => {
        const ia = order.indexOf(a.key);
        const ib = order.indexOf(b.key);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
    }
    return result;
  }, [list, groupBy, assignments, groups]);

  const sections = useMemo(() => {
    if (!keyword) return allSections;
    return allSections.flatMap(section => {
      const blocks = section.blocks.map(items => items.filter(item => matchedKeys.has(item.id)))
        .filter(items => items.length > 0);
      return blocks.length ? [{ ...section, blocks, items: blocks.flat() }] : [];
    });
  }, [keyword, allSections, matchedKeys]);

  const changeQuery = (value: string) => {
    setQuery(value);
    setSearchParts(new Set());
    setSearchSections(new Set());
    if (listWrapRef.current) listWrapRef.current.scrollTop = 0;
  };

  /** 滚动到当前播放项（自动跟随 & 手动定位共用） */
  const locateCurrent = useCallback((manual = false) => {
    if (!playItem) {
      addToast({ title: "当前没有正在播放的歌曲", color: "warning" });
      return;
    }
    const key = playItem.id;
    const hidden = !matchedKeys.has(key);
    if (hidden && !manual) return;
    if (hidden) setQuery("");
    const section = (hidden ? allSections : sections).find(group => group.items.some(row => row.id === key));
    const expandSection = hidden ? setNormalSections : setCollapsedKeys;
    const expandPart = hidden ? setNormalParts : setFolded;
    if (section) expandSection(previous => {
      if (!previous.has(section.key)) return previous;
      const next = new Set(previous);
      next.delete(section.key);
      return next;
    });
    const block = section?.blocks.find(items => items.some(row => row.id === key));
    if (block) expandPart(previous => {
      if (!previous.has(block[0].id)) return previous;
      const next = new Set(previous);
      next.delete(block[0].id);
      return next;
    });
    requestAnimationFrame(() => {
      const node = listWrapRef.current?.querySelector<HTMLElement>(`[data-songkey="${CSS.escape(key)}"]`);
      if (!node) return;
      node.scrollIntoView({ behavior: "smooth", block: "center" });
      setFlashKey(key);
      window.setTimeout(() => setFlashKey(previous => previous === key ? null : previous), 1000);
    });
  }, [playItem, sections, allSections, matchedKeys, setCollapsedKeys, setFolded]);

  // 切歌 / 分组方式变化时自动跟随
  useEffect(() => {
    if (!autoFollow || !playId) return;
    const timer = window.setTimeout(() => locateCurrent(false), 60);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playId, autoFollow, groupBy, groups, assignments]);

  /** 勾选/取消单个歌曲 */
  const toggleSelect = useCallback((key: string) => {
    setSelectedKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  // Keep hidden selections across searches, but never include them in filtered actions.
  const toggleSelectAll = useCallback((select: boolean) => {
    setSelectedKeys(previous => {
      const next = new Set(previous);
      for (const key of matchedKeys) {
        if (select) next.add(key);
        else next.delete(key);
      }
      return next;
    });
  }, [matchedKeys]);

  const batchDelete = useCallback(() => {
    if (!checked.size) return;
    const scope = keyword ? "搜索结果中" : "播放列表中";
    if (!window.confirm(`移除${scope}勾选的 ${checked.size} 首歌曲？本地文件和云端收藏会保留。`)) return;
    removeFromQueue([...checked]);
  }, [checked, keyword]);

  const batchDownload = async (output: MediaDownloadOutputFileType) => {
    if (!checked.size || downloadLock.current) return;
    downloadLock.current = true;
    setDownloadingSelection(true);
    try {
      const selected = usePlayList.getState().list.filter(item => checked.has(item.id));
      const { tasks, skipped } = await enqueueSelection(selected, output);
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

  useEffect(() => {
    if (!list.length) setQuery("");
  }, [list.length]);

  if (panelCollapsed) {
    return (
      <div className="border-divider/40 bg-content1 flex h-full w-10 flex-none flex-col items-center gap-3 border-r py-3">
        <IconButton tooltip="展开播放列表" onPress={() => setPanelCollapsed(false)}>
          <RiArrowRightSLine size={18} />
        </IconButton>
        <span className="text-default-500 text-xs" style={{ writingMode: "vertical-rl" }}>
          播放列表 ({list.length})
        </span>
      </div>
    );
  }

  return (
    <aside className="border-divider/40 bg-content1 flex h-full w-[320px] flex-none flex-col border-r">
      {/* 头部 */}
      <div className="border-divider/40 max-h-[70%] shrink-0 space-y-2 overflow-y-auto border-b px-3 py-2.5">
        <div className="flex items-center justify-between">
          <h3 className="min-w-0 truncate text-sm font-semibold">
            播放列表 <span className="text-default-500 text-sm">({list.length})</span>
          </h3>
          <div className="flex items-center gap-1">
            <Button size="sm" className="min-w-0 px-2" variant="light" onPress={() => navigate("/song-management")}>
              本地歌单
            </Button>
            <Button
              size="sm"
              variant="flat"
              color="primary"
              className="min-w-0 px-2"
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
                  setNormalSections(new Set());
                  setNormalParts(new Set());
                  setSearchSections(new Set());
                  setSearchParts(new Set());
                }}
              >
                {GROUP_BY_LABEL[key]}
              </button>
            ))}
          </div>
          {Boolean(list.length) && (
            <>
              <IconButton tooltip="定位当前播放" onPress={() => locateCurrent(true)}>
                <RiFocus3Line size={16} />
              </IconButton>
              {!keyword && (
                <IconButton tooltip="清空播放列表" onPress={confirmClearQueue} className="hover:text-danger">
                  <RiDeleteBinLine size={16} />
                </IconButton>
              )}
            </>
          )}
        </div>

        <QueueUndo />
        {Boolean(list.length) && (
          <Input size="sm" isClearable aria-label="搜索播放列表" placeholder="搜索歌曲、UP 主、分集或 BV 号"
            value={query} onValueChange={changeQuery} onClear={() => changeQuery("")}
            onKeyDown={event => {
              event.stopPropagation();
              if (event.key === "Escape" && !event.nativeEvent.isComposing) changeQuery("");
            }} />
        )}
        {/* 勾选批量操作栏：固定可见 */}
        {Boolean(list.length) && (
          <div className="bg-default-50 border-divider/40 grid grid-cols-3 items-center gap-1.5 rounded-lg border px-2 py-1.5">
            <Checkbox
              size="sm"
              isDisabled={!matchedKeys.size}
              isSelected={checked.size > 0 && checked.size === matchedKeys.size}
              isIndeterminate={checked.size > 0 && checked.size < matchedKeys.size}
              onValueChange={toggleSelectAll}
              aria-label={keyword ? "全选筛选结果" : "全选"}
            >
              <span className="whitespace-nowrap text-xs">{keyword ? "全选结果" : "全选"}</span>
            </Checkbox>
            <span className="text-default-500 col-span-2 text-right text-xs tabular-nums">
              已选 {checked.size} / {matchedKeys.size}
            </span>
            {keyword && (
              <span className="text-default-500 col-span-3 text-xs">
                仅操作搜索结果{hiddenCount > 0 ? `，另有 ${hiddenCount} 首勾选项已隐藏` : ""}
              </span>
            )}
            <Button size="sm" className="min-w-0 px-2" color="primary" variant="flat"
              isDisabled={!checked.size}
              onPress={() => {
                const rows = list.filter(row => checked.has(row.id));
                if (!rows.length) return;
                if (rows.some(row => row.importNeedsSelection)) {
                  addToast({ title: "请先取消勾选缺少准确分集的条目", color: "warning" });
                  return;
                }
                void usePlayList.getState().playList(rows, true);
              }}>
              播放勾选
            </Button>
            <Dropdown>
              <DropdownTrigger>
                <Button size="sm" className="min-w-0 px-1" color="primary" variant="flat"
                  isDisabled={!checked.size || downloadingSelection} isLoading={downloadingSelection}>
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
              onPress={batchDelete}
              isDisabled={!checked.size}
            >
              删除勾选
            </Button>
            <Button size="sm" variant="light" className="col-span-3 h-7 text-xs" color="primary"
              isDisabled={Boolean(keyword) && !checked.size}
              onPress={() => setSaveRows(checked.size ? list.filter(row => checked.has(row.id)) : list)}>
              {checked.size || keyword ? `保存勾选到本地歌单 · ${checked.size} 首` : "将当前队列另存为本地歌单"}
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
                  const count = list.filter(row => groupOf(row, assignments) === g.id).length;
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
        {!list.length ? (
          <div className="text-default-400 flex h-full items-center justify-center text-sm">播放列表为空</div>
        ) : !sections.length ? (
          <div className="text-default-500 flex h-full flex-col items-center justify-center gap-2 text-sm">
            没有匹配的歌曲
            <button type="button" className="text-primary" onClick={() => changeQuery("")}>清除搜索</button>
          </div>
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
                {!closed && (
                  <CollectionRows blocks={section.blocks} playId={playId} selected={selectedKeys}
                    setSelected={setSelectedKeys} folded={folded} setFolded={setFolded}>
                    {item => {
                      const current = playId === item.id;
                      const key = item.id;
                      const label = queueTitle(item);
                      const assignedGroupId = groupOf(item, assignments);
                      return (
                        <div
                          key={key}
                          data-songkey={key}
                          className={clx(
                            "group flex cursor-pointer items-center gap-2 rounded-md p-1.5 transition-colors",
                            current ? "bg-primary/10" : "hover:bg-default-100",
                            flashKey === key && "ring-primary ring-2",
                          )}
                          onClick={() => item.importNeedsSelection ? setRepair(item) : playListItem(item.id)}
                        >
                          <div onClick={e => e.stopPropagation()}>
                            <Checkbox
                              size="sm"
                              isSelected={selectedKeys.has(key)}
                              onValueChange={() => toggleSelect(key)}
                              aria-label={`选择 ${label}`}
                            />
                          </div>
                          <div className="relative h-10 w-10 flex-none">
                            <Image
                              removeWrapper
                              radius="md"
                              src={item.pageCover || item.cover}
                              alt={item.title}
                              width={40}
                              height={40}
                              emptyPlaceholder={<RiMusic2Line className="text-default-500" />}
                            />
                            {!current && !item.importNeedsSelection && (
                              <div className="absolute inset-0 z-20 flex items-center justify-center rounded-md bg-black/35 opacity-0 group-hover:opacity-100">
                                <RiPlayFill size={18} className="text-white" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <span
                              title={label}
                              className={clx("line-clamp-2 break-all text-[13px] leading-tight", current && "text-primary font-medium")}
                            >
                              {label}
                            </span>
                            <span className="text-default-500 mt-0.5 block truncate text-[11px]">
                              {localId === item.id ? "本地音源 · " : linkedFile(item, links) ? "已关联 · " : ""}
                              {item.source === "local" ? "本地音乐" : item.ownerName || "未知"}
                              {groupBy === "custom" && assignedGroupId && (
                                <i
                                  className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle"
                                  style={{ background: groups.find(g => g.id === assignedGroupId)?.color }}
                                />
                              )}
                            </span>
                          </div>
                          {item.importNeedsSelection ? (
                            <button type="button" className="text-primary flex-none text-xs" onClick={event => {
                              event.stopPropagation();
                              setRepair(item);
                            }}>选择分集</button>
                          ) : (
                            <span className="text-default-400 flex-none text-[10px] tabular-nums">{formatDuration(item.duration)}</span>
                          )}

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
                                        assignSong(songKeyOf(item), g.id);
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
                                        assignSong(songKeyOf(item), null);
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
                              items={getMenus({ isAudio: item.type === "audio", isLogin: Boolean(user?.isLogin), isLocal: item.source === "local" })}
                              // @ts-ignore 忽略onAction类型问题
                              onAction={actionKey => handleQueueAction(actionKey, item)}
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
                    }}
                  </CollectionRows>
                )}
              </div>
            );
          })
        )}
      </div>

      {saveRows && <SaveDialog rows={saveRows} onClose={() => setSaveRows(undefined)} />}
      {repair && <PartRepair item={repair} onClose={() => setRepair(undefined)} />}
      <DiscoverPanel
        isOpen={discoverOpen}
        onClose={() => setDiscoverOpen(false)}
        currentSong={playItem}
      />
    </aside>
  );
};

export default PlaylistPanel;
