import { useEffect, useState } from "react";
import { addToast, Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@heroui/react";
import { formatDuration } from "@/common/utils/time";
import { getWebInterfaceView, type WebInterfaceViewData } from "@/service/web-interface-view";
import { usePlayList, type PlayData } from "@/store/play-list";
import { videoPart } from "./hydrate";
import { cleanSong, planPlaylist, type PortableSong } from "./transfer";

function findDuplicate(list: PlayData[], bvid: string | undefined, cid: string) {
  return list.find(row => row.source !== "local" && row.type === "mv" && row.bvid === bvid && row.cid === cid);
}

export default function PartRepair({ item, onClose }: { item: PlayData; onClose: () => void }) {
  const list = usePlayList(state => state.list);
  const playId = usePlayList(state => state.playId);
  const stale = !list.includes(item) || item.id === playId || !item.importNeedsSelection ||
    Boolean(item.cid) || item.type !== "mv" || item.source === "local";

  function apply(song: VideoSong, duplicateId?: string) {
    const cid = song.cid!;
    const duplicate = list.find(row => row.id === duplicateId);
    // Recheck both rows against the current queue before applying a merge.
    const state = usePlayList.getState();
    const index = state.list.indexOf(item);
    if (index < 0 || state.playId === item.id || findDuplicate(state.list, item.bvid, cid) !== duplicate) {
      addToast({ title: "队列已变化，请重新选择分集", color: "warning" });
      onClose();
      return;
    }
    const next = [...state.list];
    const target = duplicate ?? planPlaylist([song], next, []).additions[0];
    if (!target || (!duplicate && next.some(row => row.id === target.id))) {
      addToast({ title: "分集标识冲突，已保留原条目", color: "warning" });
      return;
    }
    if (duplicate) next.splice(index, 1);
    else next[index] = target;
    usePlayList.setState({
      list: next,
      nextId: state.nextId === item.id ? (target.id === state.playId ? undefined : target.id) : state.nextId,
    });
    addToast({ title: duplicate ? "已保留队列中的分集，移除待确认条目" : `已关联 P${song.pageIndex} · ${song.pageTitle}`, color: "success" });
    onClose();
  }

  return <PartPicker bvid={item.bvid} title={item.title} scope="队列" stale={stale}
    duplicateAt={cid => findDuplicate(list, item.bvid, cid)?.id} onClose={onClose} onConfirm={apply} />;
}

type VideoSong = Extract<PortableSong, { kind: "video" }>;
interface PickerProps {
  bvid?: string;
  title: string;
  scope: "队列" | "歌单";
  stale: boolean;
  duplicateAt: (cid: string) => string | undefined;
  onConfirm: (song: VideoSong, duplicateId?: string) => void;
  onClose: () => void;
}

export function PartPicker({ bvid, title, scope, stale, duplicateAt, onConfirm, onClose }: PickerProps) {
  const [video, setVideo] = useState<WebInterfaceViewData>();
  const [cid, setCid] = useState("");
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const duplicate = cid ? duplicateAt(cid) : undefined;

  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    async function load() {
      try {
        if (!bvid || stale)
          throw new Error();
        const { code, data } = await getWebInterfaceView({ bvid }, controller.signal);
        if (code !== 0 || data?.bvid !== bvid || !data.pages?.length ||
            !data.pages.every(page => Number.isSafeInteger(page.cid) && page.cid > 0)) throw new Error();
        if (!controller.signal.aborted) setVideo(data);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [bvid, stale, attempt]);

  function confirm() {
    const page = video?.pages.find(part => String(part.cid) === cid);
    if (stale || !video || !page) return;
    const song = cleanSong(videoPart(video, page, title));
    if (song?.kind !== "video" || song.cid !== cid || song.bvid !== bvid) {
      setFailed(true);
      setVideo(undefined);
      setCid("");
      return;
    }
    onConfirm(song, duplicate);
  }

  const keyword = query.trim().toLowerCase();
  const pages = video?.pages.filter(page => /^p[1-9]\d*$/.test(keyword)
    ? page.page === Number(keyword.slice(1))
    : (`P${page.page} ${page.part}`).toLowerCase().includes(keyword));
  return (
    <Modal isOpen onClose={onClose} size="lg" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader className="flex-col gap-1">
          选择分集
          <span className="text-default-500 truncate text-sm font-normal" title={title}>{title}</span>
        </ModalHeader>
        <ModalBody>
          {stale ? <p role="status">条目已变更或正在播放，请关闭后重新选择。</p>
            : failed ? (
              <div role="alert" className="flex items-center justify-between">
                无法获取分集，原条目已保留。
                <Button size="sm" onPress={() => setAttempt(value => value + 1)}>重试</Button>
              </div>
            ) : !video ? <p role="status">正在获取分集…</p> : (
              <>
                {video.pages.length > 8 && <Input isClearable aria-label="搜索分集" placeholder="搜索分集标题或 P 编号"
                  value={query} onValueChange={value => { setQuery(value); setCid(""); }} />}
                {!pages?.length && <p role="status">没有匹配的分集</p>}
                <div className="max-h-[40vh] overflow-y-auto">
                  {pages?.map(page => (
                    <label key={page.cid} className="hover:bg-default-100 flex cursor-pointer items-center gap-3 rounded-lg p-2 text-sm">
                      <input type="radio" name="repair-part" checked={cid === String(page.cid)}
                        onChange={() => setCid(String(page.cid))} />
                      <span className="text-default-500 tabular-nums">P{page.page}</span>
                      <span className="min-w-0 flex-1 break-words">{page.part || video.title}</span>
                      <span className="text-default-500 text-xs tabular-nums">{formatDuration(page.duration)}</span>
                    </label>
                  ))}
                </div>
                {duplicate && <p role="status" className="text-warning-700 text-sm">该分集已在{scope}中。合并会保留已有分集和它的位置，只移除本条待确认记录。</p>}
              </>
            )}
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>取消</Button>
          <Button color="primary" isDisabled={stale || !video || !cid} onPress={confirm}>
            {duplicate ? "确认合并" : "确认分集"}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
