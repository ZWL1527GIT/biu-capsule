import React, { act } from "react";
import { MemoryRouter } from "react-router";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { getDashUrl } from "@/common/utils/audio";
import { getWebInterfaceView } from "@/service/web-interface-view";
import { usePlayList, type PlayData } from "@/store/play-list";
import { usePlaylistGroups } from "@/store/playlist-groups";
import MusicPageList from "@/components/music-page-list";
import PlaylistPanel from "@/components/playlist-panel";
import SongManagement from "@/pages/song-management";
import { parsePlaylist, planPlaylist, serializePlaylist } from "@/pages/song-management/transfer";
import { hydratePlaylist } from "@/pages/song-management/hydrate";

vi.mock("@/common/utils/audio", () => ({
  getAudioUrl: vi.fn(async () => ({ audioUrl: "https://audio.test/a.mp3" })),
  getDashUrl: vi.fn(async () => ({ audioUrl: "https://video.test/a.mp3", isLossless: false })),
  isUrlValid: vi.fn(url => typeof url === "string" && url.length > 0),
}));
vi.mock("@/common/utils/play-report", () => ({
  beginPlayReport: vi.fn(),
  endPlayReport: vi.fn(),
  reportHeartbeat: vi.fn(),
}));
vi.mock("@/service/web-interface-view", () => ({ getWebInterfaceView: vi.fn() }));
vi.mock("@/service/audio-song-info", () => ({ getAudioSongInfo: vi.fn() }));
vi.mock("@/service/player-pagelist", () => ({ getPlayerPagelist: vi.fn() }));
vi.mock("@/store/user", () => ({ useUser: (selector: any) => selector({ user: undefined }) }));
vi.mock("@/store/modal", () => ({ useModalStore: { getState: () => ({}) } }));
vi.mock("@/components/discover-panel", () => ({ default: () => null }));
vi.mock("@/components/music-playlist-drawer/menu", () => ({ getMenus: () => [] }));
vi.mock("@/components/scroll-container", () => ({ default: ({ children }: any) => <div>{children}</div> }));
// JSDOM cannot measure the virtualizer viewport; render the same real list-item components for every row.
vi.mock("@/components/virtual-list", () => ({
  VirtualList: ({ data, renderItem }: any) => (
    <div>{data.map((row: any, index: number) => renderItem(row, { index }))}</div>
  ),
}));
vi.mock("@heroui/react", async () => ({
  ...(await vi.importActual<typeof import("@heroui/react")>("@heroui/react")),
  addToast: vi.fn(),
}));

const bvid = "BV1234567890";
const collectionTitle = "Fixture collection";
const artist = "Fixture Artist";
const cover = "https://i0.hdslb.com/bfs/archive/fixture.jpg";
const fixture = (count = 100): PlayData[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `old-${index + 1}`,
    type: "mv",
    bvid,
    aid: "123",
    cid: String(1100 + index),
    title: collectionTitle,
    ownerName: artist,
    ownerMid: 99,
    cover,
    hasMultiPart: count > 1,
    pageIndex: index + 1,
    pageTitle: index < 2 ? "Same part title" : `Fixture Part ${index + 1}`,
    pageCover: `https://i0.hdslb.com/bfs/archive/part-${index + 1}.jpg`,
    totalPage: count,
    duration: 61 + index,
    audioUrl: "https://forbidden.test/secret.m4a?token=private",
    videoUrl: "https://forbidden.test/stream.mp4",
  }));
const envelope = (songs: unknown[]) => JSON.stringify({ format: "biu-playlist", version: 1, songs });
const response = (rows = fixture()) => ({
  code: 0,
  data: {
    bvid,
    aid: 123,
    title: collectionTitle,
    pic: cover,
    owner: { name: artist, mid: 99 },
    pages: rows.map(row => ({
      cid: Number(row.cid),
      page: row.pageIndex,
      part: row.pageTitle,
      first_frame: row.pageCover,
      duration: row.duration,
    })),
  },
});
let host: HTMLDivElement, root: Root;
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.mocked(getDashUrl).mockResolvedValue({ audioUrl: "https://video.test/a.mp3", isLossless: false } as any);
  usePlayList.getState().clear();
  await usePlayList.getState().init();
  usePlaylistGroups.setState({ groupBy: "artist", autoFollow: false, panelCollapsed: false });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  usePlayList.getState().clear();
  vi.unstubAllGlobals();
});
const render = async (view: React.ReactNode) => {
  await act(async () => root.render(<MemoryRouter>{view}</MemoryRouter>));
};
const click = async (label: string) => {
  const el = Array.from(host.querySelectorAll("button")).find(el => el.textContent?.includes(label));
  expect(el).toBeTruthy();
  await act(async () => el!.click());
};
const readBlob = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsText(blob);
  });
