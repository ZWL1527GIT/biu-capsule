import { addToast } from "@heroui/react";
import { openBiliVideoLink } from "@/common/utils/url";
import { getPlayerPagelist } from "@/service/player-pagelist";
import { getWebInterfaceView } from "@/service/web-interface-view";
import { useModalStore } from "@/store/modal";
import { usePlayList, type PlayData } from "@/store/play-list";
import { sourceKey, useLocalSources } from "@/store/local-source";
import { useSettings } from "@/store/settings";
import { removeFromQueue } from "./queue-undo";
import { planBatchDownload } from "./batch-download";

export const queueTitle = (row: PlayData) =>
  (row.pageIndex && (row.hasMultiPart || (row.totalPage ?? 0) > 1) ? "P" + row.pageIndex + " · " : "") +
  (row.pageTitle || row.title);

export function confirmClearQueue() {
  const queue = usePlayList.getState();
  if (window.confirm("清空当前队列中的 " + queue.list.length + " 首歌曲？本地文件和云端收藏会保留。")) {
    removeFromQueue(queue.list.map(row => row.id));
  }
}

export async function enqueueSelection(selected: PlayData[], output: MediaDownloadOutputFileType) {
  const existing = await window.electron.getMediaDownloadTaskList();
  const plan = await planBatchDownload(selected, output, existing, async bvid => {
    const response = await getPlayerPagelist({ bvid });
    return response.code === 0 && response.data?.length === 1 ? response.data[0].cid : undefined;
  }, useSettings.getState().downloadAudioFormat || "source");
  if (plan.tasks.length) await window.electron.addMediaDownloadTaskList(plan.tasks);
  return plan;
}

export async function handleQueueAction(key: string, item: PlayData) {
  if (key === "del") return removeFromQueue([item.id]);
  if (item.source === "local") return;
  if (key === "local-source") {
    const id = sourceKey(item);
    if (!id) {
      addToast({ title: item.importNeedsSelection ? "请先选择分集" : "请先播放并确认准确分集，再关联本地文件", color: "warning" });
      return;
    }
    useLocalSources.setState({ target: { key: id, title: queueTitle(item) } });
    return;
  }
  if (key === "bililink") return openBiliVideoLink(item);
  if (key === "favorite") {
    let rid = item.type === "mv" ? Number(item.aid) : item.sid;
    if (!rid && item.type === "mv" && item.bvid) {
      const response = await getWebInterfaceView({ bvid: item.bvid }).catch(() => undefined);
      if (response?.code === 0) rid = Number(response.data?.aid);
    }
    if (!rid || !Number.isSafeInteger(rid) || rid < 1) {
      addToast({ title: "无法确认收藏资源，请稍后重试", color: "warning" });
      return;
    }
    useModalStore.getState().onOpenFavSelectModal({ rid, type: item.type === "mv" ? 2 : 12, title: item.title });
    return;
  }
  if (key !== "download-audio" && key !== "download-video") return;
  try {
    const { tasks, skipped } = await enqueueSelection([item], key === "download-audio" ? "audio" : "video");
    if (tasks.length) addToast({ title: "已添加下载任务", color: "success" });
    else addToast({ title: skipped.duplicate ? "已有下载记录，请在下载管理中查看" : "请先确认歌曲来源与分集", color: "warning" });
  } catch {
    addToast({ title: "未能确认下载结果，请检查下载记录", color: "danger" });
  }
}
