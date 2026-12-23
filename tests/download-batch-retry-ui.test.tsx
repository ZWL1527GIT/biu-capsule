import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import DownloadList from "../src/pages/download-list";

const { toast } = vi.hoisted(() => ({ toast: vi.fn() }));
vi.mock("@heroui/react", async importActual => ({ ...(await importActual<typeof import("@heroui/react")>()), addToast: toast }));
vi.mock("@/store/settings", () => ({ useSettings: () => "fixture" }));
vi.mock("@/components/image", () => ({ default: () => null }));
vi.mock("@/components/scroll-container", () => ({ default: ({children}:React.PropsWithChildren) => <div>{children}</div> }));
vi.mock("../src/pages/download-list/actions", () => ({ default: () => null }));
vi.mock("../src/pages/download-list/progress", () => ({ default: () => null }));

it("offers only failed visible rows and submits selected IDs once with honest queue counts", async () => {
  const rows: MediaDownloadTask[] = [
    { id:"a", title:"failed audio", status:"failed",outputFileType:"audio" },
    { id:"b", title:"failed video", status:"failed",outputFileType:"video" },
    { id:"c", title:"active audio", status:"downloading",outputFileType:"audio" },
  ];
  let finish!: (result: MediaDownloadRetryResult) => void;
  const retry = vi.fn(() => new Promise<MediaDownloadRetryResult>(resolve => { finish = resolve; }));
  window.electron = { getMediaDownloadTaskList: async () => rows, syncMediaDownloadTaskList: () => () => {}, retryMediaDownloadTask:retry } as unknown as typeof window.electron;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => { root.render(<DownloadList />); });
    const stateFilter = host.querySelector<HTMLSelectElement>('select[aria-label="下载状态筛选"]')!;
    expect(stateFilter.textContent).toContain("失败（2）");
    await act(async () => { stateFilter.value="active"; stateFilter.dispatchEvent(new Event("change",{bubbles:true})); });
    expect(host.textContent).toContain("active audio");
    expect(host.textContent).not.toContain("failed audio");
    await act(async () => { stateFilter.value="all"; stateFilter.dispatchEvent(new Event("change",{bubbles:true})); });
    const formatFilter=host.querySelector<HTMLSelectElement>('select[aria-label="下载格式筛选"]')!;
    expect(formatFilter.textContent).toContain("原格式（2）");
    await act(async()=>{formatFilter.value="mp3";formatFilter.dispatchEvent(new Event("change",{bubbles:true}));});
    expect(host.textContent).not.toContain("failed audio");
    await act(async()=>{formatFilter.value="all";formatFilter.dispatchEvent(new Event("change",{bubbles:true}));});
    const checkbox = (name:string) => host.querySelector<HTMLInputElement>(`input[aria-label="选择失败任务：${name}"]`);
    expect(checkbox("failed audio")).not.toBeNull();
    expect(checkbox("active audio")).toBeNull();
    await act(async () => { host.querySelector<HTMLInputElement>('input[type="radio"][value="audio"]')!.click(); });
    expect(checkbox("failed video")).toBeNull();
    await act(async () => { checkbox("failed audio")!.click(); });
    const submit = Array.from(host.querySelectorAll("button")).find(button => button.textContent === "重试所选（1）")!;
    await act(async () => { submit.click(); });
    expect(submit.disabled).toBe(true);
    await act(async () => { submit.click(); });
    expect(retry).toHaveBeenCalledExactlyOnceWith(["a"]);
    await act(async () => { finish({ queued:0, skipped:1, failed:0 }); });
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({title:"已排队 0 项，跳过 1 项，入队失败 0 项"}));
    expect(checkbox("failed audio")?.checked).toBe(false);
    await act(async () => { host.querySelector<HTMLInputElement>('input[type="radio"][value="all"]')!.click(); });
    const all = Array.from(host.querySelectorAll("button")).find(button => button.textContent === "重试本视图全部失败（2）")!;
    await act(async () => { all.click(); });
    expect(retry).toHaveBeenNthCalledWith(2,["a","b"]);
    await act(async () => { finish({ queued:2, skipped:0, failed:0 }); });
  } finally {
    await act(async () => { root.unmount(); });
    host.remove();
    vi.unstubAllGlobals();
  }
});
