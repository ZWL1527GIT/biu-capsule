import React, { useCallback, useEffect, useRef, useState } from "react";

import { addToast, Button, Dropdown, DropdownItem, DropdownMenu, DropdownTrigger, Spinner, Tab, Tabs } from "@heroui/react";
import { RiPlayFill } from "@remixicon/react";

import AsyncButton from "@/components/async-button";
import ScrollContainer, { type ScrollRefObject } from "@/components/scroll-container";
import { getMusicComprehensiveWebRank, type Data as MusicItem } from "@/service/music-comprehensive-web-rank";
import { getRegionFeedRcmd, type Archive } from "@/service/web-interface-region-feed-rcmd";
import { getPlayerPagelist } from "@/service/player-pagelist";
import { planBatchDownload } from "@/components/playlist-panel/batch-download";
import { useModalStore } from "@/store/modal";
import { usePlayList } from "@/store/play-list";
import { useSettings } from "@/store/settings";

import type { RecommendItem } from "./types";

import MusicRecommendGridList from "./grid-list";
import MusicRecommendList from "./list";
import NewMusicTop from "./new-music-top";

const PAGE_SIZE = 20;
const REGION_PAGE_SIZE = 15;
const REGION_WEB_LOCATION = "333.40138";

type RecommendTabKey = "music" | "guichu" | "pop";

const REGION_MAP: Record<Exclude<RecommendTabKey, "pop">, number> = {
  music: 1003,
  guichu: 1007,
};

const normalizeRankItem = (item: MusicItem): RecommendItem => {
  const archive = item.related_archive;
  return {
    id: item.id,
    aid: Number(item.aid) || undefined,
    bvid: archive?.bvid || item.bvid,
    title: archive?.title || item.music_title,
    cover: archive?.cover || item.cover,
    author: archive?.username || item.author,
    authorMid: archive?.uid,
    playCount: archive?.vv_count,
    duration: archive?.duration,
  };
};

const normalizeRegionItem = (item: Archive, fallbackId: string | number): RecommendItem => {
  return {
    id: item.aid ?? item.bvid ?? item.trackid ?? fallbackId,
    aid: item.aid,
    bvid: item.bvid,
    title: item.title || "",
    cover: item.cover,
    author: item.author?.name,
    authorMid: item.author?.mid,
    playCount: item.stat?.view,
    duration: item.duration,
  };
};

