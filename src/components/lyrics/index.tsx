import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { addToast, useDisclosure } from "@heroui/react";
import { RiPlayFill, RiTBoxLine } from "@remixicon/react";
import clsx from "classnames";
import { debounce } from "es-toolkit";

import type { WebPlayerParams } from "@/service/web-player";

import { usePlayList } from "@/store/play-list";
import { usePlayProgress } from "@/store/play-progress";
import { StoreNameMap } from "@shared/store";

import { notifyLyricsChanged, useLyricChanges } from "../current-lyric/changes";
import IconButton from "../icon-button";
import LyricsSearchModal from "../lyrics-search-modal";
import FontSizeControl from "./font-size-control";
import { getLyricsByBili } from "./get-lyrics";
import OffsetControl from "./offset-control";
import { parseTimedLyrics, type TimedLyricLine } from "../timed-lyrics-3d/timing";

type LyricLine = TimedLyricLine;

type PlayItem = ReturnType<ReturnType<typeof usePlayList.getState>["getPlayItem"]>;

const activeTextBase = "text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.35)]";

const DEFAULT_FONT_SIZE = 20;
const DEFAULT_OFFSET = 0;

const Lyrics = ({ color, centered, showControls }: { color?: string; centered?: boolean; showControls?: boolean }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const lineRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const [centerPadding, setCenterPadding] = useState(0);
  const playId = usePlayList(s => s.playId);
  const cid = usePlayList(s => s.getPlayItem?.()?.cid);
  const bvid = usePlayList(s => s.getPlayItem?.()?.bvid);
  const cacheRevision = useLyricChanges(bvid, cid);
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);
  const [translatedLyrics, setTranslatedLyrics] = useState<LyricLine[]>([]);
  const [offset, setOffset] = useState<number>(DEFAULT_OFFSET);
  const [fontSize, setFontSize] = useState<number>(DEFAULT_FONT_SIZE);
  const [isLoading, setIsLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [following, setFollowing] = useState(true);
  const { currentTime } = usePlayProgress();
  const currentMs = currentTime * 1000 + offset;

  const {
    isOpen: isSearchOpen,
    onOpen: onOpenSearch,
    onClose: onCloseSearch,
    onOpenChange: setIsSearchOpen,
  } = useDisclosure();

  const parseLrc = parseTimedLyrics;

  const tryLoadCachedLyrics = useCallback(async () => {
    const playItem = usePlayList.getState().getPlayItem();
    if (!playItem?.bvid || !playItem?.cid) return null;

    const store = await window.electron.getStore(StoreNameMap.LyricsCache);
    if (!store || typeof store !== "object") return null;

    return store[`${playItem.bvid}-${playItem.cid}`] ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playId]);

  useEffect(() => {
    let canceled = false;
    setOffset(DEFAULT_OFFSET);
    setFontSize(DEFAULT_FONT_SIZE);
    setFollowing(true);
    setLoadFailed(false);
    setLyrics([]);
    setTranslatedLyrics([]);

    const playItem = usePlayList.getState().getPlayItem();
    const fetchLyrics = async () => {
      if (!playItem?.cid) {
        setLyrics([]);
        setTranslatedLyrics([]);
        setIsLoading(false);
        return;
      }

      const cidAsNumber = Number(playItem.cid);
      if (!Number.isFinite(cidAsNumber) || cidAsNumber <= 0) {
        setLyrics([]);
        setTranslatedLyrics([]);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);

      try {
        const cached = await tryLoadCachedLyrics().catch(() => null);
        if (canceled) return;

        if (cached) {
          setOffset(typeof cached.offset === "number" ? cached.offset : DEFAULT_OFFSET);
          setFontSize(typeof cached.fontSize === "number" ? cached.fontSize : DEFAULT_FONT_SIZE);
          const cachedLines = parseLrc(cached.lyrics);
          if (cachedLines.length) {
            setLyrics(cachedLines);
            setTranslatedLyrics(parseLrc(cached.tLyrics));
            return;
          }
        }

        const params: WebPlayerParams = { cid: cidAsNumber };

        if (playItem.bvid) params.bvid = playItem.bvid;

        const aidAsNumber = playItem.aid ? Number(playItem.aid) : undefined;
        if (aidAsNumber && !Number.isNaN(aidAsNumber)) {
          params.aid = aidAsNumber;
        }

        const body = await getLyricsByBili(params);

        if (canceled) return;

        if (!body?.length) {
          setLyrics([]);
          setTranslatedLyrics([]);
          return;
        }

        setLyrics(body);
        setTranslatedLyrics([]);
      } catch {
        if (canceled) return;
        setLoadFailed(true);
        setLyrics([]);
        setTranslatedLyrics([]);
      } finally {
        if (!canceled) {
          setIsLoading(false);
        }
      }
    };

    void fetchLyrics();

    return () => {
      canceled = true;
    };
  }, [parseLrc, playId, bvid, cid, cacheRevision, tryLoadCachedLyrics, retry]);

  const translationMap = useMemo(() => {
    if (!translatedLyrics?.length) return new Map<number, string>();
    const map = new Map<number, string>();
    translatedLyrics.forEach(item => {
      map.set(item.time, item.text);
    });
    return map;
  }, [translatedLyrics]);

  const activeIndex = useMemo(() => {
    if (!lyrics.length) return -1;
    for (let i = lyrics.length - 1; i >= 0; i -= 1) {
      if (currentMs >= lyrics[i].time) return i;
    }
    return 0;
  }, [currentMs, lyrics]);

  const persistLyricsCache = useMemo(
    () =>
      debounce(async (playItem: PlayItem, nextOffset?: number, nextFontSize?: number) => {
        try {
          if (!playItem?.bvid || !playItem?.cid) return;
          const store = await window.electron.getStore(StoreNameMap.LyricsCache);
          const key = `${playItem.bvid}-${playItem.cid}`;
          const prev = store?.[key] || {};

          await window.electron.setStore(StoreNameMap.LyricsCache, {
            [key]: {
              ...prev,
              offset: nextOffset ?? 0,
              fontSize: nextFontSize ?? 0,
            },
          });
          notifyLyricsChanged(key);
        } catch {
          addToast({ color: "danger", title: "保存失败" });
        }
      }, 500),
    [],
  );

  const handleOffsetChange = useCallback(
    (next: number) => {
      setOffset(next);

      const playItem = usePlayList.getState().getPlayItem();
      const cid = playItem?.cid ? Number(playItem.cid) : undefined;
      if (!playItem?.bvid || cid === undefined || Number.isNaN(cid)) return;

      persistLyricsCache(playItem, next, fontSize);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fontSize, persistLyricsCache, playId],
  );

  const handleFontSizeChange = useCallback(
    (next: number) => {
      setFontSize(next);

      const playItem = usePlayList.getState().getPlayItem();
      const cid = playItem?.cid ? Number(playItem.cid) : undefined;
      if (!playItem?.bvid || cid === undefined || Number.isNaN(cid)) return;

      persistLyricsCache(playItem, offset, next);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [offset, persistLyricsCache, playId],
  );

  const updateCenterPadding = useCallback(() => {
    if (!following) return;
    if (activeIndex < 0) {
      setCenterPadding(0);
      return;
    }

    const measure = () => {
      const containerHeight = containerRef.current?.clientHeight ?? 0;
      const lineHeight = lineRefs.current[activeIndex]?.clientHeight ?? 0;
      if (containerHeight > 0 && lineHeight > 0) {
        const padding = Math.max(0, containerHeight / 2 - lineHeight / 2);
        setCenterPadding(padding);
        return true;
      }
      return false;
    };

    if (!measure()) {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }
      rafIdRef.current = requestAnimationFrame(() => {
        rafIdRef.current = null;
        void measure();
      });
    }
  }, [activeIndex, following]);

  const handleLyricsAdopted = useCallback(
    (nextLyrics?: string, nextTLyrics?: string) => {
      onCloseSearch();
      setFollowing(true);
      if (nextLyrics) {
        setLyrics(parseLrc(nextLyrics));
        setTranslatedLyrics(nextTLyrics ? parseLrc(nextTLyrics) : []);
      }
    },
    [onCloseSearch, parseLrc],
  );

  useEffect(() => {
    return () => {
      const cancelable = persistLyricsCache as { cancel?: () => void };
      cancelable.cancel?.();
    };
  }, [persistLyricsCache]);

  useEffect(() => {
    updateCenterPadding();
  }, [updateCenterPadding, fontSize, lyrics.length]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [activeIndex, following]);

  useEffect(() => {
    const handleResize = () => updateCenterPadding();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [updateCenterPadding]);

  useEffect(() => {
    const wrapper = containerRef.current;

    if (!following || activeIndex < 0) return;

    const el = lineRefs.current[activeIndex];
    if (el && wrapper) {
      const top = el.offsetTop - wrapper.clientHeight / 2 + el.clientHeight / 2;
      const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      wrapper.scrollTo({ top: Math.max(0, top), behavior: reduceMotion ? "instant" : "smooth" });
    }
  }, [activeIndex, centerPadding, following]);

  const pauseFollowing = () => {
    if (!lyrics.length || !following) return;
    // Stop any in-flight smooth scroll before handing control to the reader.
    const wrapper = containerRef.current;
    wrapper?.scrollTo({ top: wrapper.scrollTop, behavior: "instant" });
    setFollowing(false);
  };

  const renderLine = (line: LyricLine, index: number) => {
    const isActive = index === activeIndex;
    const translation = translationMap.get(line.time);
    const activeWeight = "font-semibold";
    const activeShadow = isActive ? activeTextBase : "";

    return (
      <div
        key={`${line.time}-${index}`}
        data-lyric-index={index}
        aria-current={isActive ? "true" : undefined}
        ref={node => {
          lineRefs.current[index] = node;
        }}
        className={clsx(
          "group/lyric-line relative w-full transform-none py-2 pr-9 transition-opacity duration-300 ease-out",
          centered ? "text-center" : "text-left",
          isActive ? "opacity-100" : "opacity-60",
        )}
        style={{ fontSize, transform: "none" }}
      >
        <div
          className={clsx("leading-snug break-words whitespace-pre-wrap", activeWeight, activeShadow)}
          style={{ color: color || undefined }}
        >
          {line.words ? (
            <span aria-label={line.text}>
              {line.words.map((word, wordIndex) => (
                <span key={wordIndex} aria-hidden="true"
                  data-reached={isActive && word.time <= currentMs}
                  style={{ opacity: isActive && word.time > currentMs ? 0.5 : 1 }}>
                  {word.text}
                </span>
              ))}
            </span>
          ) : line.text}
        </div>
        {Number.isFinite(line.time) && line.time >= 0 && (
          <button
            type="button"
            className="absolute right-1 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full bg-black/70 text-white opacity-70 hover:opacity-100 focus-visible:opacity-100"
            title="跳到此句"
            aria-label={`跳到此句：${line.text}`}
            onClick={() => {
              usePlayList.getState().seek(Math.max(0, (line.time - offset) / 1000));
              setFollowing(true);
            }}
          >
            <RiPlayFill aria-hidden="true" size={15} />
          </button>
        )}
        {translation ? (
          <div className="mt-1 text-sm break-words whitespace-pre-wrap text-white/80">{translation}</div>
        ) : null}
      </div>
    );
  };

  return (
    <>
      <div className="group/lyrics relative flex h-full w-full items-center justify-center overflow-hidden">
        <div
          ref={containerRef}
          className="relative h-full w-full max-w-4xl overflow-y-auto"
          role="region"
          aria-label="完整歌词"
          tabIndex={0}
          data-following={following}
          onWheel={pauseFollowing}
          onTouchMove={pauseFollowing}
          onPointerDown={event => { if (!(event.target as HTMLElement).closest("button")) pauseFollowing(); }}
          onKeyDown={event => {
            if (event.target === event.currentTarget && ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key)) {
              event.stopPropagation();
              pauseFollowing();
            }
          }}
          style={{
            WebkitMaskImage:
              "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.15) 6%, rgba(0,0,0,0.5) 12%, black 24%, black 76%, rgba(0,0,0,0.5) 88%, rgba(0,0,0,0.15) 94%, transparent 100%)",
            maskImage:
              "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.15) 6%, rgba(0,0,0,0.5) 12%, black 24%, black 76%, rgba(0,0,0,0.5) 88%, rgba(0,0,0,0.15) 94%, transparent 100%)",
          }}
        >
          {lyrics.length ? (
            <div
              className="space-y-2"
              style={{
                paddingTop: centerPadding,
                paddingBottom: centerPadding,
              }}
            >
              {lyrics.map((line, index) => renderLine(line, index))}
            </div>
          ) : (
            <div className="text-foreground/70 flex h-full items-center justify-center">
              {isLoading ? "歌词加载中..." : loadFailed ? "歌词加载失败，请稍后重试或手动搜索" : "暂无歌词"}
            </div>
          )}
        </div>

        {loadFailed && <button type="button" className="absolute bottom-16 rounded px-3 py-2" onClick={() => setRetry(value => value + 1)}>重试歌词</button>}

        {!following && lyrics.length > 0 && (
          <button type="button"
            className="absolute bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-black/75 px-4 py-2 text-sm text-white shadow-lg focus-visible:outline-2 focus-visible:outline-white"
            onClick={() => setFollowing(true)}>
            回到当前歌词
          </button>
        )}

        {showControls && (
          <div className="text-foreground/80 pointer-events-none absolute right-6 bottom-6 flex flex-col items-center space-y-3 text-sm transition-opacity duration-200">
            <div className="pointer-events-auto">
              <FontSizeControl value={fontSize} onChange={handleFontSizeChange} onOpenChange={() => {}} />
            </div>
            <div className="pointer-events-auto">
              <OffsetControl value={offset} onChange={handleOffsetChange} onOpenChange={() => {}} />
            </div>
            <div className="pointer-events-auto">
              <IconButton
                type="button"
                onPress={onOpenSearch}
                className="bg-foreground/20 text-foreground hover:bg-foreground/30 min-w-0 rounded-full text-xs font-semibold"
              >
                <RiTBoxLine size={16} />
              </IconButton>
            </div>
          </div>
        )}
      </div>
      <LyricsSearchModal isOpen={isSearchOpen} onOpenChange={setIsSearchOpen} onLyricsAdopted={handleLyricsAdopted} />
    </>
  );
};

export default Lyrics;
