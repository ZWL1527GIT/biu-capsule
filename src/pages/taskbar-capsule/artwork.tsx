import { memo, useLayoutEffect, useRef, useState } from "react";
import { formatUrlProtocol } from "@/common/utils/url";

// The fallback also supplies the artwork for the offline settings preview.
function Coast() {
  return (
    <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" focusable="false">
      <path fill="#9bcad1" d="M0 0h64v64H0z" />
      <path fill="#bad9da" d="M0 17Q35 22 64 8v34H0Z" />
      <circle cx="41" cy="20" r="10" fill="#ffe6b4" />
      <path fill="#5898a4" d="M0 35 11 17 29 35 42 27 55 32 64 26V64H0Z" />
      <path fill="#295469" d="M0 23 14 29 24 39 44 38 64 20V64H0Z" />
      <path fill="#183548" d="M0 38Q22 46 64 34V64H0Z" />
      <path stroke="#9ad5d9" strokeLinecap="round" strokeWidth="2" d="M34 42h10m-15 4h12m-2 5h5m-15 4h8" />
    </svg>
  );
}

export const TaskbarArtwork = memo(function TaskbarArtwork({ source }: { source?: string }) {
  const src = formatUrlProtocol(source);
  const incoming = useRef<HTMLImageElement>(null);
  const [layers, setLayers] = useState<{ shown?: string; previous?: string }>({});
  const ready = src === layers.shown;
  const previous = ready ? layers.previous : layers.shown;

  useLayoutEffect(() => {
    const image = incoming.current;
    if (!src || !image || typeof image.decode !== "function") {
      setLayers(old => old.shown || old.previous ? {} : old);
      return;
    }
    // Decode the actual foreground node. This also handles a quick return to
    // a still-mounted cover, where the browser won't fire another load event.
    if (ready) return;
    let cancelled = false;
    void image.decode().then(() => {
      if (!cancelled) setLayers(old => ({ shown: src, previous: old.shown }));
    }, () => {
      if (!cancelled) setLayers({});
    });
    return () => { cancelled = true; };
  }, [src, ready]);

  useLayoutEffect(() => {
    if (!previous) return;
    // Bound how long the old track can remain visible even during a run of
    // slow requests. Once ready, allow the longest cover fade (190 ms) to end.
    const timer = window.setTimeout(() => {
      setLayers(old => {
        if (ready) return old.previous === previous ? { shown: old.shown } : old;
        return old.shown === previous ? {} : old;
      });
    }, ready ? 210 : 280);
    return () => window.clearTimeout(timer);
  }, [previous, ready]);

  return (
    <span className="taskbar-artwork" aria-hidden="true">
      {src && previous && <img key={previous} src={previous} data-outgoing="" alt="" draggable={false} />}
      {src && <img key={src} ref={incoming} src={src} alt="" draggable={false} decoding="async" data-ready={ready} />}
      <Coast />
    </span>
  );
});
