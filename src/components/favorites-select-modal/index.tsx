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

  const { data } = useRequest(
    async () => {
      // 批量模式用第一个 id 仅拉取收藏夹列表，不做“已收藏”预选
      const queryRid = rid ?? batchRids?.[0];
      if (!queryRid) return [];

      let list: any[] = [];
      if (type === 12) {
        const res = await getAudioCreatedFavList({
          rid: Number(queryRid),
          type: 12,
          up_mid: user?.mid as number,
          pn: 1,
          ps: 100,
        });
        list = res?.data?.list || [];
      } else {
        const res = await getFavFolderCreatedListAll({
          rid: Number(queryRid),
          type,
          up_mid: user?.mid as number,
        });
        list = res?.data?.list || [];
      }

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
      refreshDeps: [isFavSelectModalOpen, rid, batchRids],
    },
  );

  const toggle = (id: number) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]));
  };

  const handleCancel = () => {
    onFavSelectModalOpenChange(false);
  };

  const handleConfirm = async () => {
    if (!rid && !batchRids?.length) return;
    const prevSelectedFolderIds = data?.filter(item => item.fav_state === 1)?.map(item => item.id) || [];
    const addMediaIds = selectedIds.filter(id => !prevSelectedFolderIds.includes(id)).join(",");

    // 每个目标资源的操作：批量模式只做添加；单条模式支持取消已选收藏夹
    const ops: { resourceId: string | number; add: string; del: string }[] = batchRids
      ? batchRids.map(resourceId => ({
          resourceId,
          add: addMediaIds,
          del: "",
        }))
      : [
          {
            resourceId: rid as string | number,
            add: addMediaIds,
            del: prevSelectedFolderIds.filter(id => !selectedIds.includes(id)).join(","),
          },
        ];

    try {
      setSubmitting(true);

      let allOk = true;
      let lastMessage = "";
      for (const op of ops) {
        let res: any;
        if (type === 12) {
          res = await postCollResourceDeal({
            rid: op.resourceId,
            type: 12,
            add_media_ids: op.add,
            del_media_ids: op.del,
          });
        } else {
          res = await postFavFolderDeal({
            rid: op.resourceId,
            add_media_ids: op.add,
            del_media_ids: op.del,
            type,
            platform: "web",
            ga: 1,
            gaia_source: "web_normal",
          });
        }
        if (res?.code !== 0) {
          allOk = false;
          lastMessage = res?.message || "收藏失败";
          break;
        }
      }

      if (allOk) {
        onFavSelectModalOpenChange(false);
        if (batchRids) {
          addToast({ title: `已收藏 ${ops.length} 首到选中收藏夹`, color: "success" });
        } else if (prevSelectedRef.current.length === 0 && selectedIds.length) {
          addToast({ title: "已添加到收藏夹", color: "success" });
        } else if (!selectedIds.length) {
          addToast({ title: "已从收藏夹中移除", color: "success" });
        } else {
          addToast({ title: "修改成功", color: "success" });
        }

        // 刷新当前播放项的收藏状态
        const playItem = usePlayList.getState().getPlayItem();
        const targets = batchRids ?? [rid];
        if (
          targets.some(
            id =>
              (playItem?.type === "audio" && String(playItem?.sid) === String(id)) ||
              (playItem?.type === "mv" && String(playItem?.aid) === String(id)),
          )
        ) {
          useMusicFavStore.getState().refreshIsFav();
        }

        onSuccess?.(selectedIds);
      } else {
        addToast({ title: lastMessage, color: "danger" });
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
          <ScrollContainer style={{ height: "100%" }}>
            <div className="flex flex-col gap-1 overflow-auto px-4">
              {data?.map(item => {
                const checked = selectedIds.includes(item.id);
                return (
                  <div
                    role="button"
                    tabIndex={0}
                    key={item.id}
                    onClick={() => toggle(item.id)}
                    onKeyDown={() => toggle(item.id)}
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
            isDisabled={hasSameIds(selectedIds, prevSelectedRef.current)}
          >
            确认
          </AsyncButton>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default FavoritesSelectModal;
