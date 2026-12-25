import { useEffect, useMemo, useRef, useState } from "react";

import { addToast, Button, Select, SelectItem } from "@heroui/react";
import { RiDeleteBinLine, RiFolderAddLine, RiRefreshLine, RiPlayFill, RiPlayListAddLine } from "@remixicon/react";
import { useVirtualizer } from "@tanstack/react-virtual";

import { localFileUrl } from "@/common/utils/local-file";
import Empty from "@/components/empty";
import IconButton from "@/components/icon-button";
import ScrollContainer, { type ScrollRefObject } from "@/components/scroll-container";
import SearchButton from "@/components/search-button";
import { useModalStore } from "@/store/modal";
import { usePlayList } from "@/store/play-list";
import { useSettings } from "@/store/settings";

import LocalMusicItemRow from "./item";

import { findDuplicateCandidates } from "./duplicates";

const rowHeight = 42;

const LocalMusicPage = () => {
  const localDirs = useSettings(s => s.localMusicDirs);
  const updateSettings = useSettings(s => s.update);
  const { onOpenConfirmModal } = useModalStore();
  const [list, setList] = useState<LocalMusicItem[]>([]);
  const [selectedDir, setSelectedDir] = useState<string>("all");
  const [checking, setChecking] = useState(false);
  const [duplicateResult, setDuplicateResult] = useState<string>("");
  const [refresh, setRefresh] = useState(0);
  const [scanning, setScanning] = useState(false);
  const scan = useRef(0);
  const checkContent = async () => {
    if (checking || scanning) return;
    const revision = scan.current;
    setChecking(true);
    setDuplicateResult("");
    try {
      const result = await window.electron.verifyLocalDuplicates();
      if (revision !== scan.current) return;
      const paths = new Map(list.map(item => [item.id, item.path]));
      const groups = result.groups.map((group, index) =>
        "第 " + (index + 1) + " 组：\n" + group.map(id => paths.get(id) ?? id).join("\n"));
      setDuplicateResult(`内容相同：${groups.length} 组；未能确认：${result.unknown.length} 项。仅核验本次扫描候选，不删除文件。\n` + groups.join("\n"));
    } catch {
      if (revision === scan.current) setDuplicateResult("查重失败，请重新扫描后再试");
    } finally {
      setChecking(false);
    }
  };
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);
  const candidates = useMemo(() => findDuplicateCandidates(list), [list]);
  const [keyword, setKeyword] = useState<string>("");
  const scrollRef = useRef<ScrollRefObject | null>(null);
  const playId = usePlayList(s => s.playId);
  const playList = usePlayList(s => s.list);

  const playItem = useMemo(() => playList.find(item => item.id === playId), [playId, playList]);

  useEffect(() => {
    const revision = ++scan.current;
    setDuplicateResult("");
    setList([]);
    setScanning(true);
    window.electron.scanLocalMusic(localDirs ?? [], undefined, true)
      .then(data => { if (revision === scan.current) setList(data); })
      .catch(() => {
        if (revision === scan.current) addToast({ title: "扫描失败，请重新刷新", color: "warning" });
      })
      .finally(() => { if (revision === scan.current) setScanning(false); });
    return () => { scan.current++; };
  }, [localDirs, refresh]);

  const filtered = useMemo(() => {
    return list
      .filter(item => !duplicatesOnly || candidates.has(item.id))
      .filter(item => (selectedDir === "all" ? true : item.dir === selectedDir))
      .filter(item => (keyword ? item.title.toLowerCase().includes(keyword.toLowerCase()) : true));
  }, [list, selectedDir, keyword, duplicatesOnly, candidates]);


  const getDirName = (p: string) => {
    const trimmed = p.replace(/[\\/]+$/, "");
    const parts = trimmed.split(/[/\\]/);
    return parts[parts.length - 1] || trimmed;
  };

  const rowVirtualizer = useVirtualizer({
    count: filtered.length,
    getScrollElement: () => scrollRef.current?.osInstance()?.elements().viewport as HTMLElement | null,
    estimateSize: () => rowHeight,
    overscan: 10,
  });

  const playAll = async () => {
    await usePlayList.getState().playList(
      filtered.map(i => ({
        type: "audio" as const,
        source: "local" as const,
        id: i.id,
        title: i.title,
        audioUrl: localFileUrl(i.path),
      })),
    );
  };

  const addAllToPlaylist = () => {
    if (!filtered.length) return;
    const items = filtered.map(i => ({
      type: "audio" as const,
      source: "local" as const,
      id: i.id,
      title: i.title,
      audioUrl: localFileUrl(i.path),
    }));
    usePlayList.getState().addList?.(items);
    addToast({
      title: `${items.length}首歌曲已添加到播放列表`,
      color: "success",
    });
  };

  const addDirectory = async () => {
    const dir = await window.electron.selectDirectory();
    if (!dir) return;
    const next = Array.from(new Set([...(localDirs || []), dir]));
    updateSettings({ localMusicDirs: next });
    setSelectedDir("all");
  };

  const removeSelectedDirectory = () => {
    if (selectedDir === "all") return;
    onOpenConfirmModal({
      title: "移除目录",
      description: "仅移除列表中的目录，不会删除本地文件",
      onConfirm: async () => {
        const next = (localDirs || []).filter(d => d !== selectedDir);
        updateSettings({ localMusicDirs: next });
        setSelectedDir("all");
        return true;
      },
      confirmText: "移除",
      type: "warning",
    });
  };

  const rescan = () => setRefresh(value => value + 1);

  const openFile = async (filePath: string) => {
    await window.electron.showFileInFolder(filePath);
  };

  const playFile = async (song: LocalMusicItem) => {
    usePlayList.getState().play({
      id: song.id,
      source: "local" as const,
      type: "audio" as const,
      title: song.title,
      audioUrl: localFileUrl(song.path),
    });
  };

  const addToNext = (song: LocalMusicItem) => {
    usePlayList.getState().addToNext({
      id: song.id,
      source: "local" as const,
      type: "audio" as const,
      title: song.title,
      audioUrl: localFileUrl(song.path),
    });
  };

  const addToPlayList = (song: LocalMusicItem) => {
    usePlayList.getState().addList([
      {
        id: song.id,
        source: "local" as const,
        type: "audio" as const,
        title: song.title,
        audioUrl: localFileUrl(song.path),
      },
    ]);

    addToast({
      title: "已添加到播放列表",
      color: "success",
    });
  };

  const deleteFile = (filePath: string) => {
    onOpenConfirmModal({
      title: "删除文件",
      description: "该操作会删除本地文件且不可恢复，请谨慎操作",
      onConfirm: async () => {
        const ok = await window.electron.deleteLocalMusicFile(filePath);
        if (ok) {
          rescan();
          return true;
        }
        return false;
      },
      confirmText: "删除",
      type: "danger",
    });
  };

  return (
    <ScrollContainer ref={scrollRef} enableBackToTop className="h-full w-full px-4">
      <div className="mb-2 flex items-center justify-between">
        <h1 className="flex items-center space-x-1">本地音乐</h1>
        <div className="flex items-center space-x-1">
          <Button size="sm" variant="flat" startContent={<RiFolderAddLine size={18} />} onPress={addDirectory}>
            添加目录
          </Button>
        </div>
      </div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {Boolean(filtered.length) && (
            <Button
              color="primary"
              className="dark:text-black"
              startContent={<RiPlayFill size={18} />}
              onPress={playAll}
            >
              播放全部
            </Button>
          )}

          {Boolean(filtered.length) && (
            <IconButton size="md" variant="flat" color="default" tooltip="添加到播放列表" onPress={addAllToPlaylist}>
              <RiPlayListAddLine size={18} />
            </IconButton>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant={duplicatesOnly ? "solid" : "flat"} onPress={() => setDuplicatesOnly(v => !v)}>疑似重复 ({candidates.size})</Button>
          <SearchButton
            onSearch={val => {
              setKeyword(val);
            }}
          />
          <Select
            className="w-[200px]"
            disallowEmptySelection
            listboxProps={{
              color: "primary",
              hideSelectedIcon: true,
            }}
            items={[
              { key: "all", label: "全部目录" },
              ...(localDirs || []).map(dir => ({ key: dir, label: getDirName(dir) })),
            ]}
            selectedKeys={[selectedDir]}
            onSelectionChange={keys => {
              const v = Array.from(keys as Set<string>)[0];
              setSelectedDir(v);
            }}
          >
            {item => <SelectItem key={item.key}>{item.label as string}</SelectItem>}
          </Select>
          <IconButton variant="flat" size="md" color="default" tooltip="刷新" onPress={rescan}>
            <RiRefreshLine size={18} />
          </IconButton>
          <IconButton
            tooltip="移除当前目录"
            size="md"
            variant="flat"
            color="default"
            isDisabled={selectedDir === "all"}
            onPress={removeSelectedDirectory}
          >
            <RiDeleteBinLine size={18} />
          </IconButton>
        </div>
      </div>
      {duplicatesOnly && <Button size="sm" isLoading={checking} isDisabled={scanning || !candidates.size} onPress={checkContent}>核验候选文件内容</Button>}
      {duplicateResult && <p className="whitespace-pre-wrap break-words text-sm">{duplicateResult}</p>}
      {duplicatesOnly && <p className="mb-2 text-sm text-foreground-500">仅按同名、大小和格式筛选候选，不代表内容相同。内容核验每次最多500项、单文件不超过512MB；超限、不可读或文件变化计为未确认。请逐项查看文件位置确认，不会自动删除。</p>}
      <div className="text-foreground-500 grid w-full grid-cols-[40px_minmax(0,1fr)_100px_100px_100px_100px_40px] items-center gap-4 rounded-md px-2 py-1 text-xs">
        <div className="text-center">#</div>
        <div>标题</div>
        <div className="text-right">大小</div>
        <div className="text-right">格式</div>
        <div className="text-right">时长</div>
        <div className="text-right">创建时间</div>
        <div className="text-right" />
      </div>
      {scanning ? (
        <p className="text-default-500 py-8 text-center text-sm" role="status">正在扫描音乐目录…</p>
      ) : filtered.length === 0 ? (
        <Empty />
      ) : (
        <div className="relative">
          <div
            style={{
              height: rowVirtualizer.getTotalSize(),
              position: "relative",
              width: "100%",
            }}
          >
            {rowVirtualizer.getVirtualItems().map(vItem => {
              const song = filtered[vItem.index];

              return (
                <div
                  key={vItem.key}
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    height: rowHeight,
                    transform: `translateY(${vItem.start}px)`,
                  }}
                >
                  <LocalMusicItemRow
                    data={song}
                    isPlaying={playItem?.id === song.id}
                    index={vItem.index + 1}
                    onAddToNext={() => addToNext(song)}
                    onAddToPlayList={() => addToPlayList(song)}
                    onPlay={() => playFile(song)}
                    onOpen={() => openFile(song.path)}
                    onDelete={() => deleteFile(song.path)}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </ScrollContainer>
  );
};
export default LocalMusicPage;