const MusicRecommend = () => {
  const scrollerRef = useRef<ScrollRefObject>(null);

  const [list, setList] = useState<RecommendItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const pageRef = useRef(1);
  const [activeTab, setActiveTab] = useState<RecommendTabKey>("music");
  const requestEpoch = useRef(0);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const downloadBusyRef = useRef(false);
  const [downloadBusy, setDownloadBusy] = useState(false);
  const scrollRestoreRef = useRef<{ tab: RecommendTabKey; top: number } | null>(null);
  const [popLayoutVersion, setPopLayoutVersion] = useState(0);

  const displayMode = useSettings(state => state.displayMode);
  const listKey = `${activeTab}-${displayMode}-${activeTab === "pop" ? popLayoutVersion : 0}`;

  const getScrollElement = useCallback(() => {
    return (scrollerRef.current?.osInstance()?.elements().viewport as HTMLElement | null) ?? null;
  }, []);

  const handlePopLayoutChange = useCallback(() => {
    setPopLayoutVersion(prev => prev + 1);
  }, []);

  const fetchPage = useCallback(
    async (pn: number = 1) => {
      const epoch = requestEpoch.current;
      if (activeTab === "pop") {
        const res = await getMusicComprehensiveWebRank({ pn, ps: PAGE_SIZE, web_location: "333.1351" });
        if (epoch !== requestEpoch.current) return;
        const items = res?.data?.list ?? [];
        if (res.code === 0) {
          const normalized = items.map(normalizeRankItem);
          setList(prev => (pn === 1 ? normalized : [...prev, ...normalized]));
          setHasMore(items.length === PAGE_SIZE);
        } else {
          if (pn === 1) {
            setList([]);
          }
          setHasMore(false);
        }
        return;
      }

      const res = await getRegionFeedRcmd({
        display_id: pn,
        request_cnt: REGION_PAGE_SIZE,
        from_region: REGION_MAP[activeTab],
        device: "web",
        plat: 30,
        web_location: REGION_WEB_LOCATION,
      });
      if (epoch !== requestEpoch.current) return;
      const items = res?.data?.archives ?? [];
      if (res.code === 0) {
        const normalized = items.map((item, index) => normalizeRegionItem(item, `${pn}-${index}`));
        setList(prev => (pn === 1 ? normalized : [...prev, ...normalized]));
        setHasMore(items.length === REGION_PAGE_SIZE);
      } else {
        if (pn === 1) {
          setList([]);
        }
        setHasMore(false);
      }
    },
    [activeTab],
  );

  const loadMore = async () => {
    if (initialLoading || loadingMore || !hasMore) return;
    const epoch = requestEpoch.current;
    try {
      setLoadingMore(true);
      pageRef.current += 1;
      await fetchPage(pageRef.current);
    } finally {
      if (epoch === requestEpoch.current) setLoadingMore(false);
    }
  };

  const init = useCallback(async () => {
    const epoch = requestEpoch.current;
    try {
      pageRef.current = 1;
      setHasMore(true);
      setLoadingMore(false);
      await fetchPage(1);
    } finally {
      if (epoch === requestEpoch.current) setInitialLoading(false);
    }
  }, [fetchPage]);

  useEffect(() => {
    setInitialLoading(true);
    init();
  }, [activeTab, init]);

  useEffect(() => {
    if (initialLoading) return;
    const restore = scrollRestoreRef.current;
    if (!restore || restore.tab !== activeTab) return;
    const viewport = getScrollElement();
    if (!viewport) return;
    const top = restore.top;
    requestAnimationFrame(() => {
      viewport.scrollTop = top;
      scrollRestoreRef.current = null;
    });
  }, [activeTab, getScrollElement, initialLoading, list.length]);

  const handlePlayAll = useCallback(async () => {
    const items = list
      .map(item => {
        return {
          type: "mv" as const,
          bvid: item.bvid,
          title: item.title,
          cover: item.cover,
          ownerName: item.author,
          ownerMid: item.authorMid,
        };
      })
      .filter(item => Boolean(item.bvid));

    if (!items.length) {
      addToast({ title: "暂无可播放内容", color: "warning" });
      return;
    }

    await usePlayList.getState().playList(items, true);
  }, [list]);

  const available = new Set(list.flatMap(item => item.bvid ? [item.bvid] : []));
  const selected = list.filter(item => item.bvid && checked.has(item.bvid));
  const selectionControl = (item: RecommendItem) => {
    const bvid = item.bvid;
    return <input type="checkbox" aria-label={`勾选：${item.title}`} data-recommend-select
      className="h-4 w-4 cursor-pointer align-middle accent-primary"
      disabled={!bvid || initialLoading} checked={Boolean(bvid && checked.has(bvid))}
      onClick={event => event.stopPropagation()} onDoubleClick={event => event.stopPropagation()}
      onChange={() => {
        if (!bvid) return;
        setChecked(old => {
          const next = new Set(old);
          if (next.has(bvid)) next.delete(bvid); else next.add(bvid);
          return next;
        });
      }} />;
  };

  const playSelected = async () => {
    const items = Array.from(new Map(selected.map(item => [item.bvid, {
      type: "mv" as const, bvid: item.bvid, title: item.title, cover: item.cover,
      ownerName: item.author, ownerMid: item.authorMid,
    }])).values());
    if (!items.length || initialLoading) return;
    await usePlayList.getState().playList(items, true);
  };

  const downloadSelected = async (output: MediaDownloadOutputFileType) => {
    if (!selected.length || initialLoading || downloadBusyRef.current) return;
    downloadBusyRef.current = true;
    setDownloadBusy(true);
    const epoch = requestEpoch.current;
    try {
      const existing = await window.electron.getMediaDownloadTaskList();
      const { tasks, skipped } = await planBatchDownload(selected.map(item => ({
        id: String(item.id), type: "mv", title: item.title, bvid: item.bvid, cover: item.cover,
      })), output, existing, async bvid => {
        const response = await getPlayerPagelist({ bvid });
        return response.code === 0 && Array.isArray(response.data) && response.data.length === 1
          ? response.data[0]?.cid : undefined;
      }, useSettings.getState().downloadAudioFormat || "source");
      if (epoch !== requestEpoch.current) return; // The category changed before anything was queued.
      if (tasks.length) await window.electron.addMediaDownloadTaskList(tasks);
      addToast({ title: tasks.length ? `已加入下载队列 ${tasks.length} 项` : "没有可加入下载队列的项目",
        description: skipped.unresolved || skipped.duplicate
          ? `分集或来源未确认 ${skipped.unresolved} 项，重复 ${skipped.duplicate} 项。` : undefined,
        color: tasks.length ? "success" : "warning" });
    } catch {
      if (epoch === requestEpoch.current) addToast({ title: "未能确认下载任务已加入，请先检查下载记录", color: "danger" });
    } finally {
      downloadBusyRef.current = false; setDownloadBusy(false);
    }
  };

  const handleMenuAction = useCallback(async (key: string, item: RecommendItem) => {
    if (!item.bvid && key !== "favorite") {
      addToast({ title: "暂无可播放内容", color: "warning" });
      return;
    }
    switch (key) {
      case "favorite":
        if (!item.aid) {
          addToast({ title: "该项目无法收藏", color: "warning" });
          return;
        }
        useModalStore.getState().onOpenFavSelectModal({
          rid: Number(item.aid),
          type: 2,
          title: item.title,
        });
        break;
      case "play-next":
        usePlayList.getState().addToNext({
          type: "mv",
          title: item.title,
          cover: item.cover,
          bvid: item.bvid,
          sid: Number(item.id) || undefined,
          ownerName: item.author,
        });
        break;
      case "add-to-playlist":
        usePlayList.getState().addList([
          {
            type: "mv",
            title: item.title,
            cover: item.cover,
            bvid: item.bvid,
            sid: Number(item.id) || undefined,
            ownerName: item.author,
          },
        ]);
        break;
      case "download-audio":
        await window.electron.addMediaDownloadTask({
          outputFileType: "audio",
          title: item.title,
          cover: item.cover,
          bvid: item.bvid,
        });
        addToast({
          title: "已添加下载任务",
          color: "success",
        });
        break;
      case "download-video":
        await window.electron.addMediaDownloadTask({
          outputFileType: "video",
          title: item.title,
          cover: item.cover,
          bvid: item.bvid,
        });
        addToast({
          title: "已添加下载任务",
          color: "success",
        });
        break;
      case "bililink":
        if (item.bvid) {
          window.electron.openExternal(`https://www.bilibili.com/video/${item.bvid}`);
        }
        break;
      default:
        break;
    }
  }, []);

  return (
    <ScrollContainer enableBackToTop ref={scrollerRef} className="h-full w-full px-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2" aria-label="推荐音乐操作">
        <Tabs
          variant="solid"
          size="lg"
          radius="md"
          classNames={{
            cursor: "rounded-medium",
          }}
          selectedKey={activeTab}
          onSelectionChange={key => {
            const nextTab = key as RecommendTabKey;
            if (nextTab === activeTab) return;
            requestEpoch.current++;
            setChecked(new Set());
            setList([]);
            setInitialLoading(true);
            const viewport = getScrollElement();
            if (viewport) {
              scrollRestoreRef.current = { tab: nextTab, top: viewport.scrollTop };
            }
            setActiveTab(nextTab);
          }}
        >
          <Tab key="music" title="音乐" />
          <Tab key="guichu" title="鬼畜" />
          <Tab key="pop" title="流行" />
        </Tabs>
        <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-small">
          <input type="checkbox" className="accent-primary" disabled={initialLoading || !available.size}
            checked={available.size > 0 && checked.size === available.size}
            ref={node => { if (node) node.indeterminate = checked.size > 0 && checked.size < available.size; }}
            onChange={event => setChecked(event.currentTarget.checked ? available : new Set())} />
          全选已加载
        </label>
        <span className="text-small text-default-500" aria-live="polite">已勾选 {checked.size}</span>
        <Button size="sm" variant="flat" isDisabled={initialLoading || !selected.length} onPress={playSelected}>
          播放勾选
        </Button>
        <Dropdown>
          <DropdownTrigger>
            <Button size="sm" variant="flat" isDisabled={initialLoading || !selected.length || downloadBusy} isLoading={downloadBusy}>
              下载勾选
            </Button>
          </DropdownTrigger>
          <DropdownMenu aria-label="推荐音乐勾选下载格式" onAction={key => {
            if (key === "audio" || key === "video") void downloadSelected(key);
          }}>
            <DropdownItem key="audio">下载为音频</DropdownItem>
            <DropdownItem key="video">下载为视频</DropdownItem>
          </DropdownMenu>
        </Dropdown>
        <AsyncButton
          color="primary"
          size="md"
          startContent={<RiPlayFill size={18} />}
          isDisabled={initialLoading || list.length === 0}
          onPress={handlePlayAll}
          className="dark:text-black"
        >
          全部播放
        </AsyncButton>
        </div>
      </div>
      {activeTab === "pop" && <NewMusicTop onLayoutChange={handlePopLayoutChange} />}
      <div className="relative">
        {displayMode === "card" ? (
          <MusicRecommendGridList
            key={listKey}
            items={list}
            hasMore={hasMore}
            loading={loadingMore}
            onLoadMore={loadMore}
            getScrollElement={getScrollElement}
            onMenuAction={handleMenuAction}
            selectionControl={selectionControl}
          />
        ) : (
          <MusicRecommendList
            key={listKey}
            items={list}
            hasMore={hasMore}
            loading={loadingMore}
            onLoadMore={loadMore}
            getScrollElement={getScrollElement}
            onMenuAction={handleMenuAction}
            selectionControl={selectionControl}
          />
        )}
        {initialLoading && list.length === 0 && (
          <div className="flex h-[40vh] items-center justify-center">
            <Spinner size="lg" />
          </div>
        )}
      </div>
    </ScrollContainer>
  );
};

export default MusicRecommend;
