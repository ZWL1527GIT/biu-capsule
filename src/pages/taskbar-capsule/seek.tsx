import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { formatDuration } from "@/common/utils/time";

import "./seek.css";

interface Props {
  elapsed: number;
  duration: number;
  variant?: "panel" | "inline" | "floating";
  disabled?: boolean;
  onPreview?: (seconds: number | undefined) => void;
  onSeek: (seconds: number) => void;
}

// Don't send a stream of conflicting seek commands while dragging across a companion window.
export function CapsuleSeek({ elapsed, duration, variant = "panel", disabled, onPreview, onSeek }: Props) {
  const inline = variant === "inline";
  const floating = variant === "floating";
  // A pen and a mouse can both be primary pointers. Only the one which
  // started a drag may update it, cancel it or commit a seek.
  const pending = useRef<{ pointerId: number; seconds: number } | null>(null);
  const [drag, setDrag] = useState<number>();
  const [hover, setHover] = useState<number>();
  const limit = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const clamp = (value: number) => Number.isFinite(value) ? Math.max(0, Math.min(value, limit)) : 0;
  const value = clamp(drag ?? elapsed);
  const target = drag ?? hover;
  const unavailable = disabled || !limit;
  useLayoutEffect(() => {
    if (!unavailable) return;
    pending.current = null;
    setDrag(undefined);
    setHover(undefined);
  }, [unavailable]);
  function position(event: PointerEvent<HTMLInputElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const inset = inline ? 0 : floating ? 3 : 4.5;
    const fraction = (event.clientX - bounds.left - inset) / Math.max(1, bounds.width - inset * 2);
    return clamp(Math.round(fraction * limit * 10) / 10);
  }
  function preview(event: PointerEvent<HTMLInputElement>) {
    const seconds = position(event);
    if (pending.current?.seconds === seconds) return;
    pending.current = { pointerId: event.pointerId, seconds };
    setDrag(seconds);
    onPreview?.(seconds);
  }
  function release(seconds?: number) {
    if (!pending.current) return;
    pending.current = null;
    setDrag(undefined);
    setHover(undefined);
    onPreview?.(undefined);
    if (seconds !== undefined && !unavailable) onSeek(seconds);
  }
  function cancel(event: PointerEvent<HTMLInputElement>) {
    if (pending.current?.pointerId === event.pointerId) release();
  }
  return (
    <div className={inline ? "inline-scrub" : floating ? "floating-scrub" : "panel-progress"} style={{
      "--elapsed": (limit ? value / limit * 100 : 0) + "%",
      "--preview": (limit ? clamp(target ?? value) / limit * 100 : 0) + "%",
    } as CSSProperties}>
      {!inline && <time>{formatDuration(value)}</time>}
      <div className="capsule-seek-track">
        <input type="range" className={inline ? "taskbar-inline-seek" : floating ? "taskbar-capsule-progress" : undefined}
          aria-label={inline ? "任务栏播放进度" : floating ? "胶囊播放进度" : "播放进度"} aria-valuetext={formatDuration(value)}
          min={0} max={limit || 1} step={0.1} disabled={unavailable} value={value}
          onPointerDown={event => {
            if (unavailable || event.button !== 0 || !event.isPrimary) return;
            event.preventDefault();
            if (pending.current) return;
            event.currentTarget.focus({ preventScroll: true });
            event.currentTarget.setPointerCapture(event.pointerId);
            preview(event);
          }}
          onPointerMove={event => {
            if (!event.isPrimary || unavailable) return;
            if (!pending.current) setHover(position(event));
            else if (pending.current.pointerId === event.pointerId) preview(event);
          }}
          onPointerLeave={() => setHover(undefined)}
          onPointerUp={event => {
            if (pending.current?.pointerId === event.pointerId) release(position(event));
          }}
          onPointerCancel={cancel}
          onLostPointerCapture={cancel}
          onKeyDown={event => {
            if (event.key === "Escape" && pending.current !== null) {
              event.preventDefault();
              event.stopPropagation();
              const { pointerId } = pending.current;
              release();
              if (event.currentTarget.hasPointerCapture(pointerId)) event.currentTarget.releasePointerCapture(pointerId);
            }
          }}
          onChange={event => {
            if (!unavailable && pending.current === null) onSeek(clamp(event.currentTarget.valueAsNumber));
          }} />
        {limit > 0 && target !== undefined && (
          <span className="seek-hint" aria-hidden="true">{formatDuration(clamp(target))}</span>
        )}
      </div>
      {!inline && <time>{formatDuration(limit)}</time>}
    </div>
  );
}
