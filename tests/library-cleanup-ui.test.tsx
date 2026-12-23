import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import Cleanup from "../src/components/library-cleanup";
import Page from "../src/pages/song-management";
const mocks = vi.hoisted(() => ({ view: vi.fn(), state: { list: [] as any[], playId: "", nextId: "" } }));
vi.mock("@/service/web-interface-view", () => ({ getWebInterfaceView: mocks.view }));
vi.mock("@/store/play-list", () => {
  const hook: any = (selector: any) => selector(mocks.state);
  hook.getState = () => mocks.state;
  hook.setState = (fn: any) => {
    Object.assign(mocks.state, fn(mocks.state));
  };
  return { usePlayList: hook };
});
vi.mock("@/store/settings", () => ({ useSettings: { getState: () => ({ localMusicDirs: [] }) } }));
vi.mock("@/components/scroll-container", () => ({ default: ({ children }: any) => <div>{children}</div> }));
let host: HTMLDivElement, root: Root;
const song = (id: string) => ({ id, bvid: `BV${id}`, title: id });
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  localStorage.clear();
  mocks.state.list = [];
  mocks.state.playId = "";
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
const render = async (view: React.ReactNode) => {
  await act(async () => root.render(view));
};
const button = (label: string) =>
  Array.from(host.querySelectorAll("button")).find(b => b.textContent?.includes(label))!;
const click = async (label: string) => {
  expect(button(label)).toBeTruthy();
  await act(async () => button(label).click());
};
it("real song-management entry renders styled HeroUI action separately and idle/empty states", async () => {
  await render(<Page />);
  expect(host.textContent).toContain("备份与导入当前播放列表");
  expect(host.textContent).toContain("当前播放列表为空");
  expect(button("检查失效歌曲")).toBeDisabled();
  expect(button("检查失效歌曲").className).toContain("bg-primary");
  expect(button("确认清理").className).toContain("border");
  mocks.state.list = [song("1")];
  await render(<Page />);
  expect(host.textContent).toContain("尚未检查");
  expect(host.textContent).not.toContain("检查完成");
  expect(mocks.view).not.toHaveBeenCalled();
});
it("reports actual asynchronous progress and mixed outcomes, requires confirmation and logs only removed rows", async () => {
  let resolve!: (x: any) => void;
  mocks.view
    .mockImplementationOnce(
      () =>
        new Promise(r => {
          resolve = r;
        }),
    )
    .mockResolvedValueOnce({ code: -404 })
    .mockRejectedValueOnce(new Error("offline"));
  const onRemove = vi.fn(async (_ids: string[], _signature: string) => ["2"]);
  await render(
    <Cleanup
      songs={[song("1"), song("2"), song("3"), { id: "local", title: "local", source: "local" }]}
      onRemove={onRemove}
    />,
  );
  await click("检查失效歌曲");
  expect(host.textContent).toContain("已检查 0 / 4");
  expect(button("确认清理")).toBeDisabled();
  await act(async () => resolve({ code: 0 }));
  expect(host.textContent).toContain("检查完成：已检查 4 / 4");
  expect(host.textContent).toContain("有效 1 首 · 失效 1 首 · 未知/未校验 2 首");
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  await click("确认清理");
  expect(onRemove).not.toHaveBeenCalled();
  confirm.mockReturnValue(true);
  await click("确认清理");
  expect(onRemove.mock.calls[0][0]).toEqual(["2"]);
  expect(host.textContent).toContain("清理 1 首，1 次");
});
it("queue change while checking discards old response and blocks stale removal", async () => {
  let resolve!: (x: any) => void;
  mocks.view.mockImplementation(
    () =>
      new Promise(r => {
        resolve = r;
      }),
  );
  const remove = vi.fn();
  await render(<Cleanup songs={[song("1")]} onRemove={remove} />);
  await click("检查失效歌曲");
  await render(<Cleanup songs={[{ ...song("1"), bvid: "BVnew" }]} onRemove={remove} />);
  await act(async () => resolve({ code: -404 }));
  expect(host.textContent).toContain("请重新检查");
  expect(button("确认清理")).toBeDisabled();
  expect(remove).not.toHaveBeenCalled();
});
it("completed results invalidate on replacement; currently playing missing video stays protected", async () => {
  mocks.view.mockResolvedValue({ code: -404 });
  const remove = vi.fn();
  await render(<Cleanup songs={[song("1")]} currentId="1" onRemove={remove} />);
  await click("检查失效歌曲");
  expect(button("确认清理")).toBeDisabled();
  expect(host.textContent).toContain("正在播放，保留");
  await render(<Cleanup songs={[song("2")]} onRemove={remove} />);
  expect(host.textContent).toContain("请重新检查");
  expect(button("确认清理")).toBeDisabled();
});
it("real page atomically rejects queue changes during confirmation and preserves current playback", async () => {
  mocks.state.list = [song("1"), song("2")];
  mocks.state.playId = "2";
  mocks.view.mockResolvedValue({ code: -404 });
  await render(<Page />);
  await click("检查失效歌曲");
  vi.spyOn(window, "confirm").mockImplementation(() => {
    mocks.state.list = [{ ...song("1"), bvid: "BVnew" }, song("2")];
    return true;
  });
  await click("确认清理");
  expect(mocks.state.list).toHaveLength(2);
  expect(localStorage.getItem("biu-library-cleanup-log-v1")).toBe("[]");
});
it("real page clears only confirmed missing nonplaying rows and retains valid/unknown/local entries", async () => {
  mocks.state.list = [song("1"), song("2"), song("3"), song("4"), { id: "local", title: "local", source: "local" }];
  mocks.state.playId = "2";
  mocks.view
    .mockResolvedValueOnce({ code: -404 })
    .mockResolvedValueOnce({ code: -404 })
    .mockResolvedValueOnce({ code: 0 })
    .mockResolvedValueOnce({ code: -403 });
  vi.spyOn(window, "confirm").mockReturnValue(true);
  await render(<Page />);
  await click("检查失效歌曲");
  await click("确认清理");
  expect(mocks.state.list.map(x => x.id)).toEqual(["2", "3", "4", "local"]);
  const logs: any = JSON.parse(localStorage.getItem("biu-library-cleanup-log-v1")!);
  expect(logs[0].removed).toEqual([{ title: "1", reason: "接口明确返回视频不存在（-404）" }]);
});
