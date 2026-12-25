import React, { useCallback, useMemo, useRef } from "react";

import { addToast, Drawer, DrawerBody, DrawerContent, DrawerHeader } from "@heroui/react";
import { RiDeleteBinLine, RiFocus3Line } from "@remixicon/react";

import { QueueUndo } from "../playlist-panel/queue-undo";
import { handleQueueAction, confirmClearQueue } from "../playlist-panel/queue-actions";
import { type ScrollRefObject } from "@/components/scroll-container";
import { VirtualList } from "@/components/virtual-list";
import { useModalStore } from "@/store/modal";
import PartRepair from "@/pages/song-management/part-repair";
import { usePlayList, type PlayData } from "@/store/play-list";
import { useUser } from "@/store/user";

import Empty from "../empty";
import IconButton from "../icon-button";
import ListItem from "./list-item";

const RowHeight = 64;

const PlayListDrawer = () => {
  const scrollRef = useRef<ScrollRefObject | null>(null);
  const isOpen = useModalStore(s => s.isPlayListDrawerOpen);
  const setOpen = useModalStore(s => s.setPlayListDrawerOpen);
  const list = usePlayList(s => s.list);
  const playId = usePlayList(s => s.playId);
  const user = useUser(s => s.user);
  const [repair, setRepair] = React.useState<PlayData>();
  const playListItem = usePlayList(state => state.playListItem);

  const playItem = useMemo(() => list.find(item => item.id === playId), [list, playId]);
  const scrollToPlayItem = useCallback(() => {
    if (!playItem) {
      addToast({ title: "当前没有正在播放的歌曲", color: "warning" });
      return;
    }

    const targetIndex = list.findIndex(item => item.id === playItem.id);
    if (targetIndex < 0) {
      addToast({ title: "未在列表中找到当前播放的歌曲", color: "warning" });
      return;
    }

    const viewport = scrollRef.current?.osInstance()?.elements().viewport as HTMLElement | null;
    if (!viewport) {
      return;
    }

    const targetTop = targetIndex * RowHeight;
    const maxTop = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
    const nextTop = Math.min(targetTop, maxTop);

    if (typeof viewport.scrollTo === "function") {
      viewport.scrollTo({ top: nextTop, behavior: "smooth" });
    } else {
      viewport.scrollTop = nextTop;
    }
  }, [playItem, list]);

  if (repair) return <PartRepair item={repair} onClose={() => setRepair(undefined)} />;

  return (
    <Drawer
      radius="md"
      shadow="md"
      backdrop="transparent"
      size="sm"
      hideCloseButton
      disableAnimation
      isOpen={isOpen}
      onOpenChange={setOpen}
      classNames={{
        backdrop: "z-200 window-no-drag",
        wrapper: "z-200 window-no-drag",
        base: "data-[placement=right]:mb-22",
      }}
    >
      <DrawerContent>
        <DrawerHeader className="border-divider/40 flex flex-row items-center justify-between space-x-2 border-b px-4 py-3">
          <h3>
            播放列表<span className="text-default-500 text-sm">({list?.length || 0})</span>
          </h3>
          <div className="flex items-center">
            {Boolean(list?.length) && (
              <>
                <IconButton tooltip="定位当前播放" onPress={scrollToPlayItem}>
                  <RiFocus3Line size={16} />
                </IconButton>
                <IconButton tooltip="清空播放列表" onPress={confirmClearQueue} className="hover:text-danger">
                  <RiDeleteBinLine size={16} />
                </IconButton>
              </>
            )}
          </div>
        </DrawerHeader>
        <QueueUndo />
        {list.length ? (
          <DrawerBody className="overflow-hidden px-0">
            <VirtualList
              className="h-full w-full px-2"
              scrollRef={scrollRef}
              data={list}
              itemHeight={RowHeight}
              renderItem={item => (
                <ListItem
                  data={item}
                  isLogin={Boolean(user?.isLogin)}
                  isPlaying={playItem?.id === item.id}
                  onClose={() => setOpen(false)}
                  onPress={() => item.importNeedsSelection ? setRepair(item) : playListItem(item.id)}
                  onAction={key => handleQueueAction(key, item)}
                />
              )}
            />
          </DrawerBody>
        ) : (
          <Empty />
        )}
      </DrawerContent>
    </Drawer>
  );
};

export default PlayListDrawer;
