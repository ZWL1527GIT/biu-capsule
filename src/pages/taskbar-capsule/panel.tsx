import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  RiArrowDownSLine, RiPauseFill, RiPlayFill, RiSkipBackFill, RiSkipForwardFill,
} from "@remixicon/react";
import { getPlayModeList } from "@/common/constants/audio";
import type { TaskbarLayout, TaskbarMotion } from "@shared/taskbar-layout";
import { materials, useStageMaterial } from "@/components/timed-lyrics-3d/material";
import { StageLightfield } from "@/components/timed-lyrics-3d/wheel";
import { CapsuleSeek } from "./seek";
import { waitForFold } from "./fold";
import { SyncedLyric } from "@/components/current-lyric";
import { PanelPlayback } from "@/components/current-lyric/panel-lines";
import { TaskbarArtwork } from "./artwork";
import { CapsuleVolume } from "@/components/capsule-volume";
import { usePlayState } from "@/pages/mini-player/play-state";
import { seekCompanion, sendCompanionCommand } from "@/pages/mini-player/use-companion-sync";
import { usePlayProgress } from "@/store/play-progress";
import { useTaskbarMaterial } from "./appearance";
import { coverAccent, useCoverHue } from "./cover-accent";
import "./panel.css";

const modes = getPlayModeList(17);

function PendingPlayback() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (slow) return;
    const timer = window.setTimeout(() => setSlow(true), 1800);
    return () => window.clearTimeout(timer);
  }, [slow]);
  if (!slow) return <span role="status" className="lyric-loading">正在同步播放状态…</span>;
  return <button type="button" onClick={() => {
    setSlow(false);
    sendCompanionCommand("init");
  }}>未收到播放状态，点击重试</button>;
}

export function TaskbarPanel() {
  const player = usePlayState();
  const { title, cover, playId, lyricTrack, duration } = player;
  const currentTime = usePlayProgress(state => state.currentTime);
  const [params] = useState(() => new URLSearchParams(window.location.search));
  const [dark, setDark] = useState(() => params.get("taskbarDark") !== "false");
  const [closeId, setCloseId] = useState(0);
  const { options, motion } = useTaskbarMaterial();
  const hue = useCoverHue(cover, options.coverTint, motion);
  const anchor = Math.min(100, Math.max(0, Number(params.get("anchor") ?? 50)));
  const slotCenter = params.has("slotCenter") ? Number(params.get("slotCenter")) + "px" : "50%";
  const [retry, setRetry] = useState(0);
  const [showPending, setShowPending] = useState(false);
  useLayoutEffect(() => window.electron.onTaskbarTheme(setDark), []);
  useLayoutEffect(() => window.electron.onTaskbarPanelDismiss((closing, id) => setCloseId(closing ? id : 0)), []);
  // Start the entrance with the first playback snapshot whenever it arrives
  // promptly. Never wait for network artwork or delay an explicit dismissal.
  const awaitingSnapshot = !player.hasSnapshot && !title && motion !== "still";
  useEffect(() => {
    if (!awaitingSnapshot) return;
    const timer = window.setTimeout(() => setShowPending(true), 80);
    return () => window.clearTimeout(timer);
  }, [awaitingSnapshot]);
  if (awaitingSnapshot && !showPending && !closeId) return <div className="taskbar-panel" hidden />;

  const seek = (seconds: number) => {
    if (duration > 0) seekCompanion(Math.min(seconds, duration), playId, lyricTrack?.cid);
  };

  return <PanelFrame player={player} motion={motion} currentTime={currentTime} dark={dark} hue={hue} layout={options.layout}
    edge={params.get("edge") === "top" ? "top" : "bottom"} closeId={closeId} anchor={options.layout.cover ? anchor + "%" : slotCenter}
    slotCenter={slotCenter} slotWidth={Number(params.get("slotWidth")) || options.width}
    onCollapse={() => window.electron.taskbarPanelClose("start")}
    onClose={id => window.electron.taskbarPanelClose("finish", id)} onSeek={seek} onAction={action => sendCompanionCommand(action)}
    onVolume={volume => sendCompanionCommand("volume", { volume })}>
    {title ? <SyncedLyric key={playId} {...lyricTrack} variant="panel" layout={motion === "still" ? { ...options.layout, scroll: false } : options.layout} revision={retry}
      onRetry={() => setRetry(value => value + 1)} />
      : player.hasSnapshot ? <span>选择一首歌开始播放</span> : <PendingPlayback />}
  </PanelFrame>;
}

type PanelProps = {
  player: Omit<ReturnType<typeof usePlayState.getState>, "update">;
  currentTime: number;
  layout: TaskbarLayout;
  motion: TaskbarMotion;
  dark: boolean;
  hue?: number;
  anchor: string;
  slotCenter?: string;
  slotWidth: number;
  edge?: "top" | "bottom";
  preview?: boolean;
  closeId?: number;
  closing?: boolean;
  onCollapse: () => void;
  onClose: (closeId: number) => void;
  onSeek: (seconds: number) => void;
  onVolume: (volume: number) => void;
  onAction: (action: "togglePlayMode" | "togglePlay" | "prev" | "next") => void;
  children: ReactNode;
};

