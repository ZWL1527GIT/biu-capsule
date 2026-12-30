import { useEffect, useLayoutEffect, useState, useRef, type CSSProperties, type ReactNode, type PointerEvent } from "react";
import "./style.css";
import { useCapsuleAppearance, useCapsuleClickThrough, useTaskbarMaterial } from "./appearance";
import { waitForFold } from "./fold";

export interface CapsuleViewProps {
  onDrag?: (phase: "start" | "move" | "end", dx: number, dy: number, resize?: boolean) => void;
  onDetailsChange?: (expanded: boolean) => void;
  title?: string;
  lyric?: ReactNode;
  volumeControl?: ReactNode;
  cover?: ReactNode;
  progress?: ReactNode;
  isPlaying: boolean;
  isSingle?: boolean;
  onPrevious: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onClose: () => void;
}

/** Pure view; host supplies playback state and commands. No independent audio player. */
export function CapsuleView({
  onDrag,
  onDetailsChange,
  title,
  lyric,
  volumeControl,
  cover,
  progress,
  isPlaying,
  isSingle = false,
  onPrevious,
  onTogglePlay,
  onNext,
  onClose,
}: CapsuleViewProps) {
  const {fontSize, appearance, changeFont, changeAppearance, reset} = useCapsuleAppearance();
  const { motion } = useTaskbarMaterial();
  const shell = useRef<HTMLDivElement>(null);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [width, setWidth] = useState(window.innerWidth);
  useEffect(() => {
    const resize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const effectiveFont = Math.min(fontSize, Math.max(1, Math.floor((width - 76) / 16)));
  const [grace, setGrace] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const keyboard = useRef(true);
  useEffect(() => {
    const key = () => { keyboard.current = true; };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const dragStart = useRef<{ x: number; y: number; id: number; resize: boolean } | undefined>(undefined);
  const [dragging, setDragging] = useState(false);
  const beginDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || !onDrag) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStart.current = { x: event.screenX, y: event.screenY, id: event.pointerId, resize: event.currentTarget.classList.contains("taskbar-capsule-resize") };
    setDragging(true);
    onDrag("start", 0, 0, dragStart.current.resize);
  };
  const drag = (event: PointerEvent<HTMLButtonElement>, phase: "move" | "end") => {
    const start = dragStart.current;
    if (!start || start.id !== event.pointerId) return;
    onDrag?.(phase, event.screenX - start.x, event.screenY - start.y, start.resize);
    if (phase === "end") { dragStart.current = undefined; setDragging(false); }
  };
  const clickThrough = useCapsuleClickThrough();
  const expanded = !clickThrough && (dragging || grace || hovered || focused || appearanceOpen);
  useEffect(() => {
    const timer = setTimeout(() => setGrace(false), 12000);
    return () => clearTimeout(timer);
  }, []);
  const [upperRowsPresent, setUpperRowsPresent] = useState(true);
  useLayoutEffect(() => {
    if (expanded) {
      setUpperRowsPresent(true);
      onDetailsChange?.(true);
      return;
    }
    if (!shell.current) return;
    // Keep the 122 DIP window until the last visible part has folded.
    return waitForFold(shell.current, motion === "still" || clickThrough ? 0 : 285, () => {
      setUpperRowsPresent(false);
      onDetailsChange?.(false);
    });
  }, [expanded, onDetailsChange, motion, clickThrough]);
  return (
    <section className="taskbar-capsule window-drag" data-motion={motion} data-expanded={expanded} data-click-through={clickThrough} tabIndex={clickThrough ? -1 : 0} style={{ "--capsule-lyric-size": `${effectiveFont}px`, "--capsule-bg": appearance.background, "--capsule-fg": appearance.foreground, "--capsule-alpha": `${appearance.opacity}%` } as CSSProperties}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onPointerDownCapture={() => { keyboard.current = false; setFocused(false); }}
      onKeyDownCapture={() => { keyboard.current = true; setFocused(true); }}
      onFocusCapture={() => setFocused(keyboard.current)}
      onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setFocused(false); }} aria-label="任务栏边缘播放器">
      <div ref={shell} className="taskbar-capsule-shell" aria-hidden="true" />
      <button type="button" className="taskbar-capsule-compact-play window-no-drag"
        aria-label={isPlaying ? "\u5c01\u9762\uff1a\u6682\u505c" : "\u5c01\u9762\uff1a\u64ad\u653e"} title={title} aria-disabled={!title}
        onClick={() => { if (title) onTogglePlay(); }}>
        {cover || (isPlaying ? "\u23f8" : "\u25b6")}
      </button>
      <div className="taskbar-capsule-controls window-no-drag" hidden={!upperRowsPresent} inert={!expanded}>
        {cover}
        <button type="button" aria-label="上一首" title="上一首" disabled={!title || isSingle} onClick={onPrevious}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 5h2v14H5zm14 0v14L8 12z" />
          </svg>
        </button>
        <button
          type="button"
          aria-label={isPlaying ? "暂停" : "播放"}
          title={isPlaying ? "暂停" : "播放"}
          disabled={!title}
          onClick={onTogglePlay}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={isPlaying ? "M6 5h4v14H6zm8 0h4v14h-4z" : "M7 4v16l14-8z"} />
          </svg>
        </button>
        <button type="button" aria-label="下一首" title="下一首" disabled={!title || isSingle} onClick={onNext}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M17 5h2v14h-2zM5 5l11 7-11 7z" />
          </svg>
        </button>
        {volumeControl}
        <button type="button" className="taskbar-capsule-appearance-toggle" aria-expanded={appearanceOpen}
          aria-controls="taskbar-capsule-appearance" onClick={() => setAppearanceOpen(!appearanceOpen)}>外观</button>
        <button type="button" aria-label="关闭胶囊" title="关闭胶囊（继续播放）" onClick={onClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4z" />
          </svg>
        </button>
      </div>
      <div className="taskbar-capsule-copy">
        {appearanceOpen && <div id="taskbar-capsule-appearance" className="taskbar-capsule-appearance window-no-drag">
          <label title="背景不透明度">背景 <input type="range" min={20} max={100} value={appearance.opacity}
            aria-label="背景不透明度" aria-valuetext={`${appearance.opacity}%`}
            onChange={event => changeAppearance({ ...appearance, opacity: Number(event.currentTarget.value) })} /></label>
          <input type="color" list="capsule-background-swatches" title="背景颜色" aria-label="背景颜色" value={appearance.background}
            onChange={event => changeAppearance({ ...appearance, background: event.currentTarget.value })} />
          <input type="color" list="capsule-text-swatches" title="歌词颜色" aria-label="歌词颜色" value={appearance.foreground}
            onChange={event => changeAppearance({ ...appearance, foreground: event.currentTarget.value })} />
          <datalist id="capsule-background-swatches"><option value="#202127" /><option value="#101827" /><option value="#37242f" /></datalist>
          <datalist id="capsule-text-swatches"><option value="#f5f5f7" /><option value="#b7dcff" /><option value="#ffe0a3" /></datalist>
        <button type="button" aria-label="缩小歌词" title="缩小歌词字号" disabled={fontSize <= 16} onClick={() => changeFont(fontSize - 2)}>A−</button>
        <button type="button" aria-label="放大歌词" title="放大歌词字号；空间不足时请右键加宽胶囊" disabled={fontSize >= 28} onClick={() => changeFont(fontSize + 2)}>A+</button>
        <button type="button" aria-label="重置歌词字号" title={`当前 ${effectiveFont}px（设置 ${fontSize}px），点击恢复18px；右键调整宽度`} onClick={() => changeFont(18)}>↺</button>
          <button type="button" onClick={() => { reset(); }}>恢复默认</button>
        </div>}
        <div className="taskbar-capsule-title" hidden={!upperRowsPresent || appearanceOpen} aria-hidden={!expanded} title={title || "暂无播放内容"}>
          <span className="taskbar-capsule-text">{title || "暂无播放内容"}</span>
        </div>
        {onDrag && <button type="button" className="taskbar-capsule-drag window-no-drag" aria-label="拖动胶囊任意摆放"
          title="按住拖动，自由放置；右键可恢复停靠" onPointerDown={beginDrag}
          onPointerMove={event => drag(event, "move")} onPointerUp={event => drag(event, "end")}
          onPointerCancel={event => drag(event, "end")}>⠿</button>}
        {onDrag && <button type="button" className="taskbar-capsule-resize window-no-drag" aria-label="拖动调整胶囊宽度"
          title="左右拖动调整宽度" onPointerDown={beginDrag}
          onPointerMove={event => drag(event, "move")} onPointerUp={event => drag(event, "end")}
          onPointerCancel={event => drag(event, "end")}>↔</button>}
        <div className="taskbar-capsule-lyric window-no-drag"><span className="taskbar-capsule-text">{title ? lyric ?? title : <span className="taskbar-capsule-fallback">暂无播放内容</span>}</span></div>
      </div>
      {upperRowsPresent && progress && (
        <div className="taskbar-capsule-progress-row window-no-drag" inert={!expanded}>{progress}</div>
      )}
    </section>
  );
}
