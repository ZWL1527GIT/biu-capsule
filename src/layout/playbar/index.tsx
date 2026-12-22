import { useEffect } from "react";

import { Card } from "@heroui/react";
import { RiArrowUpSLine, RiMusic2Line } from "@remixicon/react";

import Image from "@/components/image";
import MusicPlayControl from "@/components/music-play-control";
import { useModalStore } from "@/store/modal";
import { usePlayList } from "@/store/play-list";

import Center from "./center";
import Right from "./right";

/**
 * 播放任务栏
 * 左：播放控制 + 封面（点击进全屏）；中：歌名 + 时间轴 + 当前歌词；右：音量等
 */
function PlayBar() {
  const playId = usePlayList(s => s.playId);
  const playItem = usePlayList(s => s.list.find(item => item.id === s.playId));
  const init = usePlayList(s => s.init);
  const openFullScreen = useModalStore(s => s.openFullScreenPlayer);

  useEffect(() => {
    init();
  }, [init]);

  return (
    <Card
      radius="none"
      shadow="sm"
      className="bg-background grid h-full grid-cols-[minmax(0,1.1fr)_minmax(0,4fr)_minmax(0,1.1fr)] items-center px-4"
    >
      <div className="flex h-full min-w-0 items-center gap-3">
        <div
          data-id="full-screen-player-open"
          className="group relative flex-none cursor-pointer"
          onClick={openFullScreen}
        >
          <Image
            radius="md"
            src={playItem?.pageCover || playItem?.cover}
            width={52}
            height={52}
            classNames={{ wrapper: "flex-none" }}
            params="672w_378h_1c.avif"
            emptyPlaceholder={<RiMusic2Line />}
          />
          <div className="text-primary absolute top-0 left-0 z-10 flex h-full w-full items-center justify-center overflow-hidden rounded-md bg-[rgba(0,0,0,0.5)] opacity-0 group-hover:opacity-100">
            <RiArrowUpSLine size={28} />
          </div>
        </div>
        {Boolean(playId) && <MusicPlayControl />}
      </div>
      <Center />
      <Right />
    </Card>
  );
}

export default PlayBar;