export function PanelFrame({ player, currentTime, layout, motion, dark, hue, anchor, slotCenter = "50%", slotWidth, edge = "bottom",
  preview, closeId = 0, closing = closeId > 0, onCollapse, onClose, onSeek, onVolume, onAction, children }: PanelProps) {
  const { title, artist, cover, playId, duration, volume, isMuted, isSingle, isPlaying, playMode } = player;
  const syncing = !player.hasSnapshot && !title;
  const mode = modes.find(item => item.value === playMode);
  const { material, changeMaterial } = useStageMaterial(preview);
  const seekKey = JSON.stringify([playId, player.lyricTrack?.bvid, player.lyricTrack?.aid, player.lyricTrack?.cid]);
  const [scrub, setScrub] = useState<{ seconds: number; committed: boolean }>();
  const canSeek = !closing && !syncing && Number.isFinite(duration) && duration > 0;
  useLayoutEffect(() => setScrub(undefined), [seekKey, canSeek]);
  // Report only gesture boundaries. The committed preview can outlive pointer
  // capture while waiting for the main player's playback snapshot.
  const dragging = !preview && canSeek && scrub?.committed === false;
  useLayoutEffect(() => {
    if (!dragging) return;
    window.electron.taskbarPanelScrubbing(true);
    return () => window.electron.taskbarPanelScrubbing(false);
  }, [dragging]);
  const caughtUp = scrub?.committed && Math.abs(currentTime - scrub.seconds) < .1;
  useEffect(() => {
    if (!scrub?.committed) return;
    // Keep the target visible until the main player's seek snapshot arrives.
    // An ignored command must not leave the panel stuck at the preview time.
    if (caughtUp) {
      setScrub(undefined);
      return;
    }
    const timer = window.setTimeout(() => setScrub(undefined), 500);
    return () => window.clearTimeout(timer);
  }, [scrub, caughtUp]);
  const previewTime = canSeek && !caughtUp ? scrub?.seconds : undefined;
  function commitSeek(seconds: number) {
    if (!canSeek) return;
    const target = Math.max(0, Math.min(seconds, duration));
    setScrub({ seconds: target, committed: true });
    onSeek(target);
  }
  const frame = useRef<HTMLElement>(null);
  const finish = useRef(onClose);
  useLayoutEffect(() => { finish.current = onClose; }, [onClose]);
  useLayoutEffect(() => {
    const element = frame.current;
    if (!closing || !element) return;
    element.dataset.folded = "true";
    // Keep the preview usable if a transition is dropped. The host still has its own 300 ms deadline.
    return waitForFold(element, motion === "still" ? 0 : 245, () => finish.current(closeId));
  }, [closing, closeId, motion]);
  return (
    <section ref={frame} className="taskbar-panel" inert={closing} data-dark={dark} aria-label={preview ? "歌词面板预览" : "播放面板"}
      data-motion={motion} data-edge={edge} data-closing={Boolean(closing)} data-preview={preview || undefined}
      data-scrubbing={previewTime !== undefined || undefined}
      data-field={material} data-skin={layout.skin} data-playing={isPlaying} data-syncing={syncing}
      style={{ ...coverAccent(hue), "--panel-anchor": anchor, "--lyric-rate": player.rate,
        "--slot-center": slotCenter, "--slot-half": slotWidth / 2 + "px" } as CSSProperties}>
      {layout.cover && <div className="panel-art-path" aria-hidden="true">
        <div className="panel-art"><TaskbarArtwork source={cover} /></div>
      </div>}
      <header>
        <div className="panel-info" key={playId || title}>
          <strong title={title}>{title || (syncing ? "Biu" : "暂无播放内容")}</strong>
          {title && <span>{artist || (isPlaying ? "正在播放" : "已暂停")}</span>}
        </div>
        <button type="button" className="panel-field" title="切换歌词光场" aria-label={"切换歌词光场，当前" + materials[material]}
          onClick={() => changeMaterial(material === "light" ? "water" : material === "water" ? "aurora" : "light")}>
          {materials[material]}
        </button>
        <button type="button" aria-label="收起歌词面板" title="收起" className="panel-collapse" onClick={onCollapse}>
          <RiArrowDownSLine size={21} />
        </button>
      </header>
      <div className="panel-stage">
        <StageLightfield material={material} />
        <PanelPlayback.Provider value={{ preview: previewTime, seek: canSeek ? commitSeek : undefined }}>
          {children}
        </PanelPlayback.Provider>
      </div>
      <CapsuleSeek key={seekKey} elapsed={previewTime ?? currentTime} duration={duration} disabled={!canSeek}
        onPreview={seconds => setScrub(seconds === undefined ? undefined : { seconds, committed: false })}
        onSeek={commitSeek} />
      <div className="panel-actions">
        <button type="button" title={mode?.desc} aria-label="切换播放模式" onClick={() => onAction("togglePlayMode")}>
          {mode?.icon}
        </button>
        <button type="button" title="上一首" aria-label="上一首" disabled={!title || isSingle} onClick={() => onAction("prev")}>
          <RiSkipBackFill size={21} />
        </button>
        <button type="button" className="panel-play" aria-label={isPlaying ? "暂停" : "播放"} disabled={!title}
          onClick={() => onAction("togglePlay")}>
          {isPlaying ? <RiPauseFill size={23} /> : <RiPlayFill size={23} />}
        </button>
        <button type="button" title="下一首" aria-label="下一首" disabled={!title || isSingle} onClick={() => onAction("next")}>
          <RiSkipForwardFill size={21} />
        </button>
        <CapsuleVolume volume={volume} isMuted={isMuted} disabled={!title}
          onVolumeChange={onVolume}
          onPrevious={isSingle ? undefined : () => onAction("prev")}
          onNext={isSingle ? undefined : () => onAction("next")} />
      </div>
    </section>
  );
}
