import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import type { TimedLyricLine } from "./timing";

// Browsing moves only the visible rows. Playback continues on its own clock.
export function useLyricBrowse(lines: TimedLyricLine[], playing: number, enabled: boolean) {
  const wheel = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState<{ position: number }>();
  const focusCenter = useRef(false);
  const position = enabled && cursor && cursor.position < lines.length ? cursor.position : undefined;
  const liveRow = useRef(playing);
  useLayoutEffect(() => { liveRow.current = playing; }, [playing]);

  useLayoutEffect(() => {
    setCursor(undefined);
    focusCenter.current = false;
  }, [lines, enabled]);

  useEffect(() => {
    if (!cursor) return;
    const timer = window.setTimeout(() => {
      // Keep keyboard navigation on the live row, without taking focus from other controls.
      const active = document.activeElement;
      focusCenter.current = !!active && (wheel.current?.contains(active) ||
        wheel.current?.nextElementSibling === active);
      setCursor(undefined);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [cursor]);

  useLayoutEffect(() => {
    if (!focusCenter.current) return;
    focusCenter.current = false;
    wheel.current?.querySelector<HTMLButtonElement>('[data-distance="0"]')?.focus({ preventScroll: true });
  }, [cursor]);

  useEffect(() => {
    const element = wheel.current;
    if (!enabled || !element) return;
    let pixels = 0;
    let last = -Infinity;
    function browse(event: WheelEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
          !event.deltaY || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
      event.preventDefault();
      event.stopPropagation();
      // Accumulate trackpad deltas, discarding stale momentum on reversal.
      if (event.timeStamp - last > 180 || pixels * event.deltaY < 0) pixels = 0;
      last = event.timeStamp;
      pixels += event.deltaMode === 0 ? event.deltaY : Math.sign(event.deltaY) * 48;
      if (Math.abs(pixels) < 48) return;
      const step = Math.sign(pixels);
      pixels = 0;
      const origin = Math.max(0, liveRow.current);
      focusCenter.current = !!element?.contains(document.activeElement);
      setCursor(current => {
        const from = current?.position ?? origin;
        const next = Math.max(0, Math.min(lines.length - 1, from + step));
        return !current && next === from ? undefined : { position: next };
      });
    }
    element.addEventListener("wheel", browse, { passive: false });
    return () => element.removeEventListener("wheel", browse);
  }, [enabled, lines]);

  function follow(restoreFocus = false) {
    focusCenter.current = restoreFocus && position !== undefined;
    setCursor(undefined);
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, row: number) {
    if (!enabled || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === "Escape" && position !== undefined) {
      follow(true);
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      const next = row + (event.key === "ArrowUp" ? -1 : 1);
      if (next >= 0 && next < lines.length) {
        focusCenter.current = true;
        setCursor({ position: next });
      }
    } else return;
    event.preventDefault();
    event.stopPropagation();
  }

  return { wheel, position, follow, onKeyDown };
}
