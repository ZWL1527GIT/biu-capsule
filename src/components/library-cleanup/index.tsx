import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Card, CardBody } from "@heroui/react";
import { getWebInterfaceView } from "@/service/web-interface-view";
import { skipReason, videoVerdict, localDay, removable, playlistSignature, type CleanupSong, type CleanupResult } from "./model";
type Entry = { date: string; at: string; removed: { title: string; reason: string }[] };
const key = "biu-library-cleanup-log-v1";
function read(): Entry[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    if (!Array.isArray(value)) return [];
    return value.filter(
      (x: unknown): x is Entry =>
        typeof x === "object" &&
        x !== null &&
        "date" in x &&
        typeof x.date === "string" &&
        "at" in x &&
        typeof x.at === "string" &&
        "removed" in x &&
        Array.isArray(x.removed) &&
        x.removed.every(
          (row: unknown) =>
            typeof row === "object" &&
            row !== null &&
            "title" in row &&
            typeof row.title === "string" &&
            "reason" in row &&
            typeof row.reason === "string",
        ),
    );
  } catch {
    return [];
  }
}
export default function LibraryCleanup({
  songs,
  currentId,
  onRemove,
}: {
  songs: CleanupSong[];
  currentId?: string;
  onRemove: (ids: string[], expectedSignature: string) => Promise<string[]>;
}) {
  const signature = useMemo(() => playlistSignature(songs), [songs]);
  const latest = useRef(signature);
  latest.current = signature;
  const run = useRef(0);
  const request = useRef<AbortController | undefined>(undefined);
  const [rows, setRows] = useState<CleanupResult[]>([]);
  const [filter, setFilter] = useState<"all" | "missing" | "unknown">("all");
  const [limit, setLimit] = useState(50);
  const [snapshot, setSnapshot] = useState<string>();
  const [phase, setPhase] = useState<"idle" | "checking" | "paused" | "done" | "stale" | "cleaning">("idle");
  const [logs, setLogs] = useState(read);
  const [error, setError] = useState("");
  useEffect(() => {
    run.current++;
    request.current?.abort();
    setRows([]);
    setSnapshot(undefined);
    setPhase(old => (old === "idle" ? "idle" : "stale"));
  }, [signature]);
  useEffect(
    () => () => {
      run.current++;
      request.current?.abort();
    },
    [],
  );
  const fresh = snapshot === signature;
  const visibleRows = fresh ? rows : [];
  const filtered = filter === "all" ? visibleRows : visibleRows.filter(row => row.status === filter);
  const candidates = fresh && phase === "done" ? removable(rows, currentId) : [];
  const busy = phase === "checking" || phase === "cleaning";
  const valid = visibleRows.filter(row => row.status === "valid").length;
  const missing = visibleRows.filter(row => row.status === "missing").length;
  const unknown = visibleRows.filter(row => row.status === "unknown").length;
  const skipped = visibleRows.filter(row => row.status === "skipped").length;
  const retryable = visibleRows.filter(row => row.retryable).length;

  function pause() {
    run.current++;
    request.current?.abort();
    setPhase("paused");
  }

  async function scan(mode: "all" | "resume" | "retry" = "all") {
    if (!songs.length || busy || (mode !== "all" && !fresh)) return;
    const token = ++run.current;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const active = () => token === run.current && latest.current === signature;
    setPhase("checking");
    setFilter("all");
    setLimit(50);
    setSnapshot(signature);
    setError("");
    const retained = mode === "all" ? [] : rows.filter(row => mode === "resume" || !row.retryable);
    const found = new Map(retained.map(row => [row.id, row]));
    const groups = new Map<string, CleanupSong[]>();
    const record = (song: CleanupSong, verdict: Omit<CleanupResult, "title" | "id">) => {
      const title = (song.pageIndex ? "P" + song.pageIndex + " · " : "") + (song.pageTitle || song.title);
      found.set(song.id, { id: song.id, title, ...verdict });
    };
    const publish = () => setRows(songs.flatMap(song => found.get(song.id) ?? []));
    for (const song of songs) {
      if (found.has(song.id)) continue;
      const reason = skipReason(song);
      if (reason || !song.bvid) {
        record(song, { status: "skipped", reason: reason || "未检查" });
        continue;
      }
      const group = groups.get(song.bvid) ?? [];
      group.push(song);
      groups.set(song.bvid, group);
    }
    publish();
    for (const [bvid, group] of groups) {
      if (!active()) return;
      try {
        const response = await getWebInterfaceView({ bvid }, controller.signal);
        if (!active()) return;
        if (response.code === 0 && (response.data?.bvid !== bvid || !response.data?.pages?.length)) {
          throw new Error("视频资料不完整");
        }
        const cids = new Set<string>((response.data?.pages ?? []).map(page => String(page.cid)));
        for (const song of group) record(song, videoVerdict(song, response.code, cids));
      } catch {
        if (!active()) return;
        for (const song of group) record(song, { status: "unknown", reason: "请求失败，保留", retryable: true });
      }
      publish();
    }
    if (active()) setPhase("done");
  }
  async function clean() {
    const planned = candidates;
    if (
      !planned.length ||
      busy ||
      !window.confirm(
        `确认从当前播放列表移除 ${planned.length} 首明确失效的歌曲？不会删除音频文件或 B 站收藏。当前播放曲目保留。`,
      )
    )
      return;
    if (latest.current !== snapshot) return;
    setPhase("cleaning");
    setError("");
    try {
      localStorage.setItem(key, JSON.stringify(read()));
      const removedIds = new Set(
        await onRemove(
          planned.map(x => x.id),
          signature,
        ),
      );
      const removed = planned
        .filter(x => removedIds.has(x.id))
        .map(x => ({ title: x.title.replace(/[\\/].*$/, "（本地条目）").slice(0, 200), reason: x.reason }));
      if (removed.length) {
        const next = [...read(), { date: localDay(), at: new Date().toISOString(), removed }];
        localStorage.setItem(key, JSON.stringify(next));
        setLogs(next);
      }
      setRows([]);
      setSnapshot(undefined);
      setPhase("stale");
    } catch {
      setError("清理或记录失败，请检查播放列表状态；未确认的曲目不会主动清理。");
      setPhase("stale");
    }
  }
  return (
    <Card as="section" aria-label="失效歌曲清理" shadow="sm" className="border-divider border">
      <CardBody className="gap-4 p-4">
        <h2 className="font-semibold">失效歌曲清理与日期记录</h2>
        <p className="text-default-600 text-sm">
          当前队列共 {songs.length} 首。同一视频只查询一次，逐首核对分集。仅明确返回 -404 的视频可移除。
          当前播放、本地文件、已关联音源及无法确认的条目均保留。清理仅影响队列，30 秒内可撤销最近一次移除。
        </p>
        <div className="flex flex-wrap gap-3">
          <Button
            color="primary"
            onPress={() => void scan()}
            isLoading={phase === "checking"}
            isDisabled={busy || !songs.length}
          >
            {phase === "paused" ? "重新检查" : "检查失效歌曲"}
          </Button>
          {phase === "checking" && <Button variant="flat" onPress={pause}>暂停检查</Button>}
          {fresh && phase === "paused" && <Button variant="flat" onPress={() => void scan("resume")}>继续检查</Button>}
          {phase === "done" && retryable > 0 && (
            <Button variant="flat" onPress={() => void scan("retry")}>重试异常 {retryable} 首</Button>
          )}
          <Button
            color="danger"
            variant="bordered"
            onPress={() => void clean()}
            isDisabled={busy || !candidates.length}
          >
            清理全部可移除项 · {candidates.length} 首
          </Button>
        </div>
        <div role="status" aria-live="polite" className="bg-default-100 rounded-lg p-3 text-sm">
          {!songs.length ? (
            "当前播放列表为空，添加歌曲后再检查。"
          ) : !fresh || phase === "idle" || phase === "stale" ? (
            phase === "stale" ? (
              "播放列表或检查结果已更新，请重新检查；旧结果不会用于清理。"
            ) : (
              "尚未检查，点击“检查失效歌曲”开始。"
            )
          ) : (
            <>
              <p>
                {phase === "checking" ? "检查中" : phase === "paused" ? "已暂停" : phase === "cleaning" ? "清理中" : "检查完成"}：已处理{" "}
                {visibleRows.length} / {songs.length} 首
              </p>
              <p>
                分集已核对 {valid} 首 · 失效 {missing} 首 · 未确认 {unknown} 首 · 跳过 {skipped} 首
              </p>
            </>
          )}
        </div>
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        {visibleRows.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              {(["all", "missing", "unknown"] as const).map(key => (
                <Button key={key} size="sm" variant={filter === key ? "flat" : "light"}
                  aria-pressed={filter === key} onPress={() => { setFilter(key); setLimit(50); }}>
                  {key === "all" ? "全部结果" : key === "missing" ? "仅看失效" : "仅看未确认"}
                </Button>
              ))}
            </div>
            <ul key={filter} className="max-h-64 space-y-2 overflow-auto break-words text-sm">
              {filtered.slice(0, limit).map(row => (
                <li key={row.id}>
                  {row.title}：{row.reason}
                  {row.id === currentId ? "（正在播放，保留）" : ""}
                </li>
              ))}
              {!filtered.length && <li className="text-default-500">暂无此类结果</li>}
              {filtered.length > limit && (
                <li><Button size="sm" variant="light" onPress={() => setLimit(n => n + 50)}>继续显示 · 剩余 {filtered.length - limit} 首</Button></li>
              )}
            </ul>
          </div>
        )}
        <h3 className="font-medium">按日期汇总（包含已撤销的操作）</h3>
        {!logs.length && <p className="text-default-500 text-sm">暂无清理记录。确认清理后将在此按日期记录。</p>}
        {Array.from(new Set(logs.map(x => x.date)))
          .sort()
          .reverse()
          .map(date => {
            const entries = logs.filter(x => x.date === date);
            return (
              <details key={date} className="border-divider rounded-lg border p-3">
                <summary className="cursor-pointer">
                  {date}：清理 {entries.reduce((n, x) => n + x.removed.length, 0)} 首，{entries.length} 次
                </summary>
                <ul className="mt-2 space-y-1 text-sm">
                  {entries.flatMap(x =>
                    x.removed.map((s, i) => (
                      <li key={x.at + i}>
                        {s.title}：{s.reason}
                      </li>
                    )),
                  )}
                </ul>
              </details>
            );
          })}
      </CardBody>
    </Card>
  );
}
