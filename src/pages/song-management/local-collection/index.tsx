import { useEffect, useRef, useState } from "react";
import { Button, Checkbox, Input } from "@heroui/react";
import { RiArrowDownSLine, RiArrowUpSLine, RiMusic2Line, RiPlayFill } from "@remixicon/react";
import { usePlayList, type PlayData } from "@/store/play-list";
import { checkedName, commit, refreshLibrary, transferTracks, useCollections } from "./library";
import { appendTracks, displayTitle, resolveTracks, trackKey, type SavedTrack } from "./tracks";
import SaveDialog from "./save-dialog";
import { downloadPlaylist, serializePlaylist } from "../transfer";
import { PartPicker } from "../part-repair";

const pageSize = 50;

export default function LocalCollections({ queue }: { queue: PlayData[] }) {
  const { snapshot, busy, undo, error } = useCollections();
  const [active, setActive] = useState("");
  const [dialog, setDialog] = useState<{ rows: PlayData[]; initialId?: string }>();
  const [repair, setRepair] = useState<Extract<SavedTrack, { kind: "video" }>>();
  const [rename, setRename] = useState<string>();
  const [target, setTarget] = useState("");
  const [selected, setSelected] = useState(new Set<string>());
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [resolving, setResolving] = useState(false);
  const scan = useRef(0);
  useEffect(() => () => { scan.current++; }, []);

  const lists = snapshot?.lists ?? [];
  const current = lists.find(list => list.id === active) ?? lists[0];
  const tracks = current?.tracks ?? [];
  const locked = busy || resolving || Boolean(error);
  const term = query.trim().normalize("NFKC").toLowerCase();
  const words = term.split(/\s+/);
  const matches = term ? tracks.filter(song => {
    const owner = song.kind === "local" ? "" : song.ownerName || "";
    const text = [displayTitle(song), song.title, owner, song.kind === "video" ? song.bvid : ""]
      .join(" ").normalize("NFKC").toLowerCase();
    return words.every(word => /^p[1-9]\d*$/.test(word)
      ? song.kind === "video" && song.pageIndex === Number(word.slice(1))
      : text.includes(word));
  }) : tracks;
  const chosen = matches.filter(song => selected.has(trackKey(song)));
  const lastPage = Math.max(0, Math.ceil(matches.length / pageSize) - 1);
  const start = Math.min(page, lastPage) * pageSize;

  function resetSelection() {
    setSelected(new Set());
    setTarget("");
    setRename(undefined);
  }

  function selectList(id: string) {
    setActive(id);
    setStatus("");
    setQuery("");
    setPage(0);
    resetSelection();
  }

  // The sidebar can also add songs or create a new list while this page is open.
  useEffect(() => {
    resetSelection();
    scan.current++;
    setResolving(false);
  }, [current]);
  useEffect(() => {
    setPage(0);
    setQuery("");
  }, [current?.id]);

  async function edit(label: string, next: typeof lists, message: string) {
    if (!snapshot || locked) return;
    try {
      await commit(snapshot, next, label || undefined);
      setStatus(message);
      resetSelection();
    } catch (reason) {
      setStatus(reason instanceof Error ? reason.message : "未能保存更改。");
    }
  }

  function updateTracks(label: string, value: SavedTrack[], message: string) {
    void edit(label, lists.map(list => list === current ? { ...list, tracks: value } : list), message);
  }

  function reorder(index: number, step: number) {
    const to = index + step;
    if (index < 0 || to < 0 || to >= tracks.length || term) return;
    const next = [...tracks];
    [next[index], next[to]] = [next[to], next[index]];
    setPage(Math.floor(to / pageSize));
    updateTracks("调整顺序", next, "已调整歌单顺序。");
  }

  function changeName() {
    if (!current || rename === undefined) return;
    try {
      const name = checkedName(rename, lists, current.id);
      if (name === current.name) { setRename(undefined); return; }
      void edit("重命名", lists.map(list => list === current ? { ...list, name } : list), "已重命名。");
    } catch (reason) {
      setStatus(reason instanceof Error ? reason.message : "请检查歌单名称。");
    }
  }

  function transfer(move: boolean) {
    const destination = lists.find(list => list.id === target);
    if (!current || !destination || destination === current || !chosen.length) return;
    const { added, duplicates, next } = transferTracks(lists, current, new Set(chosen.map(trackKey)), target, move);
    if (!move && !added) { setStatus("所选歌曲已全部在目标歌单中。"); return; }
    if (move && !window.confirm(`从「${current.name}」移出 ${chosen.length} 首并移至「${destination.name}」？目标已有 ${duplicates} 首会保留原位置，来源中的对应歌曲也会移出。`)) return;
    void edit(move ? "移动歌曲" : "复制歌曲", next, `「${destination.name}」新增 ${added} 首，已有 ${duplicates} 首。`);
  }

  async function send(songs: SavedTrack[], play: boolean) {
    if (locked || !songs.length) return;
    const request = ++scan.current;
    const initial = usePlayList.getState();
    setResolving(true);
    setStatus("正在准备歌曲…");
    try {
      const { rows, missing } = await resolveTracks(songs);
      if (request !== scan.current) return;
      const state = usePlayList.getState();
      const reordered = initial.list !== state.list && (initial.list.length !== state.list.length ||
        initial.list.some((row, index) => row.id !== state.list[index].id || row.cid !== state.list[index].cid));
      if (reordered || (play && (initial.playId !== state.playId || initial.isPlaying !== state.isPlaying))) {
        setStatus("扫描期间播放或队列已变化，已取消本次操作。");
        return;
      }
      const pending = rows.filter(row => row.importNeedsSelection).length;
      const playable = rows.filter(row => !row.importNeedsSelection);
      const notes = [
        missing.length ? `找不到 ${missing.length} 个本地文件，已保留歌单记录（${missing.slice(0, 3).map(displayTitle).join("、")}）。` : "",
        pending ? `${pending} 首待确认分集，${play ? "请点击歌单内的“选择分集”" : "请分别在歌单或队列内选择分集"}。` : "",
      ].join("");
      if (play) {
        if (!playable.length) { setStatus("没有可播放的歌曲。" + notes); return; }
        await state.playList(playable, true);
        if (request === scan.current) setStatus(`已将 ${playable.length} 首排到队首，保留其余歌曲。` + notes);
      } else {
        const count = appendTracks(rows);
        setStatus(`已加入队尾 ${count} 首，跳过重复 ${rows.length - count} 首。未切换播放。` + notes);
      }
    } catch {
      if (request === scan.current) setStatus("未能完成操作，请检查本地音乐目录和播放队列。");
    } finally {
      if (request === scan.current) setResolving(false);
    }
  }

  async function exportCurrent() {
    if (locked || !current || !tracks.length) return;
    const request = ++scan.current;
    setResolving(true);
    setStatus("正在准备歌单备份…");
    try {
      const { rows, files, missing } = await resolveTracks(tracks);
      if (request !== scan.current) return;
      const { text, exported, omitted } = serializePlaylist(rows, files);
      const skipped = missing.length + omitted;
      if (!exported) { setStatus("未找到可备份的歌曲，歌单保持不变。"); return; }
      if (skipped && !window.confirm(`有 ${skipped} 首缺少原文件或可移植信息。仅导出其余 ${exported} 首？`)) {
        setStatus("已取消导出。");
        return;
      }
      downloadPlaylist(text, current.name);
      setStatus(`已生成「${current.name}」备份，共 ${exported} 首。可在下方导入。`);
    } catch (reason) {
      setStatus(reason instanceof Error ? reason.message : "无法导出歌单。");
    } finally {
      if (request === scan.current) setResolving(false);
    }
  }

  const scope = chosen.length ? chosen : matches;
  const scopeLabel = chosen.length ? "勾选" : term ? "结果" : "全部";
  return (
    <section aria-labelledby="local-collection-heading" className="space-y-4 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="local-collection-heading" className="font-semibold">本地歌单 <span className="text-default-500 text-sm">{lists.length}</span></h2>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="flat" isDisabled={locked || !snapshot} onPress={() => setDialog({ rows: [] })}>新建歌单</Button>
          <Button size="sm" color="primary" variant="flat" isDisabled={locked || !snapshot || !queue.length}
            onPress={() => setDialog({ rows: queue })}>保存当前队列</Button>
        </div>
      </div>
      <p className="text-default-500 text-sm">歌单独立保存在本机，清空队列不会删除歌单。只记录歌曲信息，不复制音频或写入 B 站收藏。</p>
      {error ? <div role="alert" className="text-danger text-sm">{error} <Button size="sm" isDisabled={busy}
        onPress={() => void refreshLibrary()}>重新读取</Button></div>
        : !snapshot ? <p role="status">读取歌单中…</p>
        : !current && <div className="text-default-500 flex items-center gap-2 py-3 text-sm"><RiMusic2Line size={18} />新建一个歌单，或将当前队列按顺序保存。</div>}
      {current && snapshot && !error && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <select className="bg-default-100 min-w-0 flex-1 rounded-lg p-2 text-sm" disabled={locked} aria-label="当前本地歌单"
              value={current.id} onChange={event => selectList(event.currentTarget.value)}>
              {lists.map(list => <option key={list.id} value={list.id}>{list.name} · {list.tracks.length} 首</option>)}
            </select>
            <Button size="sm" variant="light" isDisabled={locked || !tracks.length} onPress={() => void exportCurrent()}>导出歌单</Button>
            <Button size="sm" variant="light" isDisabled={locked} onPress={() => setRename(current.name)}>重命名</Button>
            <Button size="sm" color="danger" variant="light" isDisabled={locked} onPress={() => {
              if (!window.confirm(`删除本地歌单「${current.name}」及其中 ${tracks.length} 条记录？播放队列、音乐文件和云端收藏会保留。`)) return;
              void edit("删除歌单", lists.filter(list => list !== current), "已删除歌单，保留原文件和播放队列。");
              setQuery(""); setPage(0);
            }}>删除歌单</Button>
          </div>
          {rename !== undefined && <div className="flex items-center gap-2">
            <Input size="sm" aria-label="新歌单名称" maxLength={48} value={rename} onValueChange={setRename} isDisabled={locked} />
            <Button size="sm" isDisabled={locked} onPress={changeName}>保存</Button>
            <Button size="sm" variant="light" onPress={() => setRename(undefined)}>取消</Button>
          </div>}
          <div className="flex flex-wrap items-center gap-2">
            <Button color="primary" size="sm" isDisabled={locked || !scope.length} onPress={() => void send(scope, true)}>播放{scopeLabel} · {scope.length}</Button>
            <Button variant="flat" size="sm" isDisabled={locked || !scope.length} onPress={() => void send(scope, false)}>加入队尾 · {scope.length}</Button>
            <Button variant="light" size="sm" isDisabled={locked || !queue.length} onPress={() => setDialog({ rows: queue, initialId: current.id })}>追加当前队列到歌单</Button>
          </div>
          {tracks.length > 0 && <>
            <Input size="sm" isClearable aria-label="搜索本地歌单" placeholder="搜索曲名、P 编号、BV 号或 UP 主" value={query} isDisabled={locked}
              onValueChange={value => { setQuery(value); setPage(0); setSelected(new Set()); }} />
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Checkbox size="sm" isDisabled={locked || !matches.length} isSelected={chosen.length > 0 && chosen.length === matches.length}
                isIndeterminate={chosen.length > 0 && chosen.length < matches.length}
                onValueChange={checked => setSelected(new Set(checked ? matches.map(trackKey) : []))}>
                {term ? "全选结果" : "全选"} · {chosen.length}/{matches.length}
              </Checkbox>
              {chosen.length > 0 && <>
                {lists.length > 1 && <>
                  <select aria-label="目标歌单" className="bg-default-100 max-w-48 rounded-lg p-2" disabled={locked}
                    value={target} onChange={event => setTarget(event.currentTarget.value)}>
                    <option value="">选择目标歌单</option>
                    {lists.filter(list => list !== current).map(list => <option key={list.id} value={list.id}>{list.name}</option>)}
                  </select>
                  <Button size="sm" variant="flat" isDisabled={locked || !target} onPress={() => transfer(false)}>复制</Button>
                  <Button size="sm" variant="flat" isDisabled={locked || !target} onPress={() => transfer(true)}>移动</Button>
                </>}
                <Button size="sm" color="danger" variant="light" isDisabled={locked} onPress={() => {
                  if (window.confirm(`从此歌单移除 ${chosen.length} 首？原文件和队列会保留。`)) {
                    updateTracks("移除歌曲", tracks.filter(song => !selected.has(trackKey(song))), `已移除 ${chosen.length} 首。`);
                  }
                }}>移除</Button>
              </>}
            </div>
            <ol key={current.id + ":" + start + ":" + term} className="divide-divider max-h-80 divide-y overflow-y-auto">
              {matches.slice(start, start + pageSize).map((song, i) => {
                const key = trackKey(song);
                const index = start + i;
                const title = displayTitle(song);
                const pending = song.kind === "video" && song.pending;
                return <li key={key} className="flex items-center gap-2 py-1.5">
                  <Checkbox size="sm" aria-label={`选择 ${title}`} isSelected={selected.has(key)} isDisabled={locked}
                    onValueChange={checked => setSelected(previous => {
                      const next = new Set(previous);
                      if (checked) next.add(key); else next.delete(key);
                      return next;
                    })} />
                  <button className="hover:text-primary flex min-w-0 flex-1 items-center gap-2 text-left text-sm"
                    disabled={locked} title={title} aria-label={`${pending ? "选择分集" : "播放"} ${title}`}
                    onClick={() => pending && song.kind === "video" ? setRepair(song) : void send([song], true)}>
                    {pending ? <span className="text-primary shrink-0 text-xs">选择分集</span> : <RiPlayFill size={16} className="shrink-0" />}
                    <span className="min-w-0 truncate">{title}</span>
                  </button>
                  <span className="text-default-500 max-w-28 truncate text-xs">
                    {song.kind === "local" ? "本地音乐" : song.pending ? "待确认分集" : song.ownerName || (song.kind === "video" ? "视频" : "音频")}
                  </span>
                  {!term && <>
                    <button className="disabled:opacity-30" disabled={locked || index === 0} title="上移" aria-label={`上移 ${title}`} onClick={() => reorder(index, -1)}><RiArrowUpSLine size={18} /></button>
                    <button className="disabled:opacity-30" disabled={locked || index === tracks.length - 1} title="下移" aria-label={`下移 ${title}`} onClick={() => reorder(index, 1)}><RiArrowDownSLine size={18} /></button>
                  </>}
                </li>;
              })}
            </ol>
            {!matches.length && <p className="text-default-500 text-sm">没有匹配的歌曲。</p>}
            {lastPage > 0 && <div className="flex items-center justify-center gap-3 text-sm">
              <Button size="sm" isDisabled={locked || !start} onPress={() => setPage(start / pageSize - 1)}>上一页</Button>
              {start / pageSize + 1} / {lastPage + 1}
              <Button size="sm" isDisabled={locked || start / pageSize >= lastPage} onPress={() => setPage(start / pageSize + 1)}>下一页</Button>
            </div>}
          </>}
          {!tracks.length && <p className="text-default-500 text-sm">歌单为空，可以追加当前队列，或在左侧勾选后保存到此歌单。</p>}
        </>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span role="status" className="text-default-600">{status}</span>
        {undo && snapshot && <Button size="sm" variant="light" color="primary" isDisabled={locked}
          onPress={() => void edit("", undo.lists, "已撤销上一次歌单修改。")}>撤销{undo.label}</Button>}
      </div>
      {repair && <PartPicker bvid={repair.bvid} title={repair.title} scope="歌单"
        stale={!tracks.includes(repair) || locked}
        duplicateAt={cid => tracks.find(song => song.kind === "video" && song.bvid === repair.bvid && song.cid === cid)
          ? cid : undefined}
        onClose={() => setRepair(undefined)}
        onConfirm={(song, duplicate) => {
          if (locked || !tracks.includes(repair)) return;
          const next = duplicate ? tracks.filter(row => row !== repair) : tracks.map(row => row === repair ? song : row);
          setRepair(undefined);
          updateTracks("确认分集", next, "已更新本地歌单，播放队列保持不变。");
        }} />}
      {dialog && <SaveDialog {...dialog} onClose={() => setDialog(undefined)} onSaved={selectList} />}
    </section>
  );
}
