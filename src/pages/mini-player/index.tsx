import { memo, useEffect, useMemo, useRef, useState } from "react";

import { addToast, Button, Slider } from "@heroui/react";
import {
  RiCloseLine,
  RiExpandDiagonalLine,
  RiFileUploadLine,
  RiPushpinFill,
  RiPushpinLine,
  RiPauseCircleFill,
  RiPlayCircleFill,
  RiSkipBackFill,
  RiSkipForwardFill,
} from "@remixicon/react";
import clx from "classnames";
import { useShallow } from "zustand/react/shallow";

import { getPlayModeList } from "@/common/constants/audio";
import { toggleMiniMode } from "@/common/utils/mini-player";
import { LyricPreferenceControls, SyncedLyric } from "@/components/current-lyric";
import Image from "@/components/image";
import FocusMode from "@/components/focus-mode";
import { parseTimedLyrics } from "@/components/timed-lyrics-3d";
import { usePlayProgress } from "@/store/play-progress";

import { usePlayState } from "./play-state";
import { sendCompanionCommand, useCompanionSync } from "./use-companion-sync";
import { useStyle } from "./use-style";

const PlayModeList = getPlayModeList(16);

const CoverView = memo(() => {
  const cover = usePlayState(s => s.cover);
  if (!cover) return null;
  return (
    <div className="relative h-full w-[100px] flex-shrink-0">
      <Image
        removeWrapper
        radius="none"
        src={cover}
        width={100}
        height="100%"
        params="672w_378h_1c.avif"
        loading="eager"
        decoding="async"
        style={{ transform: "translateZ(0)", backfaceVisibility: "hidden", willChange: "transform", contain: "paint" }}
      />
      <div className="from-background pointer-events-none absolute inset-y-0 right-0 z-10 w-12 bg-gradient-to-l to-transparent" />
    </div>
  );
});

