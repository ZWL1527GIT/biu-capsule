import { useEffect, useState, type CSSProperties } from "react";
import {
  RiArrowDownSLine, RiMusic2Line, RiPauseFill, RiPlayFill, RiSkipBackFill, RiSkipForwardFill,
} from "@remixicon/react";
import { getPlayModeList } from "@/common/constants/audio";
import { formatDuration } from "@/common/utils/time";
import { SyncedLyric } from "@/components/current-lyric";
import Image from "@/components/image";
import { CapsuleVolume } from "@/components/capsule-volume";
import { usePlayState } from "@/pages/mini-player/play-state";
import { sendCompanionCommand } from "@/pages/mini-player/use-companion-sync";
import { usePlayProgress } from "@/store/play-progress";
import { useTaskbarMaterial } from "./appearance";
import { coverAccent, useCoverHue } from "./cover-accent";
import "./panel.css";

const modes = getPlayModeList(17);
export function TaskbarPanel() {
  const { title, artist, cover, playId, lyricTrack, duration, volume, isMuted, isSingle, isPlaying, playMode } = usePlayState();
  const currentTime = usePlayProgress(state => state.currentTime);
  const [params] = useState(() => new URLSearchParams(window.location.search));
  const [dark, setDark] = useState(() => params.get("taskbarDark") !== "false");
  const [closing, setClosing] = useState(false);
  const { options } = useTaskbarMaterial();
  const hue = useCoverHue(cover, options.coverTint);
  const anchor = Math.min(100, Math.max(0, Number(params.get("anchor") ?? 50)));
  const [retry, setRetry] = useState(0);
  useEffect(() => window.electron.onTaskbarTheme(setDark), []);
  useEffect(() => window.electron.onTaskbarPanelDismiss(() => setClosing(true)), []);
  useEffect(() => {
    if (!closing) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => window.electron.closeWindow(), reduced ? 0 : 145);
    return () => window.clearTimeout(timer);
  }, [closing]);
  const mode = modes.find(item => item.value === playMode);
  const elapsed = Math.max(0, Math.min(currentTime, duration));
  const progress = duration > 0 ? elapsed / duration : 0;
  return (
    <section className="taskbar-panel" data-dark={dark} aria-label="正在播放"
      data-edge={params.get("edge") === "top" ? "top" : "bottom"} data-closing={closing}
      style={{ ...coverAccent(hue), "--panel-anchor": anchor + "%" } as CSSProperties}>
      <header>
        <div className="panel-art" key={cover}>
          {cover ? <Image src={cover} alt="" width={44} height={44} removeWrapper /> : <RiMusic2Line size={22} />}
        </div>
        <div className="panel-info">
          <strong title={title}>{title || "暂无播放内容"}</strong>
          <span>{artist || (isPlaying ? "正在播放" : "已暂停")}</span>
        </div>
        <button type="button" aria-label="收起歌词面板" title="收起" onClick={() => setClosing(true)}>
          <RiArrowDownSLine size={21} />
        </button>
      </header>
      <div className="panel-stage">
        {title ? <SyncedLyric key={playId} {...lyricTrack} variant="panel" layout={options.layout} revision={retry}
          onRetry={() => setRetry(value => value + 1)} /> : <span>选择一首歌开始播放</span>}
      </div>
      <div className="panel-progress">
        <time>{formatDuration(elapsed)}</time>
        <input type="range" aria-label="播放进度" value={elapsed} min={0} max={duration || 1} step={0.1}
          disabled={!duration} style={{ "--elapsed": progress * 100 + "%" } as CSSProperties}
          onChange={event => sendCompanionCommand("seek", { currentTime: Number(event.currentTarget.value) })} />
        <time>{formatDuration(duration)}</time>
      </div>
      <div className="panel-actions">
        <button type="button" title={mode?.desc} aria-label="切换播放模式" onClick={() => sendCompanionCommand("togglePlayMode")}>
          {mode?.icon}
        </button>
        <button type="button" title="上一首" aria-label="上一首" disabled={!title || isSingle} onClick={() => sendCompanionCommand("prev")}>
          <RiSkipBackFill size={21} />
        </button>
        <button type="button" className="panel-play" aria-label={isPlaying ? "暂停" : "播放"} disabled={!title}
          onClick={() => sendCompanionCommand("togglePlay")}>
          {isPlaying ? <RiPauseFill size={23} /> : <RiPlayFill size={23} />}
        </button>
        <button type="button" title="下一首" aria-label="下一首" disabled={!title || isSingle} onClick={() => sendCompanionCommand("next")}>
          <RiSkipForwardFill size={21} />
        </button>
        <CapsuleVolume volume={volume} isMuted={isMuted} disabled={!title}
          onVolumeChange={value => sendCompanionCommand("volume", { volume: value })}
          onPrevious={isSingle ? undefined : () => sendCompanionCommand("prev")}
          onNext={isSingle ? undefined : () => sendCompanionCommand("next")} />
      </div>
    </section>
  );
}
