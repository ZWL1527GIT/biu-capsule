import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Input } from "@heroui/react";
import { type PlayData, usePlayList } from "@/store/play-list";
import { batchSize, createImport, runBatch, type LookupResult } from "./hydrate";
import PartRepair from "./part-repair";
import { planPlaylist } from "./transfer";

const pending = (row: PlayData) => row.importNeedsSelection && row.type === "mv" &&
  row.source !== "local" && !row.cid && row.bvid && /^BV[A-Za-z0-9]{10}$/.test(row.bvid);

// Rebuild from live rows before committing. Never merge duplicate entries in a batch.
function candidates(list: PlayData[], playId: string | undefined, results: WeakMap<PlayData, LookupResult>) {
  const ids = new Set(list.map(row => row.id));
  const parts = new Set(list.filter(row => row.type === "mv" && row.cid).map(row => row.bvid + ":" + row.cid));
  const changes = new Map<PlayData, PlayData>();
  const reasons = new Map<PlayData, string>();
  for (const row of list) {
    if (!pending(row)) continue;
    const result = results.get(row);
    if (!result) continue;
    if (result.failed) { reasons.set(row, "查询失败"); continue; }
    const song = result.rows[0];
    if (song?.kind !== "video" || !song.cid || song.bvid !== row.bvid || song.totalPage !== 1) {
      reasons.set(row, "请手动选择");
      continue;
    }
    const key = song.bvid + ":" + song.cid;
    const target = planPlaylist([song], [], []).additions[0];
    if (!target || row.id === playId || ids.has(target.id) || parts.has(key)) {
      reasons.set(row, "需单独核对");
      continue;
    }
    parts.add(key);
    ids.add(target.id);
    changes.set(row, target);
  }
  return { changes, reasons };
}

export function PendingParts({ list, currentId }: { list: PlayData[]; currentId?: string }) {
  const [repair, setRepair] = useState<PlayData>();
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(50);
  const [message, setMessage] = useState("");
  const [running, setRunning] = useState(false);
  const [revision, setRevision] = useState(0);
  const [results] = useState(() => new WeakMap<PlayData, LookupResult>());
  const request = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => { request.current?.abort(); request.current = undefined; }, []);
  const rows = useMemo(() => list.filter(pending), [list]);
  const { changes, reasons, remaining, failed } = useMemo(() => ({
    ...candidates(list, currentId, results),
    remaining: new Set(rows.filter(row => !results.has(row)).map(row => row.bvid)).size,
    failed: new Set(rows.filter(row => results.get(row)?.failed).map(row => row.bvid)).size,
  }), [list, rows, currentId, results, revision]);
  const needle = query.trim().toLowerCase();
  const visible = needle ? rows.filter(row => (row.title + " " + row.bvid).toLowerCase().includes(needle)) : rows;

  async function check(retry: boolean) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const selected = rows.filter(row => retry ? results.get(row)?.failed : !results.has(row));
    const task = createImport(selected.map(row => ({ kind: "video", bvid: row.bvid!, title: row.title })));
    if (retry) {
      for (const item of task.lookups) item.result = results.get(selected[item.indices[0]]);
    }
    setRunning(true);
    setMessage("正在核对分集…");
    try {
      await runBatch(task, retry, controller.signal, async (lookup, count, total) => {
        const result = lookup.result;
        if (!result || request.current !== controller) return;
        lookup.indices.forEach((index, i) => {
          results.set(selected[index], result.failed ? result : { failed: false, rows: [result.rows[i]] });
        });
        setMessage(`本批已核对 ${count} / ${total} 个视频`);
      });
    } finally {
      if (request.current === controller) {
        request.current = undefined;
        setRevision(value => value + 1);
        setRunning(false);
        setMessage(controller.signal.aborted ? "已暂停，已查到的结果会保留到离开页面。" : "核对完成，确认后才会修改队列。");
      }
    }
  }

  function apply() {
    if (!changes.size || running || !window.confirm(`确认原位补齐 ${changes.size} 首唯一分集？多分集和冲突项保留，当前播放不变。`)) return;
    const state = usePlayList.getState();
    const live = candidates(state.list, state.playId, results).changes;
    for (const [row, target] of changes) {
      if (live.get(row)?.id !== target.id) {
        setMessage("队列已变化，请重新核对匹配结果。");
        return;
      }
    }
    const next = state.list.find(row => row.id === state.nextId);
    usePlayList.setState({
      list: state.list.map(row => changes.get(row) ?? row),
      nextId: (next && changes.get(next)?.id) ?? state.nextId,
    });
    setMessage(`已补齐 ${changes.size} 首，原队列顺序保持不变。`);
    setQuery("");
    setLimit(50);
  }

  useEffect(() => {
    if (rows.length) return;
    request.current?.abort();
    setMessage("");
    setQuery("");
    setLimit(50);
  }, [rows]);
  if (!rows.length && !repair) return null;
  return (
    <section className="space-y-3 rounded-lg border p-4" aria-label="待确认分集">
      <h2 className="font-semibold">待确认分集 · {rows.length}</h2>
      <p className="text-default-500 text-sm">播放和下载会跳过这些歌曲。批量核对全部待确认项，每批最多 {batchSize} 个视频，仅补齐唯一分集。</p>
      <div className="flex flex-wrap gap-2">
        {running ? <Button size="sm" onPress={() => request.current?.abort()}>暂停核对</Button> : <>
          {remaining > 0 && <Button size="sm" variant="flat" onPress={() => void check(false)}>批量核对 · {Math.min(remaining, batchSize)}</Button>}
          {failed > 0 && <Button size="sm" variant="flat" onPress={() => void check(true)}>重试失败 · {Math.min(failed, batchSize)}</Button>}
          {changes.size > 0 && <Button size="sm" color="primary" onPress={apply}>补齐全部唯一分集 · {changes.size} 首</Button>}
        </>}
      </div>
      {message && <p role="status" className="text-default-600 text-sm">{message}</p>}
      {(rows.length > 8 || query) && <Input size="sm" value={query} isClearable aria-label="筛选待确认分集"
        placeholder="搜索标题或 BV 号，仅筛选下方列表" onValueChange={value => { setQuery(value); setLimit(50); }} />}
      <ul className="max-h-72 space-y-2 overflow-y-auto">
        {visible.slice(0, limit).map(row => {
          const target = changes.get(row);
          return (
            <li key={row.id} className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="truncate" title={row.title}>{row.title}</p>
                <p className="text-default-500 truncate text-xs">{row.bvid} · {target ? "唯一分集 · " + (target.pageTitle || target.title) : reasons.get(row) || "待核对"}</p>
              </div>
              <Button size="sm" variant="flat" color="primary" isDisabled={running} onPress={() => setRepair(row)}>选择分集</Button>
            </li>
          );
        })}
        {!visible.length && <li className="text-default-500 text-sm">没有匹配的歌曲</li>}
        {visible.length > limit && <li><Button size="sm" variant="light" onPress={() => setLimit(n => n + 50)}>显示更多</Button></li>}
      </ul>
      {repair && <PartRepair item={repair} onClose={() => setRepair(undefined)} />}
    </section>
  );
}
