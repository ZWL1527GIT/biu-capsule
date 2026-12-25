import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  addToast,
  Button,
  Checkbox,
  Chip,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalHeader,
  Spinner,
  Tab,
  Tabs,
} from "@heroui/react";
import {
  RiAddCircleLine,
  RiCompass3Line,
  RiDeleteBinLine,
  RiFireLine,
  RiMusic2Line,
  RiPlayFill,
  RiRefreshLine,
  RiSearchLine,
  RiStarLine,
} from "@remixicon/react";

import clx from "classnames";

import Image from "@/components/image";
import { getArchiveRelated } from "@/service/web-interface-archive-related";
import { getWebInterfaceRanking } from "@/service/web-interface-ranking";
import {
  getWebInterfaceWbiSearchType,
  type SearchVideoItem,
} from "@/service/web-interface-search-type";
import { useModalStore } from "@/store/modal";
import { usePlayList, type PlayData, type PlayItem } from "@/store/play-list";
import { useUser } from "@/store/user";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  currentSong?: PlayData;
}

type TabKey = "similar" | "rank" | "search";

interface SongItem {
  key: string;
  bvid: string;
  aid?: string;
  title: string;
  cover: string;
  ownerName?: string;
  duration?: number;
  view?: number;
  tname?: string;
  play: PlayItem;
}

const stripHtml = (s: string) => s.replace(/<[^>]*>/g, "");

const toSongItem = (v: {
  bvid: string;
  aid?: string | number;
  title: string;
  pic?: string;
  author?: string;
  owner?: { name?: string };
  duration?: string | number;
  play?: number;
  stat?: { view?: number };
  tname?: string;
  type?: string;
}): SongItem => {
  const bvid = v.bvid;
  const aid = v.aid == null ? undefined : String(v.aid);
  return {
    key: bvid || aid || `${v.title}-${Math.random()}`,
    bvid,
    aid,
    title: stripHtml(v.title || ""),
    cover: v.pic || "",
    ownerName: v.owner?.name || v.author,
    duration:
      typeof v.duration === "string"
        ? undefined
        : v.duration,
    view: typeof v.play === "number" ? v.play : v.stat?.view,
    tname: v.tname,
    play: {
      type: "mv",
      bvid,
      aid,
      title: stripHtml(v.title || ""),
      cover: v.pic || "",
      ownerName: v.owner?.name || v.author,
    } as PlayItem,
  };
};

