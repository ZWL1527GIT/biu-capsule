import { useEffect, useRef, useState } from "react";
import { Button, Card, CardBody } from "@heroui/react";
import { getWebInterfaceView } from "@/service/web-interface-view";
import { classify, localDay, removable, playlistSignature, type CleanupSong, type CleanupResult } from "./model";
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
  const signature = playlistSignature(songs);
  const latest = useRef(signature);
  latest.current = signature;
  const run = useRef(0);
  const [rows, setRows] = useState<CleanupResult[]>([]);
  const [snapshot, setSnapshot] = useState<string>();
  const [phase, setPhase] = useState<"idle" | "checking" | "done" | "stale" | "cleaning">("idle");
  const [logs, setLogs] = useState(read);
  const [error, setError] = useState("");
  useEffect(() => {
    run.current++;
    setRows([]);
    setSnapshot(undefined);
    setPhase(old => (old === "idle" ? "idle" : "stale"));
  }, [signature]);
  useEffect(
    () => () => {
      run.current++;
    },
    [],
  );
  const fresh = snapshot === signature;
  const visibleRows = fresh ? rows : [];
  const candidates = fresh && phase === "done" ? removable(rows, currentId) : [];
  const busy = phase === "checking" || phase === "cleaning";
  const valid = visibleRows.filter(row => row.status === "valid").length;
  const missing = visibleRows.filter(row => row.status === "missing").length;
  const unknown = visibleRows.filter(row => row.status === "unknown").length;
  async function scan() {
    if (!songs.length || busy) return;
    const token = ++run.current;
    const scannedSignature = signature;
    setPhase("checking");
    setSnapshot(signature);
    setError("");
    setRows([]);
    const found: CleanupResult[] = [];
    for (const song of songs) {
      let result = classify(undefined);
      if (song.source !== "local" && song.bvid && /^BV[0-9A-Za-z]+$/.test(song.bvid)) {
        try {
          result = classify((await getWebInterfaceView({ bvid: song.bvid })).code);
        } catch {
          /* retain unknown */
        }
      }
      if (token !== run.current || latest.current !== scannedSignature) return;
      found.push({ id: song.id, title: song.title, ...result });
      setRows([...found]);
    }
    if (token === run.current && latest.current === scannedSignature) setPhase("done");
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
          检查范围：当前播放列表（{songs.length} 首），仅校验其中的 B
          站视频。权限、验证、网络错误及本地文件均保留；不操作远端收藏，不删除音频文件。
        </p>
        <div className="flex flex-wrap gap-3">
          <Button
            color="primary"
            onPress={() => void scan()}
            isLoading={phase === "checking"}
            isDisabled={busy || !songs.length}
          >
            检查失效歌曲
          </Button>
          <Button
            color="danger"
            variant="bordered"
            onPress={() => void clean()}
            isDisabled={busy || !candidates.length}
          >
            确认清理 {candidates.length} 首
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
                {phase === "checking" ? "检查中" : phase === "cleaning" ? "清理中" : "检查完成"}：已检查{" "}
                {visibleRows.length} / {songs.length} 首
              </p>
              <p>
                有效 {valid} 首 · 失效 {missing} 首 · 未知/未校验 {unknown} 首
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
          <ul className="max-h-64 space-y-2 overflow-auto text-sm">
            {visibleRows.map(row => (
              <li key={row.id}>
                {row.title}：{row.reason}
                {row.id === currentId ? "（正在播放，保留）" : ""}
              </li>
            ))}
          </ul>
        )}
        <h3 className="font-medium">按日期汇总</h3>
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
