import { useEffect, useMemo, useState } from "react";
import { addToast, Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@heroui/react";
import { setLocalSource, useLocalSources, type LinkTarget } from "@/store/local-source";
import { useSettings } from "@/store/settings";

const sizeLabel = (bytes: number) => (bytes / 1048576).toFixed(1) + " MB";

function closePicker() {
  useLocalSources.setState({ target: undefined });
}

export function SourcePicker() {
  const target = useLocalSources(state => state.target);
  const dirs = useSettings(state => state.localMusicDirs);
  if (!target) return null;
  return <SourcePickerDialog key={JSON.stringify([target.key, dirs])} target={target} dirs={dirs} />;
}

function SourcePickerDialog({ target, dirs }: { target: LinkTarget; dirs?: string[] }) {
  const current = useLocalSources(state => state.links[target.key]);
  const [files, setFiles] = useState<LocalMusicItem[]>();
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(50);
  const [selected, setSelected] = useState<LocalMusicItem>();
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!dirs?.length) return;
    let active = true;
    setFiles(undefined);
    setSelected(undefined);
    setError("");
    window.electron.scanLocalMusic(dirs).then(items => {
      if (active) setFiles([...new Map(items.map(file => [file.id, file])).values()]);
    }).catch(() => {
      if (active) {
        setFiles([]);
        setError("无法读取音乐目录，请检查目录权限后重试。");
      }
    });
    return () => { active = false; };
  }, [dirs, revision]);

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return files?.filter(file => !needle || (file.title + " " + file.path).toLowerCase().includes(needle)) ?? [];
  }, [query, files]);

  function save(file?: LocalMusicItem) {
    if (useLocalSources.getState().target !== target) return;
    if (file && JSON.stringify(dirs) !== JSON.stringify(useSettings.getState().localMusicDirs)) return;
    try {
      setLocalSource(target.key, target.title, file);
      addToast({ title: file ? "已关联本地音源" : "已解除关联，文件已保留", color: "success" });
      closePicker();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "保存失败，请重试。");
    }
  }

  return (
    <Modal isOpen onClose={closePicker} size="2xl" scrollBehavior="inside"
      classNames={{ backdrop: "z-[270]", wrapper: "z-[270] window-no-drag" }}>
      <ModalContent>
        <ModalHeader className="flex-col gap-1">
          关联本地音源
          <span className="truncate text-sm font-medium" title={target.title}>{target.title}</span>
          <span className="text-default-500 text-xs font-normal">{target.key}</span>
        </ModalHeader>
        <ModalBody className="gap-3 text-sm">
          {current && (
            <div className="bg-primary/10 flex items-center gap-2 rounded-lg px-3 py-2">
              <span className="min-w-0 flex-1 truncate" title={current.name}>已关联 · {current.name}</span>
              <span className="text-xs">{sizeLabel(current.size)}</span>
              <Button size="sm" variant="light" color="danger" onPress={() => save()}>解除关联</Button>
            </div>
          )}
          <p className="text-default-600">下次播放或继续播放时优先使用所选文件。文件不可用时尝试网络来源。</p>
          {!dirs?.length ? <p>请先在「本地音乐」添加音乐目录。</p> : (
            <>
              <div className="flex items-center gap-2">
                <Input aria-label="搜索本地音乐" placeholder="搜索歌名、文件名或目录" isClearable value={query}
                  onValueChange={value => { setQuery(value); setSelected(undefined); setLimit(50); }} />
                <Button variant="flat" isLoading={!files} onPress={() => setRevision(value => value + 1)}>重新扫描</Button>
              </div>
              <p role="status" className="text-default-500 text-xs">
                {!files ? "正在扫描音乐目录…" : matches.length ? "找到 " + matches.length + " 个文件，请核对路径后选择" : "没有找到匹配的文件"}
              </p>
              <div className="max-h-[36vh] overflow-y-auto" role="radiogroup" aria-label="本地音频文件">
                {matches.slice(0, limit).map(file => (
                  <label key={file.id} className="hover:bg-default-100 flex cursor-pointer items-center gap-3 rounded-lg p-2 has-[:checked]:bg-primary/10">
                    <input type="radio" name="local-source" checked={selected?.id === file.id} onChange={() => setSelected(file)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{file.title}</span>
                      <span className="text-default-500 block break-all text-xs">{file.path}</span>
                    </span>
                    <span className="text-default-500 text-xs">{sizeLabel(file.size)}</span>
                  </label>
                ))}
                {matches.length > limit && <Button size="sm" variant="light" onPress={() => setLimit(n => n + 50)}>显示更多</Button>}
              </div>
            </>
          )}
          {error && <p role="alert" className="text-danger">{error}</p>}
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={closePicker}>取消</Button>
          <Button color="primary" isDisabled={!selected} onPress={() => selected && save(selected)}>
            {current ? "更换音源" : "确认关联"}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

export function LocalSourceList() {
  const links = useLocalSources(state => state.links);
  const entries = Object.entries(links);
  return (
    <section className="border-divider space-y-2 rounded-lg border p-4">
      <h2 className="font-semibold">本地音源关联 · {entries.length}</h2>
      <p className="text-default-500 text-sm">在播放队列的歌曲菜单中选择「关联本地音源」。不同分集可单独关联，解除关联不会删除文件。</p>
      <ul className="divide-divider max-h-60 divide-y overflow-auto">
        {entries.map(([key, link]) => (
          <li key={key} className="flex items-center gap-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium" title={link.title}>{link.title}</p>
              <p className="text-default-500 truncate text-xs" title={link.name}>{key} · {link.name}</p>
            </div>
            <Button size="sm" variant="flat" onPress={() => useLocalSources.setState({ target: { key, title: link.title } })}>
              管理音源
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
