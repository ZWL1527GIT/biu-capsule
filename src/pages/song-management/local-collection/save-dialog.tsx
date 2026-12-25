import { useState } from "react";
import { addToast, Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@heroui/react";
import type { PlayData } from "@/store/play-list";
import { refreshLibrary, saveTracks, useCollections } from "./library";
import { snapshotTrack } from "./tracks";

interface Props {
  rows: PlayData[];
  initialId?: string;
  onClose: () => void;
  onSaved?: (id: string) => void;
}

export default function SaveDialog({ rows, initialId, onClose, onSaved }: Props) {
  const { snapshot, busy, error } = useCollections();
  const [target, setTarget] = useState(initialId ?? "");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const createOnly = !rows.length;

  async function save() {
    if (busy || !snapshot || error) return;
    try {
      const { saved, count } = await saveTracks(snapshot, name, target, rows.map(snapshotTrack));
      addToast({
        title: target ? `已向「${saved.name}」添加 ${count} 首` : `已创建「${saved.name}」`,
        description: createOnly ? undefined : `已保存 ${count} 首，跳过重复 ${rows.length - count} 首。播放队列未改变。`,
        color: "success",
      });
      onSaved?.(saved.id);
      onClose();
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "未能保存本地歌单。");
    }
  }

  return (
    <Modal isOpen onClose={onClose} isDismissable={!busy} isKeyboardDismissDisabled={busy} hideCloseButton={busy}>
      <ModalContent>
        <ModalHeader>{createOnly ? "新建本地歌单" : "保存到本地歌单"}</ModalHeader>
        <ModalBody>
          {error ? (
            <div role="alert">{error} <Button size="sm" isDisabled={busy} onPress={() => void refreshLibrary()}>重新读取</Button></div>
          ) : !snapshot ? <p role="status">正在读取歌单…</p> : (
            <>
              {!createOnly && <p className="text-default-500 text-sm">将选定的 {rows.length} 首按原顺序保存。仅保存在本机，不写入 B 站收藏。</p>}
              {!createOnly && snapshot.lists.length > 0 && (
                <select className="bg-default-100 w-full rounded-lg p-3 text-sm" aria-label="保存到歌单"
                  disabled={busy} value={target} onChange={event => { setTarget(event.currentTarget.value); setMessage(""); }}>
                  <option value="">新建歌单</option>
                  {snapshot.lists.map(list => <option key={list.id} value={list.id}>{list.name} · {list.tracks.length} 首</option>)}
                </select>
              )}
              {!target && <Input label="歌单名称" autoFocus maxLength={48} value={name} isDisabled={busy}
                onValueChange={value => { setName(value); setMessage(""); }}
                onKeyDown={event => {
                  if (event.key === "Enter" && !event.nativeEvent.isComposing && name.trim()) void save();
                }} />}
              {message && <p role="alert" className="text-danger text-sm">{message}</p>}
            </>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose} isDisabled={busy}>取消</Button>
          <Button color="primary" isLoading={busy} isDisabled={busy || !snapshot || Boolean(error) || (!target && !name.trim())}
            onPress={() => void save()}>{target ? "添加到歌单" : createOnly ? "创建" : "创建并保存"}</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