const MiniPlayer = ({ desktopCard = false }: { desktopCard?: boolean }) => {
  const { isSingle, isPlaying, title, duration, playMode, playId, bvid, aid, cid } = usePlayState(
    useShallow(state => ({
      isSingle: state.isSingle,
      isPlaying: state.isPlaying,
      title: state.title,
      duration: state.duration,
      playMode: state.playMode,
      playId: state.playId,
      bvid: state.lyricTrack?.bvid,
      aid: state.lyricTrack?.aid,
      cid: state.lyricTrack?.cid,
    })),
  );
  const currentTime = usePlayProgress(s => s.currentTime);
  const [pinned, setPinned] = useState(true);
  const [focusOpen, setFocusOpen] = useState(false);
  const [lyricOptions, setLyricOptions] = useState(false);
  const [lyricRevision, setLyricRevision] = useState(0);
  const importInput = useRef<HTMLInputElement>(null);
  useCompanionSync();

  useStyle();

  const playModeIcon = useMemo(() => {
    return PlayModeList.find(item => item.value === playMode)?.icon;
  }, [playMode]);

  useEffect(() => {
    if (!desktopCard) return;
    void window.electron.cardPinned().then(setPinned).catch(() => {});
  }, [desktopCard]);

  const importLyrics = async (file: File) => {
    if (!bvid || !cid) return;
    if (file.size > 256 * 1024) {
      addToast({ title: "LRC 文件不能超过 256 KB", color: "warning" });
      return;
    }
    try {
      const text = await file.text();
      if (!parseTimedLyrics(text).length) {
        addToast({ title: "没有可用的歌词时间戳，请选择 UTF-8 LRC 文件", color: "warning" });
        return;
      }
      if (usePlayState.getState().playId !== playId) {
        addToast({ title: "歌曲已切换，请重新选择歌词文件", color: "warning" });
        return;
      }
      if (!(await window.electron.importCardLyrics(`${bvid}-${cid}`, text))) throw new Error("Import rejected");
      setLyricRevision(revision => revision + 1);
      addToast({ title: "已导入歌词", color: "success" });
    } catch {
      addToast({ title: "导入歌词失败", color: "danger" });
    }
  };

  const handleSeek = (v: number) => {
    sendCompanionCommand("seek", { currentTime: v });
  };

  const togglePlayMode = () => {
    sendCompanionCommand("togglePlayMode");
  };

  const prev = () => {
    sendCompanionCommand("prev");
  };

  const togglePlay = () => {
    sendCompanionCommand("togglePlay");
  };

  const next = () => {
    sendCompanionCommand("next");
  };

  if (desktopCard && focusOpen) {
    return (
      <FocusMode
        title={title}
        lyric={<SyncedLyric key={playId} bvid={bvid} aid={aid} cid={cid} variant="3d" revision={lyricRevision} />}
        controls={(
          <div className="flex justify-center gap-2">
            <Button isIconOnly isDisabled={!title || isSingle} aria-label="上一首" onPress={prev}><RiSkipBackFill /></Button>
            <Button isIconOnly isDisabled={!title} aria-label={isPlaying ? "暂停" : "播放"} onPress={togglePlay}>
              {isPlaying ? <RiPauseCircleFill /> : <RiPlayCircleFill />}
            </Button>
            <Button isIconOnly isDisabled={!title || isSingle} aria-label="下一首" onPress={next}><RiSkipForwardFill /></Button>
          </div>
        )}
        onClose={() => {
          if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
          setFocusOpen(false);
        }}
      />
    );
  }

  return (
    <div className="window-drag rounded-medium flex h-screen w-screen flex-col overflow-hidden select-none">
      {desktopCard && (
        <div className="flex shrink-0 items-center justify-end px-2">
          <Button size="sm" variant="light" className="window-no-drag" isDisabled={!bvid || !cid}
            aria-pressed={lyricOptions} onPress={() => setLyricOptions(open => !open)}>歌词设置</Button>
          <Button isIconOnly size="sm" variant="light" className="window-no-drag" aria-label="打开专注模式" title="打开专注模式" onPress={() => setFocusOpen(true)}>
            <RiExpandDiagonalLine size={16} />
          </Button>
          <input ref={importInput} type="file" accept=".lrc" hidden onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void importLyrics(file);
          }} />
          <Button isIconOnly size="sm" variant="light" className="window-no-drag" isDisabled={!bvid || !cid}
            title="导入并替换当前歌曲的 LRC" aria-label="导入 LRC 歌词" onPress={() => importInput.current?.click()}>
            <RiFileUploadLine size={16} />
          </Button>
          <Button isIconOnly size="sm" variant="light" className="window-no-drag" aria-label="桌面卡片置顶" aria-pressed={pinned}
            onPress={() => void window.electron.cardPinned(!pinned).then(setPinned).catch(() => {})}>
            {pinned ? <RiPushpinFill size={16} /> : <RiPushpinLine size={16} />}
          </Button>
          <Button isIconOnly size="sm" variant="light" className="window-no-drag" aria-label="关闭桌面卡片" onPress={() => window.electron.closeWindow()}>
            <RiCloseLine size={18} />
          </Button>
        </div>
      )}
      {desktopCard && lyricOptions ? (
        <div className="window-no-drag min-h-0 flex-1 overflow-auto px-3 py-1">
          <LyricPreferenceControls key={`${bvid}-${cid}`} bvid={bvid} cid={cid} revision={lyricRevision}
            onChange={() => setLyricRevision(revision => revision + 1)} />
        </div>
      ) : (
      <div className="flex min-h-0 flex-1 items-center">
        <CoverView />
        <div className="flex min-w-0 flex-1 flex-col space-y-1 px-2">
          <div className="flex min-w-0 flex-col">
            {title ? (
              <span className="truncate text-center text-sm font-medium">{title}</span>
            ) : (
              <span className="text-center text-sm text-zinc-500">暂无播放内容</span>
            )}
          </div>
          <SyncedLyric key={playId} bvid={bvid} aid={aid} cid={cid} variant={desktopCard ? "3d" : "flat"} revision={lyricRevision} />
          <div className="window-no-drag mt-1 flex items-center">
            <Slider
              aria-label="播放进度"
              minValue={0}
              maxValue={duration}
              value={currentTime}
              onChange={v => {
                handleSeek(v as number);
              }}
              isDisabled={!title}
              size="sm"
              className="flex-1"
              classNames={{
                trackWrapper: "group",
                track: "h-[4px] cursor-pointer",
                thumb: clx("w-3 h-3 after:h-2 after:bg-primary opacity-0", {
                  "group-hover:opacity-100": Boolean(title),
                }),
              }}
            />
          </div>
          <div className="flex items-center justify-between space-x-1">
            <Button
              isIconOnly
              size="sm"
              variant="light"
              disableAnimation
              onPress={togglePlayMode}
              className="hover:text-primary window-no-drag"
              aria-label="播放模式"
            >
              {playModeIcon}
            </Button>
            <div className="flex items-center space-x-1">
              <Button
                isDisabled={!title || isSingle}
                isIconOnly
                size="sm"
                variant="light"
                disableAnimation
                onPress={prev}
                className="hover:text-primary window-no-drag"
              >
                <RiSkipBackFill size={18} />
              </Button>
              <Button
                isDisabled={!title}
                isIconOnly
                size="sm"
                variant="light"
                disableAnimation
                onPress={() => {
                  togglePlay();
                }}
                className="hover:text-primary window-no-drag"
              >
                {isPlaying ? <RiPauseCircleFill size={28} /> : <RiPlayCircleFill size={28} />}
              </Button>
              <Button
                isDisabled={!title || isSingle}
                isIconOnly
                size="sm"
                variant="light"
                disableAnimation
                onPress={() => {
                  next();
                }}
                className="hover:text-primary window-no-drag"
              >
                <RiSkipForwardFill size={18} />
              </Button>
            </div>
            {!desktopCard && (
            <Button
              isIconOnly
              size="sm"
              variant="light"
              disableAnimation
              onPress={toggleMiniMode}
              className="hover:text-primary window-no-drag"
            >
              <RiExpandDiagonalLine size={16} />
            </Button>
            )}
          </div>
        </div>
      </div>
      )}
    </div>
  );
};

export default MiniPlayer;