const upload = async (text: string) => {
  const file = new File([text], "fixture.json", { type: "application/json" });
  Object.defineProperty(file, "text", { value: async () => text });
  const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
};
it("exports through React, imports 100 exact pages with metadata and preserves playback; real group and page UI play the chosen CID", async () => {
  const rows = fixture();
  usePlayList.setState({ list: rows });
  let blob: Blob | undefined;
  vi.stubGlobal(
    "URL",
    Object.assign(class extends URL {}, {
      createObjectURL: (value: Blob) => {
        blob = value;
        return "blob:fixture";
      },
      revokeObjectURL: vi.fn(),
    }),
  );
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  await render(<SongManagement />);
  await click("导出播放列表");
  expect(blob).toBeDefined();
  const exported = await readBlob(blob!);
  expect((JSON.parse(exported) as { version: number }).version).toBe(2);
  expect(exported).not.toMatch(/forbidden\.test|token=private|old-1/);
  const existing: PlayData = {
    id: "existing-local",
    type: "audio",
    source: "local",
    title: "Already playing",
    audioUrl: "file:///fake/current.mp3",
  };
  await act(async () => usePlayList.setState({ list: [existing], playId: existing.id }));
  await upload(exported);
  expect(host.textContent).toContain("Same part title");
  await click("确认添加到播放列表");
  expect(usePlayList.getState().playId).toBe(existing.id);
  const imported = usePlayList.getState().list.slice(1);
  expect(imported).toHaveLength(100);
  expect(imported.map(row => row.cid)).toEqual(rows.map(row => row.cid));
  for (let i = 0; i < 100; i++) {
    const { id, audioUrl, videoUrl, ...expected } = rows[i];
    expect(imported[i]).toMatchObject(expected);
  }
  expect(getWebInterfaceView).not.toHaveBeenCalled();
  expect(planPlaylist(parsePlaylist(exported).songs, imported, []).duplicate).toBe(100);
  await render(<PlaylistPanel />);
  expect(host.textContent).toContain(artist);
  expect(host.textContent).toContain(collectionTitle);
  const collection = host.querySelector('button[title="Fixture collection"]');
  expect(collection).toBeTruthy();
  if (collection?.getAttribute("aria-expanded") === "false") await act(async () => (collection as HTMLElement).click());
  expect(imported.every(row => Array.from(host.querySelectorAll("[data-songkey]")).some(el => el.getAttribute("data-songkey") === row.id))).toBe(true);
  await act(async () => {
    await usePlayList.getState().playListItem(imported[0].id);
  });
  await render(<MusicPageList />);
  expect(host.textContent).toContain("Fixture Part 100");
  expect(Array.from(host.querySelectorAll("span")).filter(el => el.textContent === "Same part title")).toHaveLength(2);
  const last = Array.from(host.querySelectorAll("span"))
    .find(el => el.textContent === "Fixture Part 100")
    ?.closest('[role="button"]');
  expect(last).toBeTruthy();
  await act(async () => {
    (last as HTMLElement).click();
  });
  expect(usePlayList.getState().playId).toBe(imported[99].id);
  expect(getDashUrl).toHaveBeenLastCalledWith(bvid, rows[99].cid);
});
it("hydrates legacy v1 rows by one BVID lookup and exact CID, not ambiguous title", async () => {
  vi.mocked(getWebInterfaceView).mockResolvedValue(response(fixture(2)) as any);
  const oldRows = parsePlaylist(
    envelope([1101, 1100].map(cid => ({ kind: "video", title: "Same part title", bvid, cid: String(cid) }))),
  ).songs;
  const result = await hydratePlaylist(oldRows);
  expect(getWebInterfaceView).toHaveBeenCalledTimes(1);
  const parts = planPlaylist(result.songs, [], []).additions;
  expect(parts.map(row => row.cid)).toEqual(["1101", "1100"]);
  expect(parts.map(row => row.pageIndex)).toEqual([2, 1]);
  expect(parts.map(row => row.title)).toEqual([collectionTitle, collectionTitle]);
});
it("on lookup error keeps identifiable exact CID without trying the first page; warning remains explicit", async () => {
  vi.mocked(getWebInterfaceView).mockRejectedValue(new Error("offline"));
  const songs = parsePlaylist(envelope([{ kind: "video", title: "Offline part", bvid, cid: "1101" }])).songs;
  const result = await hydratePlaylist(songs);
  expect(result.warnings.length).toBeGreaterThan(0);
  const parts = planPlaylist(result.songs, [], []).additions;
  expect(parts).toHaveLength(1);
  expect(parts[0].cid).toBe("1101");
  expect(parts[0].audioUrl).toBeUndefined();
});

