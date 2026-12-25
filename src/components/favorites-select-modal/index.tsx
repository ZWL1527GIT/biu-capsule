import React, { useEffect, useRef, useState } from "react";

import { addToast, Button, Checkbox, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@heroui/react";
import { useRequest } from "ahooks";

import { getFavFolderCreatedListAll } from "@/service/fav-folder-created-list-all";
import { postFavFolderDeal } from "@/service/fav-folder-deal";
import { getAudioCreatedFavList } from "@/service/medialist-gateway-base-created";
import { postCollResourceDeal } from "@/service/medialist-gateway-coll-resource-deal";
import { useModalStore } from "@/store/modal";
import { useMusicFavStore } from "@/store/music-fav";
import { usePlayList } from "@/store/play-list";
import { useUser } from "@/store/user";

import AsyncButton from "../async-button";
import ScrollContainer from "../scroll-container";

const hasSameIds = (arr1: number[], arr2: number[]) => {
  if (arr1.length !== arr2.length) {
    return false;
  }
  const set2 = new Set(arr2);
  return arr1.every(item => set2.has(item));
};

/** 将视频添加到收藏夹或从收藏夹中移除 */
const FavoritesSelectModal = () => {
  const user = useUser(s => s.user);
  const isFavSelectModalOpen = useModalStore(s => s.isFavSelectModalOpen);
  const onFavSelectModalOpenChange = useModalStore(s => s.onFavSelectModalOpenChange);
  const favSelectModalData = useModalStore(s => s.favSelectModalData);
  const { rid, rids, type = 2, title, onSuccess } = favSelectModalData || {};
  /** 批量收藏：存在 rids 时对每个资源执行添加，rid 仅用于单条（查询已收藏状态） */
  const batchRids = rids && rids.length ? rids : null;

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const prevSelectedRef = useRef<number[]>([]);

  useEffect(() => {
    if (!isFavSelectModalOpen) {
      setSelectedIds([]);
      prevSelectedRef.current = [];
    }
  }, [isFavSelectModalOpen]);

  const loadFolders = async (resourceId: string | number) => {
    const params = { rid: resourceId, type, up_mid: user?.mid as number };
    const response = type === 12
      ? await getAudioCreatedFavList({ ...params, pn: 1, ps: 100 })
      : await getFavFolderCreatedListAll(params);
    if (response.code !== 0 || !response.data) throw new Error("读取收藏夹失败");
    return response.data.list ?? [];
  };

  const { data, loading, error, refresh } = useRequest(
    async () => {
      // 批量模式用第一个 id 仅拉取收藏夹列表，不做“已收藏”预选
      const queryRid = rid ?? batchRids?.[0];
      if (!queryRid) return [];

      const list = await loadFolders(queryRid);

      if (batchRids) {
        // 批量模式：不预选，由用户勾选要加入的收藏夹
        prevSelectedRef.current = [];
        setSelectedIds([]);
      } else {
        const selectedFavs = list.filter(item => item.fav_state === 1) || [];
        if (selectedFavs?.length) {
          prevSelectedRef.current = selectedFavs.map(item => item.id);
          setSelectedIds(prevSelectedRef.current);
        } else {
          prevSelectedRef.current = [];
          setSelectedIds([]);
        }
      }

      return list;
    },
    {
      ready: Boolean(isFavSelectModalOpen && user?.mid && (rid || batchRids?.length)),
      refreshDeps: [isFavSelectModalOpen, rid, batchRids, user?.mid, type],
    },
  );

  const toggle = (id: number) => {
    if (submitting) return;
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]));
  };

  const handleCancel = () => {
    onFavSelectModalOpenChange(false);
  };

  const handleConfirm = async () => {
    if (error || loading || submitting || !data || !user?.mid) return;
    const targets = Array.from(new Set((batchRids ?? (rid ? [rid] : [])).map(String)));
    if (!targets.length || (batchRids && !selectedIds.length)) return;

    setSubmitting(true);
    let added = 0;
    let unchanged = 0;
    let failed = 0;
    let message = "";
    try {
      for (const resourceId of targets) {
        if (useUser.getState().user?.mid !== user.mid) break;
        try {
          // A single resource's fav_state never describes the rest of a batch.
          const folders = batchRids ? await loadFolders(resourceId) : data;
          if (useUser.getState().user?.mid !== user.mid) break;
          const previous = folders.filter(folder => folder.fav_state === 1).map(folder => folder.id);
          const add = selectedIds.filter(id => !previous.includes(id));
          const del = batchRids ? [] : previous.filter(id => !selectedIds.includes(id));
          if (!add.length && !del.length) { unchanged++; continue; }
          const params = { rid: resourceId, add_media_ids: add.join(","), del_media_ids: del.join(",") };
          const result = type === 12
            ? await postCollResourceDeal({ ...params, type: 12 })
            : await postFavFolderDeal({ ...params, type, platform: "web", ga: 1, gaia_source: "web_normal" });
          if (result?.code !== 0) {
            failed++;
            message = result?.message || "收藏失败";
            break;
          }
          added++;
        } catch {
          failed++;
          message = "未能确认收藏结果，请刷新后重试";
          break;
        }
      }
      const remaining = targets.length - added - unchanged - failed;
      const playItem = usePlayList.getState().getPlayItem();
      if (added && playItem && targets.includes(String(playItem.type === "audio" ? playItem.sid : playItem.aid))) {
        useMusicFavStore.getState().refreshIsFav();
      }
      if (batchRids) {
        addToast({
          title: `新增 ${added} 首，已存在 ${unchanged} 首，失败 ${failed} 首，未处理 ${remaining} 首`,
          description: message || (remaining ? "账号已切换，操作已停止" : undefined),
          color: failed || remaining ? "warning" : "success",
        });
      } else {
        addToast({ title: message || (remaining ? "账号已切换" : selectedIds.length ? "收藏已更新" : "已从收藏夹中移除"),
          color: failed || remaining ? "danger" : "success" });
      }
      if (!failed && !remaining) {
        onFavSelectModalOpenChange(false);
        onSuccess?.(selectedIds);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      disableAnimation
      hideCloseButton
      backdrop="opaque"
      scrollBehavior="inside"
      shouldBlockScroll={false}
      isOpen={isFavSelectModalOpen}
      onOpenChange={onFavSelectModalOpenChange}
      isDismissable={false}
      size="md"
      radius="md"
      classNames={{
        backdrop: "z-200",
        wrapper: "z-200",
      }}
    >
      <ModalContent>
        <ModalHeader className="text-base font-medium">{title}</ModalHeader>
        <ModalBody className="px-0">
          {error && <Button variant="light" onPress={() => refresh()}>收藏夹加载失败，点击重试</Button>}
          <ScrollContainer style={{ height: "100%" }}>
            <div className="flex flex-col gap-1 overflow-auto px-4">
              {!loading && !error && data?.map(item => {
                const checked = selectedIds.includes(item.id);
                return (
                  <div
                    role="button"
                    tabIndex={0}
                    key={item.id}
                    onClick={() => toggle(item.id)}
                    onKeyDown={event => {
                      if (event.target !== event.currentTarget || !["Enter", " "].includes(event.key)) return;
                      event.preventDefault();
                      toggle(item.id);
                    }}
                    className="flex cursor-pointer items-center gap-3 rounded px-2 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <Checkbox
                      color="primary"
                      isSelected={checked}
                      onChange={() => toggle(item.id)}
                      onClick={e => e.stopPropagation()}
                      aria-label={item.title}
                    />
                    <div className="flex min-w-0 flex-1 items-center justify-between">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{item.title}</div>
                        <div className="mt-0.5 text-xs text-zinc-500">{item.media_count ?? 0} 个内容</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </ScrollContainer>
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={handleCancel} isDisabled={submitting}>
            取消
          </Button>
          <AsyncButton
            color="primary"
            onPress={handleConfirm}
            isDisabled={submitting || loading || Boolean(error) || !data || hasSameIds(selectedIds, prevSelectedRef.current)}
          >
            确认
          </AsyncButton>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default FavoritesSelectModal;