const DiscoverPanel = ({ isOpen, onClose, currentSong }: Props) => {
  const [tab, setTab] = useState<TabKey>("similar");
  const [keyword, setKeyword] = useState("");
  const [items, setItems] = useState<SongItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState(false);
  // Ignore results from superseded searches or tabs.
  const requestId = useRef(0);
  /** 勾选的资源 key 集合（用于批量播放/加入/收藏/移除） */
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());

  /** 统一设置列表并清空勾选 */
  const applyItems = useCallback((next: SongItem[]) => {
    setItems(next);
    setSelectedKeys(new Set());
  }, []);

  const user = useUser(s => s.user);
  const onOpenFavSelectModal = useModalStore(s => s.onOpenFavSelectModal);

  const loadSimilar = useCallback(async () => {
    if (!currentSong?.bvid) {
      // 纯音频没有 bvid，退而用歌名搜视频
      setKeyword(currentSong?.title ?? "");
      setSearched(false);
      return;
    }
    const id = ++requestId.current;
    setBusy(true);
    try {
      const res = await getArchiveRelated(currentSong.bvid);
      if (id !== requestId.current) return;
      const list = (res?.data ?? []).map(toSongItem);
      // 音乐区(tid=3 / tname 含音乐类)优先，其余靠后
      const musicFirst = list.sort((a, b) => {
        const am = a.tname && /音乐|翻唱|演奏|MV|乐评|VOCALOID|原创|翻奏/.test(a.tname) ? 0 : 1;
        const bm = b.tname && /音乐|翻唱|演奏|MV|乐评|VOCALOID|原创|翻奏/.test(b.tname) ? 0 : 1;
        return am - bm;
      });
      applyItems(musicFirst.slice(0, 40));
      if (!musicFirst.length) addToast({ title: "没有找到相关歌曲", color: "warning" });
    } catch {
      if (id !== requestId.current) return;
      addToast({ title: "获取同类型推荐失败", color: "danger" });
      applyItems([]);
    } finally {
      if (id === requestId.current) setBusy(false);
    }
  }, [currentSong, applyItems]);

  const loadRank = useCallback(async () => {
    const id = ++requestId.current;
    setBusy(true);
    try {
      const res = await getWebInterfaceRanking(3);
      if (id !== requestId.current) return;
      const list = (res?.data?.list ?? []).map(toSongItem);
      applyItems(list);
      if (!list.length) addToast({ title: "音乐榜暂时为空", color: "warning" });
    } catch {
      if (id !== requestId.current) return;
      addToast({ title: "获取音乐榜失败", color: "danger" });
      applyItems([]);
    } finally {
      if (id === requestId.current) setBusy(false);
    }
  }, [applyItems]);

  const doSearch = useCallback(async () => {
    const kw = keyword.trim();
    if (!kw) {
      addToast({ title: "请输入歌名 / 歌单关键词", color: "warning" });
      return;
    }
    const id = ++requestId.current;
    setBusy(true);
    setSearched(true);
    try {
      const res = await getWebInterfaceWbiSearchType<SearchVideoItem>({
        keyword: kw,
        search_type: "video",
        page: 1,
        order: "click",
      });
      if (id !== requestId.current) return;
      if (res.code !== 0) {
        addToast({ title: res.message || "搜索失败，请稍后重试", color: "danger" });
        applyItems([]);
      } else {
        const list = (res.data?.result ?? []).filter(v => v.bvid).map(toSongItem);
        applyItems(list.slice(0, 40));
        if (!list.length) addToast({ title: "没有找到相关视频", color: "warning" });
      }
    } catch {
      if (id !== requestId.current) return;
      addToast({ title: "搜索失败", color: "danger" });
      applyItems([]);
    } finally {
      if (id === requestId.current) setBusy(false);
    }
  }, [keyword, applyItems]);

  // 打开面板时根据标签初始化
  useEffect(() => {
    if (!isOpen) return;
    setBusy(false);
    applyItems([]);
    setKeyword(currentSong?.title ?? "");
    setTab("similar");
    setSearched(false);
    if (currentSong?.bvid) {
      void loadSimilar();
    }
    return () => {
      requestId.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const switchTab = (key: TabKey) => {
    requestId.current += 1;
    setBusy(false);
    setTab(key);
    applyItems([]);
    setSearched(false);
    if (key === "similar") void loadSimilar();
    if (key === "rank") void loadRank();
  };

  const playOne = (item: SongItem) => {
    void usePlayList.getState().play(item.play);
  };

  const addOne = (item: SongItem) => {
    const added = usePlayList.getState().addList([item.play]);
    addToast({ title: added ? "已加入本地播放列表" : "已在播放列表中", color: "success" });
  };

  const favOne = (item: SongItem) => {
    if (!user?.isLogin) {
      addToast({ title: "请先登录再收藏到账号", color: "warning" });
      return;
    }
    if (!item.aid) { addToast({ title: "缺少视频编号，请补全资料后再收藏", color: "warning" }); return; }
    onOpenFavSelectModal({
      rid: item.aid,
      type: 2,
      title: item.title,
    });
  };

  /** 勾选/取消单个资源 */
  const toggleSelect = (key: string) => {
    setSelectedKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  /** 当前列表里被勾选的项（保持列表顺序） */
  const selectedItems = useMemo(
    () => items.filter(i => selectedKeys.has(i.key)),
    [items, selectedKeys],
  );

  /** 全选 / 反选 */
  const selectAllOrInvert = () => {
    if (selectedKeys.size === items.length) {
      setSelectedKeys(new Set());
    } else {
      setSelectedKeys(new Set(items.map(i => i.key)));
    }
  };

  /** 从结果列表移除勾选项（仅影响当前发现结果，不动本地播放列表） */
  const removeSelected = () => {
    if (!selectedKeys.size) return;
    applyItems(items.filter(i => !selectedKeys.has(i.key)));
  };

  /** 批量播放勾选的歌曲 */
  const playSelected = () => {
    if (!selectedItems.length) {
      addToast({ title: "请先勾选要播放的歌曲", color: "warning" });
      return;
    }
    void usePlayList.getState().playList(selectedItems.map(i => i.play), true);
    addToast({ title: `已开始播放 ${selectedItems.length} 首`, color: "success" });
    onClose();
  };

  /** 批量加入本地播放列表 */
  const addSelected = () => {
    if (!selectedItems.length) {
      addToast({ title: "请先勾选要添加的歌曲", color: "warning" });
      return;
    }
    const added = usePlayList.getState().addList(selectedItems.map(i => i.play));
    addToast({ title: `已加入 ${added} 首，已存在 ${selectedItems.length - added} 首`, color: "success" });
  };

  /** 批量收藏勾选的歌曲到账号（用收藏夹选择弹窗） */
  const favSelected = () => {
    if (!user?.isLogin) {
      addToast({ title: "请先登录再收藏到账号", color: "warning" });
      return;
    }
    if (!selectedItems.length) {
      addToast({ title: "请先勾选要收藏的歌曲", color: "warning" });
      return;
    }
    const ids = selectedItems.flatMap(item => item.aid ? [item.aid] : []);
    if (ids.length !== selectedItems.length) {
      addToast({ title: "部分歌曲缺少视频编号，请取消勾选后再收藏", color: "warning" });
      return;
    }
    onOpenFavSelectModal({
      rid: ids[0],
      rids: ids,
      type: 2,
      title: `批量收藏 ${selectedItems.length} 首`,
    });
  };

  const renderList = () => {
    if (busy) {
      return (
        <div className="flex justify-center py-12">
          <Spinner label="加载中..." />
        </div>
      );
    }
    if (!items.length) {
      const hint =
        tab === "similar" && !currentSong?.bvid
          ? "当前是纯音频，没有关联视频。请切到「搜同款」用歌名查找。"
          : tab === "search" && !searched
            ? "输入歌名或「歌单」等关键词，按回车或点搜索。"
            : "没有找到相关内容，换个关键词试试。";
      return <div className="text-default-400 py-12 text-center text-sm">{hint}</div>;
    }
    return (
      <div className="space-y-1">
        {items.map((item, idx) => (
          <div
            key={item.key}
            className={clx(
              "group hover:bg-default-100 flex items-center gap-3 rounded-lg p-2",
              selectedKeys.has(item.key) && "bg-primary/5",
            )}
          >
            <Checkbox
              size="sm"
              isSelected={selectedKeys.has(item.key)}
              onValueChange={() => toggleSelect(item.key)}
              aria-label={`选择 ${item.title}`}
            />
            <span className="text-default-400 w-5 text-center text-xs tabular-nums">
              {idx + 1}
            </span>
            <div className="relative h-11 w-11 flex-none">
              <Image
                removeWrapper
                radius="md"
                src={item.cover}
                alt={item.title}
                width={44}
                height={44}
                emptyPlaceholder={<RiMusic2Line className="text-default-500" />}
              />
              <button
                className="absolute inset-0 flex items-center justify-center rounded-md bg-black/35 opacity-0 transition-opacity group-hover:opacity-100"
                title="播放"
                onClick={() => playOne(item)}
              >
                <RiPlayFill size={20} className="text-white" />
              </button>
            </div>
            <div className="min-w-0 flex-1">
              <div className="line-clamp-1 text-sm">{item.title}</div>
              <div className="text-default-500 flex items-center gap-1.5 line-clamp-1 text-xs">
                <span>{item.ownerName || "未知UP"}</span>
                {item.tname && <Chip size="sm" variant="flat" className="h-4 px-1 text-[10px]">{item.tname}</Chip>}
              </div>
            </div>
            <Button
              size="sm"
              variant="flat"
              color="primary"
              isIconOnly
              startContent={<RiPlayFill />}
              title="直接播放"
              onPress={() => playOne(item)}
            />
            <Button
              size="sm"
              variant="light"
              isIconOnly
              startContent={<RiAddCircleLine />}
              title="加入本地播放列表"
              onPress={() => addOne(item)}
            />
            <Button
              size="sm"
              variant="light"
              isIconOnly
              startContent={<RiStarLine />}
              title="收藏到我的账号"
              onPress={() => favOne(item)}
            />
          </div>
        ))}
      </div>
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="3xl"
      placement="center"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <RiCompass3Line size={18} /> 音乐发现
          </div>
          <span className="text-default-500 text-xs font-normal">
            {currentSong?.title ? `基于正在播放：${currentSong.title}` : "发现同类型的好歌与歌单"}
          </span>
        </ModalHeader>
        <ModalBody>
          {/* 固定批量操作栏：始终可见，无需滚动到底部 */}
          {!busy && (
            <div className="bg-content1 border-divider sticky top-0 z-20 mb-1 space-y-2 rounded-lg border p-2 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-default-500 text-xs">
                  共 {items.length} 首 · 已勾选 {selectedKeys.size} 首
                </span>
                <button
                  className="text-primary text-xs hover:underline"
                  onClick={selectAllOrInvert}
                >
                  {selectedKeys.size === items.length && items.length > 0 ? "取消全选" : "全选"}
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  color="primary"
                  startContent={<RiPlayFill />}
                  onPress={playSelected}
                >
                  播放勾选
                </Button>
                <Button
                  size="sm"
                  variant="flat"
                  startContent={<RiAddCircleLine />}
                  onPress={addSelected}
                >
                  加入本地列表
                </Button>
                <Button
                  size="sm"
                  variant="flat"
                  startContent={<RiStarLine />}
                  onPress={favSelected}
                >
                  批量收藏到账号
                </Button>
                <Button
                  size="sm"
                  variant="light"
                  color="danger"
                  startContent={<RiDeleteBinLine />}
                  onPress={removeSelected}
                  isDisabled={!selectedKeys.size}
                >
                  移除勾选
                </Button>
              </div>
            </div>
          )}
          <Tabs
            selectedKey={tab}
            onSelectionChange={key => switchTab(key as TabKey)}
          >
            <Tab
              key="similar"
              title={
                <span className="flex items-center gap-1">
                  <RiMusic2Line size={14} /> 同类型推荐
                </span>
              }
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-default-500 text-xs">
                    当前歌曲的相关视频，顺着好歌继续听
                  </span>
                  <Button
                    size="sm"
                    variant="flat"
                    startContent={<RiRefreshLine />}
                    onPress={() => void loadSimilar()}
                  >
                    刷新
                  </Button>
                </div>
                {renderList()}
              </div>
            </Tab>
            <Tab
              key="rank"
              title={
                <span className="flex items-center gap-1">
                  <RiFireLine size={14} /> 音乐热门榜
                </span>
              }
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-default-500 text-xs">
                    B站音乐区热门视频，别人做好的歌/歌单
                  </span>
                  <Button
                    size="sm"
                    variant="flat"
                    startContent={<RiRefreshLine />}
                    onPress={() => void loadRank()}
                  >
                    刷新
                  </Button>
                </div>
                {renderList()}
              </div>
            </Tab>
            <Tab
              key="search"
              title={
                <span className="flex items-center gap-1">
                  <RiSearchLine size={14} /> 搜同款 / 歌单
                </span>
              }
            >
              <div className="space-y-3">
                <div className="flex gap-2">
                  <Input
                    value={keyword}
                    onValueChange={setKeyword}
                    placeholder="输入歌名 / 歌单关键词"
                    onKeyDown={e => {
                      if (e.key === "Enter") void doSearch();
                    }}
                  />
                  <Button
                    color="primary"
                    startContent={<RiSearchLine />}
                    onPress={() => void doSearch()}
                  >
                    搜索
                  </Button>
                </div>
                {renderList()}
              </div>
            </Tab>
          </Tabs>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
};

export default DiscoverPanel;
