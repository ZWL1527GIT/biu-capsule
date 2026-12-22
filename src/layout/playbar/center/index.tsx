import React, { useMemo } from "react";
import { useNavigate } from "react-router";

import { Chip } from "@heroui/react";
import clsx from "classnames";

import { openBiliVideoLink } from "@/common/utils/url";
import CurrentLyric from "@/components/current-lyric";
import MusicFavButton from "@/components/music-fav-button";
import MusicPlayProgress from "@/components/music-play-progress";
import MusicThumb from "@/components/music-thumb";
import { usePlayList } from "@/store/play-list";
import { useUser } from "@/store/user";

import PageListDrawer from "../left/page-list";

const Center = () => {
  const navigate = useNavigate();
  const user = useUser(s => s.user);
  const list = usePlayList(state => state.list);
  const playId = usePlayList(state => state.playId);
  const playItem = useMemo(() => list.find(item => item.id === playId), [list, playId]);
  const isEmptyPlayList = list.length === 0;
  const isClickable = Boolean(playItem && playItem.source !== "local");

  return (
    <div className="flex h-full min-w-0 flex-col items-center justify-center gap-0.5 overflow-hidden px-4">
      {/* 歌名行：左 UP 名(约2/10) ｜ 中 歌名(约6.5/10) ｜ 右 收藏等操作(约1.5/10) */}
      <div className="grid w-full min-w-0 max-w-4xl grid-cols-[minmax(0,2fr)_minmax(0,6.5fr)_minmax(0,1.5fr)] items-center gap-2">
        <span
          title={playItem?.ownerName || ""}
          className={clsx("text-foreground-500 truncate text-left text-[11px]", {
            "cursor-pointer hover:underline": Boolean(playItem?.ownerMid),
          })}
          onClick={e => {
            if (playItem?.source === "local" || !playItem?.ownerMid) return;
            e.stopPropagation();
            navigate(`/user/${playItem?.ownerMid}`);
          }}
        >
          {playItem?.source === "local" ? "本地音乐" : playItem?.ownerName || ""}
        </span>

        <span className="flex min-w-0 items-center justify-center">
          <span
            title={playItem?.pageTitle || playItem?.title}
            className={clsx("min-w-0 truncate text-center text-sm font-medium", {
              "cursor-pointer hover:underline": isClickable,
            })}
            onClick={() => {
              if (!isClickable || !playItem) return;
              openBiliVideoLink(playItem);
            }}
          >
            {playItem?.pageTitle || playItem?.title || "未播放"}
          </span>
          {Boolean(playItem?.isLossless) && (
            <Chip size="sm" className="ml-1 h-auto flex-none px-0 py-0.5 text-[10px]">
              无损
            </Chip>
          )}
          {Boolean(playItem?.isDolby) && (
            <Chip size="sm" className="ml-1 h-auto flex-none px-0 py-0.5 text-[10px]">
              杜比
            </Chip>
          )}
        </span>

        <span className="flex min-w-0 items-center justify-end gap-0.5">
          {Boolean(playItem?.hasMultiPart) && <PageListDrawer />}
          {Boolean(user?.isLogin) && Boolean(playItem) && playItem?.source !== "local" && (
            <>
              <MusicFavButton />
              <MusicThumb />
            </>
          )}
        </span>
      </div>

      <CurrentLyric />

      <MusicPlayProgress isDisabled={isEmptyPlayList} className="w-full max-w-4xl" />
    </div>
  );
};

export default Center;
