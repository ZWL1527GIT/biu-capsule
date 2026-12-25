import React, { useCallback, useEffect, useState, useRef } from "react";

import { addToast, Spinner, Button, Checkbox } from "@heroui/react";

import { formatUrlProtocol } from "@/common/utils/url";
import { planBatchDownload } from "@/components/playlist-panel/batch-download";
import { getPlayerPagelist } from "@/service/player-pagelist";
import Empty from "@/components/empty";
import { getWebInterfaceWbiSearchType, type SearchVideoItem } from "@/service/web-interface-search-type";
import { useModalStore } from "@/store/modal";
import { usePlayList } from "@/store/play-list";
import { useSettings } from "@/store/settings";

import SearchFailureNotice from "../search-failure";
import { readSearchPage, searchFailureKind, type SearchFailureKind } from "../search-state";
import GridList from "./grid-list";
import List from "./list";
import SearchHeader, { type SortOrder } from "./search-header";

export type SearchVideoProps = {
  keyword: string;
  getScrollElement: () => HTMLElement | null;
};

export default function SearchVideo({ keyword, getScrollElement }: SearchVideoProps) {
  const displayMode = useSettings(state => state.displayMode);

  const epoch = useRef(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [downloadType, setDownloadType] = useState<MediaDownloadOutputFileType>("audio");
  const [busy, setBusy] = useState(false);
  const actionLock = useRef(false);
  const toggle = (id: string, checked: boolean) => setSelected(previous => {
    const next = new Set(previous); checked ? next.add(id) : next.delete(id); return next;
  });
  const [musicOnly, setMusicOnly] = useState(true);
  const [order, setOrder] = useState<SortOrder>("totalrank");
  const [list, setList] = useState<SearchVideoItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [initialLoading, setInitialLoading] = useState(false);
  const [failure, setFailure] = useState<SearchFailureKind | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const fetchPage = useCallback(
    async (pn: number) => {
      const res = await getWebInterfaceWbiSearchType<SearchVideoItem>({
        search_type: "video",
        keyword,
        page: pn,
        page_size: 24,
        order,
        ...(musicOnly && { tids: 3 }), // 音乐分区ID为3
      });
      return readSearchPage(res);
    },
    [keyword, musicOnly, order],
  );

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore || initialLoading) return;
    const request = epoch.current;
    try {
      setLoadingMore(true);
      const nextPage = page + 1;
      const { items, total } = await fetchPage(nextPage);
      if (request !== epoch.current) return;
      setList(prev => {
        const newList = [...prev, ...items];
        setHasMore(newList.length < total);
        return newList;
      });
      setPage(nextPage);
    } catch {
      if (request !== epoch.current) return;
      addToast({ title: "加载更多失败", color: "danger" });
    } finally {
      if (request === epoch.current) setLoadingMore(false);
    }
  }, [page, loadingMore, hasMore, fetchPage, initialLoading]);

  const retryInitial = useCallback(async () => {
    const request = ++epoch.current;
    setSelected(new Set());
    setLoadingMore(false);
    if (!keyword) { setList([]); return; }
    setInitialLoading(true);
    setFailure(null);
    setList([]);
    setPage(1);
    setHasMore(true);
    try {
      const { items, total } = await fetchPage(1);
      if (request !== epoch.current) return;
      setList(items);
      setHasMore(items.length < total);
    } catch (error) {
      if (request !== epoch.current) return;
      setFailure(searchFailureKind(error));
      setHasMore(false);
    } finally {
      if (request === epoch.current) setInitialLoading(false);
    }
  }, [fetchPage, keyword]);

  useEffect(() => {
    void retryInitial();
    return () => { epoch.current++; };
  }, [retryInitial]);

  const handlePlayAll = useCallback(async () => {
    const items = list.map(item => ({
      type: "mv" as const,
      bvid: item.bvid,
      title: item.title,
      cover: formatUrlProtocol(item.pic),
      ownerName: item.author,
      ownerMid: item.mid,
    }));

    await usePlayList.getState().playList(items, true);
  }, [list]);

  const selectedItems = list.filter(item => selected.has(item.bvid));
  const toPlay = (item: SearchVideoItem) => ({ id: item.bvid, type: "mv" as const, bvid:item.bvid, aid: item.aid ? String(item.aid) : undefined, title:item.title, cover:formatUrlProtocol(item.pic), ownerName:item.author, ownerMid:item.mid });
  const batch = async (download: boolean) => {
    if (actionLock.current || !selectedItems.length) return;
    actionLock.current=true; setBusy(true);
    const request=epoch.current;
    try {
      const items=selectedItems.map(toPlay);
      if (!download) { await usePlayList.getState().playList(items, true); return; }
      const existing=await window.electron.getMediaDownloadTaskList();
      const {tasks,skipped}=await planBatchDownload(items,downloadType,existing,async bvid=>{
        const response=await getPlayerPagelist({bvid});
        return response.code===0 && response.data?.length===1 ? response.data[0].cid : undefined;
      },useSettings.getState().downloadAudioFormat || "source");
      if(request!==epoch.current) return;
      if(tasks.length) await window.electron.addMediaDownloadTaskList(tasks);
      addToast({title:`已加入 ${tasks.length} 项，跳过 ${Object.values(skipped).reduce((a,b)=>a+b,0)} 项（重复或分P未确认）`,color:tasks.length?"success":"warning"});
    } catch { if(request===epoch.current) addToast({title:"未能完成勾选操作，请检查提示后重试",color:"danger"}); }
    finally {actionLock.current=false;setBusy(false);}
  };

  const handleMenuAction = useCallback(async (key: string, item: SearchVideoItem) => {
    const musicItem = {
      type: "mv" as const,
      bvid: item.bvid,
      title: item.title,
      cover: formatUrlProtocol(item.pic),
      ownerName: item.author,
      ownerMid: item.mid,
    };

    switch (key) {
      case "play-next": {
        const result = await usePlayList.getState().addToNext(musicItem);
        const title = {
          queued: "已设为下一首，当前播放不受影响",
          "already-next": "已是下一首，无需重复添加",
          current: "正在播放这首歌",
          started: "队列原为空，已设为当前曲目",
          failed: "未能加入下一首，请重试",
        }[result];
        addToast({ title, color: result === "failed" ? "danger" : "success" });
        break;
      }
      case "add-to-playlist": {
        const added = usePlayList.getState().addList([musicItem]);
        addToast({ title: added ? "已添加到播放列表" : "已在播放列表中", color: "success" });
        break;
      }
      case "favorite":
        useModalStore.getState().onOpenFavSelectModal({
          rid: item.aid,
          type: 2,
          title: (
            <div>
              收藏
              <span dangerouslySetInnerHTML={{ __html: item.title }} />
            </div>
          ),
        });
        break;
      case "download-audio":
        await window.electron.addMediaDownloadTask({
          outputFileType: "audio",
          title: item.title,
          cover: formatUrlProtocol(item.pic),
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
          cover: formatUrlProtocol(item.pic),
          bvid: item.bvid,
        });
        addToast({
          title: "已添加下载任务",
          color: "success",
        });
        break;
      case "bililink":
        window.electron.openExternal(`https://www.bilibili.com/video/${item.bvid}`);
        break;
      default:
        break;
    }
  }, []);

  return (
    <>
      <SearchHeader
        order={order}
        onOrderChange={setOrder}
        musicOnly={musicOnly}
        onMusicOnlyChange={setMusicOnly}
        onPlayAll={handlePlayAll}
        playAllDisabled={initialLoading || list.length === 0}
      />
      {!initialLoading && list.length > 0 && <div className="flex flex-wrap items-center gap-2 px-4 py-2">
        <Checkbox aria-label="全选搜索结果" isSelected={selectedItems.length===list.length} isIndeterminate={selectedItems.length>0 && selectedItems.length<list.length}
          onValueChange={checked=>setSelected(new Set(checked?list.map(item=>item.bvid):[]))}>全选已加载结果</Checkbox>
        <span>已选 {selectedItems.length} / {list.length}</span>
        <Button size="sm" isDisabled={busy || !selectedItems.length} onPress={()=>void batch(false)}>播放勾选</Button>
        <select aria-label="勾选下载类型" value={downloadType} onChange={event=>setDownloadType(event.target.value as MediaDownloadOutputFileType)}><option value="audio">音频</option><option value="video">视频</option></select>
        <Button size="sm" isDisabled={busy || !selectedItems.length} onPress={()=>void batch(true)}>下载勾选</Button>
      </div>}
      {initialLoading && (
        <div className="flex min-h-[280px] items-center justify-center">
          <Spinner label="加载中" />
        </div>
      )}
      {!initialLoading && failure && (
        <SearchFailureNotice failure={failure} keyword={keyword} type="video" onRetry={() => void retryInitial()} />
      )}
      {!initialLoading && !failure && !list?.length && <Empty className="min-h-[280px]" />}
      {!initialLoading && list?.length > 0 && (
        <>
          {displayMode === "card" ? (
            <GridList
              selected={selected}
              onToggle={toggle}
              items={list}
              getScrollElement={getScrollElement}
              onMenuAction={handleMenuAction}
              loading={loadingMore}
              hasMore={hasMore}
              onLoadMore={loadMore}
            />
          ) : (
            <List
              selected={selected}
              onToggle={toggle}
              items={list}
              getScrollElement={getScrollElement}
              onMenuAction={handleMenuAction}
              loading={loadingMore}
              hasMore={hasMore}
              onLoadMore={loadMore}
            />
          )}
        </>
      )}
    </>
  );
}
