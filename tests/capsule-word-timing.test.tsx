import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import TaskbarCapsule from "@/pages/taskbar-capsule";
import { usePlayState } from "@/pages/mini-player/play-state";
import { usePlayProgress } from "@/store/play-progress";

vi.mock("@/store/play-list", () => ({ usePlayList: vi.fn() }));
vi.mock("@/components/lyrics/get-lyrics", () => ({ getLyricsByBili: vi.fn() }));
vi.mock("@/pages/mini-player/use-companion-sync", () => ({ sendCompanionCommand: vi.fn() }));

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const seek = (seconds: number) => act(() => usePlayProgress.getState().setCurrentTime(seconds));

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  usePlayState.setState({ title: "Sample", playId: "sample", lyricTrack: { bvid: "BV1", cid: "1" } });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  usePlayState.setState(usePlayState.getInitialState(), true);
  usePlayProgress.setState(usePlayProgress.getInitialState(), true);
});

it("uses cached enhanced LRC metadata and latency offset through the real capsule entry", async () => {
  const store = { "BV1-1": { lyrics: "[00:01]<00:01.20>Hello <00:01.70>world\n[00:04]Plain text", offset: 100 } };
  vi.stubGlobal("electron", { getStore: vi.fn(async () => store), capsuleDetails: vi.fn(async () => {}) });
  try {
    await act(async () => root.render(<TaskbarCapsule />));
    const reaches = () => Array.from(host.querySelectorAll("[data-reached]")).map(el => el.getAttribute("data-reached"));
    seek(0.95);
    expect(reaches()).toEqual(["false", "false"]);
    seek(1.15);
    expect(reaches()).toEqual(["true", "false"]);
    seek(1.65);
    expect(reaches()).toEqual(["true", "true"]);
    seek(1.15);
    expect(reaches()).toEqual(["true", "false"]);
    seek(4);
    expect(reaches()).toEqual([]);
    expect(host.querySelector(".taskbar-capsule-lyric")?.textContent).toBe("Plain text");
  } finally {
    vi.unstubAllGlobals();
  }
});

import {SyncedLyric} from '@/components/current-lyric';
import {getLyricsByBili} from '@/components/lyrics/get-lyrics';
it('shows failure then recovers on retry revision across lyric surfaces',async()=>{
 (window as any).electron={getStore:vi.fn().mockRejectedValue(new Error('cache'))};
 vi.mocked(getLyricsByBili).mockRejectedValueOnce(new Error('network'));
 await act(async()=>root.render(<SyncedLyric bvid="BV1" cid="1199" variant="taskbar"/>));
 expect(host.textContent).toContain('歌词加载失败');
 vi.mocked(getLyricsByBili).mockResolvedValue([{time:0,text:'Recovered subtitle'}]);
 await act(async()=>root.render(<SyncedLyric bvid="BV1" cid="1199" variant="taskbar" revision={1}/>));
 expect(getLyricsByBili).toHaveBeenLastCalledWith({bvid:'BV1',cid:1199});expect(host.textContent).toContain('Recovered subtitle');
});
