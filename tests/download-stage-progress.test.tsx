import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import StageProgress from "../src/pages/download-list/progress";

vi.mock("@heroui/react", () => ({
  Progress: ({ value, "aria-label": label }: { value: number; "aria-label": string }) =>
    <div role="progressbar" aria-valuenow={value} aria-label={label} />,
}));

const row = (status: MediaDownloadStatus, patch: Partial<MediaDownloadTask> = {}) =>
  renderToStaticMarkup(<StageProgress data={{ id: "fixture", outputFileType: "audio", title: "Song", status, ...patch }} />);

it("does not display a full progress bar or completion for failed transfers", () => {
  const failed = row("failed", { downloadProgress: 100, error: "Cannot find ffmpeg" });
  expect(failed).toContain("任务失败，文件未完成");
  expect(failed).toContain("Cannot find ffmpeg");
  expect(failed).not.toMatch(/progressbar|100%|下载完成/);
});

it("uses the current stage percentage and waits for true completion", () => {
  const merging = row("merging", { downloadProgress: 100, mergeProgress: 37 });
  const converting = row("converting", { downloadProgress: 100, mergeProgress: 100, convertProgress: 24 });
  expect(merging).toContain("合并文件中");
  expect(merging).toContain("37%");
  expect(converting).toContain("处理输出文件中");
  expect(converting).toContain("24%");
  expect(row("completed")).toContain("下载完成");
});
