import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import Lyrics from "@/components/lyrics";
import { usePlayProgress } from "@/store/play-progress";

const fixture = vi.hoisted(() => ({
  item: { id: "first", bvid: "BV1", cid: "1" },
  store: {} as Record<string, any>,
  seek: vi.fn(),
}));
vi.mock("@/store/play-list", () => ({
  usePlayList: Object.assign((selector: any) => selector({ playId: fixture.item.id, getPlayItem: () => fixture.item }), {
    getState: () => ({ getPlayItem: () => fixture.item, seek: fixture.seek }),
  }),
}));
const lyricService = vi.hoisted(() => ({ request: vi.fn(async (..._args: any[]): Promise<any> => []), bodies: new Map<string, any>(), seq: 0 }));
vi.mock("@/service/web-player", () => ({ getWebPlayerInfo: vi.fn(async (params: any) => {
 const rows = await lyricService.request(params); const url = 'https://fixture.invalid/subtitle-' + (++lyricService.seq);
 lyricService.bodies.set(url, { body: (rows ?? []).map((row: any) => ({ from: row.time / 1000, content: row.text })) });
 return { code: 0, data: { subtitle: { subtitles: [{ subtitle_url: url }] } } };
}) }));
vi.mock("@/service/ai-lyrics", () => ({ getLyric: vi.fn(async (url: string) => lyricService.bodies.get(url)) }));
vi.mock("@/components/lyrics-search-modal", () => ({ default: () => null }));
vi.mock("@/components/lyrics/font-size-control", () => ({ default: () => null }));
vi.mock("@/components/lyrics/offset-control", () => ({ default: () => null }));
vi.mock("@/components/icon-button", () => ({ default: () => null }));
vi.mock("@heroui/react", () => ({
  addToast: vi.fn(),
  useDisclosure: () => ({ isOpen: false, onOpen: vi.fn(), onClose: vi.fn(), onOpenChange: vi.fn() }),
}));

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let scroll: ReturnType<typeof vi.fn>;
const nativeDescriptors = Object.fromEntries(["scrollTo", "clientHeight", "offsetTop"].map(key => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)]));
const render = () => act(async () => root.render(<Lyrics centered />));
const seek = (seconds: number) => act(() => usePlayProgress.getState().setCurrentTime(seconds));
const reader = () => host.querySelector<HTMLDivElement>('[aria-label="完整歌词"]')!;
const resume = () => Array.from(host.querySelectorAll('button')).find(node => node.textContent === "回到当前歌词");

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  fixture.item = { id: "first", bvid: "BV1", cid: "1" };
  fixture.store = { "BV1-1": {
    lyrics: "[00:01]<00:01.20>Hello <00:01.70>world\n[00:04]Plain line\n[00:08]Last line",
    tLyrics: "[00:04]译文", offset: 100,
  } };
  (window as any).electron = { getStore: vi.fn(async () => fixture.store), setStore: vi.fn() };
  scroll = vi.fn();
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: scroll });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get() { return this.getAttribute("role") === "region" ? 200 : 32; } });
  Object.defineProperty(HTMLElement.prototype, "offsetTop", { configurable: true, get() { return Number(this.getAttribute("data-lyric-index") ?? 0) * 80 + 100; } });
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount()); host.remove();
  usePlayProgress.setState(usePlayProgress.getInitialState(), true);
  vi.unstubAllGlobals();
  for (const [key, descriptor] of Object.entries(nativeDescriptors)) {
    if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor);
    else delete (HTMLElement.prototype as any)[key];
  }
});

it("follows playback, pauses on wheel without stopping highlight, and explicitly returns", async () => {
  await render(); seek(1.2);
  expect(reader().dataset.following).toBe("true");
  expect(scroll).toHaveBeenCalled();
  act(() => reader().dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaY: 120 })));
  expect(reader().dataset.following).toBe("false");
  expect(scroll).toHaveBeenLastCalledWith({ top: 0, behavior: "instant" });
  scroll.mockClear(); seek(4);
  expect(scroll).not.toHaveBeenCalled();
  expect(host.querySelector('[aria-current="true"]')?.textContent).toContain("Plain line");
  expect(resume()).toBeDefined();
  act(() => resume()!.click());
  expect(reader().dataset.following).toBe("true");
  expect(scroll).toHaveBeenCalled();
  expect(resume()).toBeUndefined();
  scroll.mockClear(); seek(8);
  expect(scroll).toHaveBeenCalled();
});

it("retains real word timing with offset, seek backwards, and plain-line fallback", async () => {
  await render();
  const reached = () => Array.from(host.querySelectorAll('[aria-current="true"] [data-reached]')).map(el => el.getAttribute("data-reached"));
  seek(1.15); expect(reached()).toEqual(["true", "false"]);
  seek(1.65); expect(reached()).toEqual(["true", "true"]);
  seek(1.15); expect(reached()).toEqual(["true", "false"]);
  seek(4); expect(reached()).toEqual([]);
  expect(host.querySelector('[aria-current="true"]')?.textContent).toContain("Plain line译文");
  expect(host.textContent).not.toContain("<00:");
});