it("ambiguous or unavailable legacy CID-less videos never guess the first part", async () => {
  vi.mocked(getWebInterfaceView).mockResolvedValue(response(fixture(2)) as any);
  const ambiguous = parsePlaylist(envelope([{ kind: "video", title: "Same part title", bvid }])).songs;
  const result = await hydratePlaylist(ambiguous);
  expect(result.warnings.length).toBeGreaterThan(0);
  const parts = planPlaylist(result.songs, [], []).additions;
  expect(parts).toHaveLength(1);
  expect(parts[0].cid).toBeUndefined();
  expect(parts[0]).toMatchObject({ importNeedsSelection: true });
  usePlayList.setState({ list: parts });
  await usePlayList.getState().playListItem(parts[0].id);
  await Promise.resolve();
  expect(getDashUrl).not.toHaveBeenCalled();
  expect(getWebInterfaceView).toHaveBeenCalledTimes(1);
});
it("a legacy CID absent from response never silently remaps to another CID", async () => {
  vi.mocked(getWebInterfaceView).mockResolvedValue(response(fixture(2)) as any);
  const input = parsePlaylist(envelope([{ kind: "video", title: "Same part title", bvid, cid: "998877" }])).songs;
  const result = await hydratePlaylist(input);
  expect(result.warnings.length).toBeGreaterThan(0);
  const parts = planPlaylist(result.songs, [], []).additions;
  expect(parts).toHaveLength(1);
  expect(parts[0].cid).toBe("998877");
});

it("only exports public approved image hosts; ignores credentials, local paths, external URLs, and forged video links", () => {
  const fake = fixture(3).map(row => ({ ...row }));
  fake[0].cover = "https://i0.hdslb.com/bfs/a.jpg?token=supersecret";
  fake[0].pageCover = "https://i0.hdslb.com.evil.example/a.jpg";
  fake[1].cover = "file:///D:/secret.jpg";
  fake[1].pageCover = "https://user:pass@i0.hdslb.com/bfs/a.jpg";
  fake[2].cover = "https://i0.hdslb.com:3030/bfs/a.jpg";
  fake[2].pageCover = "https://evil.example/bfs/a.jpg";
  const result = serializePlaylist(fake, []);
  expect(result.text).not.toMatch(/supersecret|evil\.example|file:|user:pass|3030|forbidden\.test/);
  const parsed = JSON.parse(result.text) as { songs: Record<string, unknown>[] };
  expect(parsed.songs[0].cover).toBe("https://i0.hdslb.com/bfs/a.jpg");
  expect(parsed.songs[0].pageCover).toBeUndefined();
  expect(parsed.songs[1].cover).toBeUndefined();
  expect(parsed.songs[1].pageCover).toBeUndefined();
  expect(parsed.songs[2].cover).toBeUndefined();
  expect(parsed.songs[2].pageCover).toBeUndefined();
  parsed.songs[0].url = "https://evil.example/path";
  parsed.songs[0].cover = "https://evil.example/image.jpg";
  parsed.songs[0].audioUrl = "https://evil.example/audio.mp3";
  const safe = parsePlaylist(JSON.stringify(parsed)).songs;
  const additions = planPlaylist(safe, [], []).additions;
  expect(additions[0].cover).toBeUndefined();
  expect(additions[0].audioUrl).toBeUndefined();
  expect(additions[0].cid).toBe(fake[0].cid);
  expect(JSON.stringify(additions)).not.toContain("evil.example");
});

it("reimport v2 repairs existing legacy thin rows without adding duplicates or replacing playback identity/cache", async () => {
  const rows = fixture(2);
  const existing: PlayData[] = rows.map((row, index) => ({
    id: `existing-v1-${index}`,
    type: "mv",
    bvid: row.bvid,
    cid: row.cid,
    title: row.title,
    audioUrl: `https://video.test/existing-${index}.mp3`,
    videoUrl: `https://video.test/existing-${index}.mp4`,
  }));
  usePlayList.setState({ list: existing, playId: existing[0].id });
  await render(<SongManagement />);
  await upload(serializePlaylist(rows, []).text);
  const preview = host.querySelector('[aria-label="播放列表导入预览"]')!;
  expect(preview.textContent).toContain("可添加 0");
  expect(preview.textContent).toContain("可补全已有资料 2");
  const confirm = Array.from(host.querySelectorAll("button")).find(el =>
    el.textContent?.includes("确认添加到播放列表"),
  )!;
  expect(confirm.disabled).toBe(false);
  await click("确认添加到播放列表");
  const state = usePlayList.getState();
  expect(state.playId).toBe(existing[0].id);
  expect(state.list).toHaveLength(2);
  state.list.forEach((item, index) => {
    expect(item).toMatchObject({
      id: existing[index].id,
      cid: existing[index].cid,
      audioUrl: existing[index].audioUrl,
      videoUrl: existing[index].videoUrl,
      ownerName: rows[index].ownerName,
      cover: rows[index].cover,
      pageTitle: rows[index].pageTitle,
      pageIndex: rows[index].pageIndex,
      totalPage: rows[index].totalPage,
      hasMultiPart: true,
      duration: rows[index].duration,
    });
  });
  expect(host.textContent).toContain("已添加 0 首");
  expect(host.textContent).toContain("补全已有歌曲资料 2 首");
  expect(getWebInterfaceView).not.toHaveBeenCalled();
});