it.each(["PageDown", "ArrowUp", "Home", "End", " "])("pauses for reading key %s", async key => {
  await render();
  act(() => reader().dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key })));
  expect(reader().dataset.following).toBe("false");
  scroll.mockClear(); seek(4);
  expect(scroll).not.toHaveBeenCalled();
});

it("pauses for pointer interaction and touch scrolling", async () => {
  await render();
  act(() => reader().dispatchEvent(new Event("pointerdown", { bubbles: true })));
  expect(reader().dataset.following).toBe("false");
  act(() => resume()!.click());
  act(() => reader().dispatchEvent(new Event("touchmove", { bubbles: true })));
  expect(reader().dataset.following).toBe("false");
});

it("resets reading mode on a new track and does not retain the old lyrics", async () => {
  await render();
  act(() => reader().dispatchEvent(new WheelEvent("wheel", { bubbles: true })));
  fixture.item = { id: "second", bvid: "BV2", cid: "2" };
  await render();
  expect(reader().dataset.following).toBe("true");
  expect(host.textContent).not.toContain("Hello");
  expect(resume()).toBeUndefined();
});

it("uses immediate following for reduced motion and stable line sizing while browsing", async () => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
  await render(); seek(1);
  const sizes = () => Array.from(host.querySelectorAll<HTMLElement>('[data-lyric-index]')).map(el => el.style.fontSize);
  const before = sizes();
  expect(scroll.mock.calls.at(-1)?.[0].behavior).toBe("instant");
  act(() => reader().dispatchEvent(new WheelEvent("wheel", { bubbles: true })));
  seek(4); expect(sizes()).toEqual(before);
});

it("uses an explicit lyric control to seek in seconds, applies offset and resumes following", async () => {
  await render();
  const line = host.querySelector<HTMLElement>('[data-lyric-index="1"]')!;
  act(() => line.click());
  expect(fixture.seek).not.toHaveBeenCalled();
  act(() => reader().dispatchEvent(new WheelEvent("wheel", { bubbles: true })));
  const jump = line.querySelector("button")!;
  expect(jump.getAttribute("aria-label")).toContain("Plain line");
  act(() => jump.click());
  expect(fixture.seek).toHaveBeenCalledExactlyOnceWith(3.9);
  expect(reader().dataset.following).toBe("true");
});

it("clamps an offset-adjusted jump before the beginning to zero", async () => {
  fixture.store["BV1-1"].offset = 1100;
  await render();
  act(() => host.querySelector<HTMLButtonElement>('[data-lyric-index="0"] button')!.click());
  expect(fixture.seek).toHaveBeenCalledExactlyOnceWith(0);
});


import {planPlaylist} from '@/pages/song-management/transfer';
it.each([{lyrics:'invalid cache'}, {tLyrics:'[00:01]translation only'}])('falls back from unusable cache to exact imported part', async cached=>{
 const plan=planPlaylist([{kind:'video',title:'collection',bvid:'BV1234567890',cid:'1199',pageTitle:'part100'}],[],[]);
 fixture.item=plan.additions[0] as any; fixture.store={'BV1234567890-1199':cached};
 lyricService.request.mockResolvedValue([{time:1000,text:'subtitle part100'}]);
 await render();expect(lyricService.request).toHaveBeenCalledWith({bvid:'BV1234567890',cid:1199});
 expect(host.textContent).toContain('subtitle part100');
});
it('continues online after cache read failure and retries failed requests',async()=>{
 (window.electron.getStore as any).mockRejectedValue(new Error('cache unavailable'));
 lyricService.request.mockRejectedValueOnce(new Error('request failed')).mockResolvedValueOnce([{time:1000,text:'recovered'}]);
 await render();expect(host.textContent).toContain('歌词加载失败');
 await act(async()=> Array.from(host.querySelectorAll('button')).find(x=>x.textContent==='重试歌词')!.click());
 expect(host.textContent).toContain('recovered');expect(host.textContent).not.toContain('歌词加载失败');
});
it('ignores previous track subtitle arriving after a new track',async()=>{
 fixture.store={};let resolve:any;lyricService.request.mockImplementationOnce(()=>new Promise(r=>{resolve=r}));
 await render();fixture.item={id:'second',bvid:'BV2',cid:'2'};lyricService.request.mockResolvedValue([{time:0,text:'new track'}]);await render();
 await act(async()=>resolve([{time:0,text:'old track'}]));expect(host.textContent).toContain('new track');expect(host.textContent).not.toContain('old track');
});
