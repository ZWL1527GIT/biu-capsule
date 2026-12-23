import { useEffect, useRef, useState } from "react";

import {
  addToast,
  Button,
  Card,
  CardBody,
  Chip,
  Checkbox,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  Radio,
  RadioGroup,
  TableRow,
  Tooltip,
} from "@heroui/react";
import { RiDeleteBinLine, RiExternalLinkLine, RiFolderLine } from "@remixicon/react";
import { filesize } from "filesize";

import { formatMillisecond } from "@/common/utils/time";
import { openBiliVideoLink } from "@/common/utils/url";
import Empty from "@/components/empty";
import Image from "@/components/image";
import ScrollContainer from "@/components/scroll-container";
import { useSettings } from "@/store/settings";

import DownloadActions from "./actions";
import DownloadProgress from "./progress";

const DownloadList = () => {
  const downloadPath = useSettings(s => s.downloadPath);
  const [downloadList, setDownloadList] = useState<MediaDownloadTask[]>([]);
  const [fileType, setFileType] = useState<string>("all");

  const [stage, setStage] = useState("all");
  const [format, setFormat] = useState("all");
  const categoryRows = downloadList.filter(item => fileType === "all" || item.outputFileType === fileType);
  const stageOf = (item: MediaDownloadTask) => ["completed", "failed", "waiting"].includes(item.status) ? item.status : item.status.endsWith("Paused") ? "paused" : "active";
  const stageLabels = { all: "所有状态", waiting: "等待", active: "进行中", paused: "已暂停", completed: "已完成", failed: "失败" };
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [retrying, setRetrying] = useState(false);
  const retryLock = useRef(false);
  const visibleRows = categoryRows.filter(item => (stage === "all" || stageOf(item) === stage) && (format === "all" || (item.outputFileType === "audio" && (item.audioFormat ?? "source") === format)));
  const failedIds = visibleRows.filter(item => item.status === "failed").map(item => item.id);
  const selectedIds = failedIds.filter(id => selected.has(id));

  useEffect(() => {
    setSelected(previous => {
      const stillFailed = new Set(downloadList.filter(row => row.status === "failed").map(row => row.id));
      const next = new Set([...previous].filter(id => stillFailed.has(id)));
      return next.size === previous.size ? previous : next;
    });
  }, [downloadList]);

  const retry = async (ids: string[], audioFormat?: AudioDownloadFormat) => {
    if (!ids.length || retryLock.current) return;
    retryLock.current = true;
    setRetrying(true);
    try {
      const result = await (audioFormat ? window.electron.retryMediaDownloadTask(ids, audioFormat) : window.electron.retryMediaDownloadTask(ids));
      setSelected(previous => new Set([...previous].filter(id => !ids.includes(id))));
      addToast({
        title: `已排队 ${result.queued} 项，跳过 ${result.skipped} 项，入队失败 ${result.failed} 项`,
        description: result.queued ? "排队不代表下载成功，结果请看下载记录。" : undefined,
        color: result.failed ? "danger" : result.queued ? "success" : "warning",
      });
    } catch {
      addToast({ title: "未能确认重试结果，请检查下载记录后再试", color: "danger" });
    } finally {
      retryLock.current = false;
      setRetrying(false);
    }
  };

  useEffect(() => {
    let live = true;
    let receivedFull = false;

    const removeListener = window.electron.syncMediaDownloadTaskList(payload => {
      if (payload?.type === "full") {
        receivedFull = true;
        setDownloadList(payload.data as MediaDownloadTask[]);
      } else if (payload?.type === "update") {
        setDownloadList(prev => {
          const updateTasks = payload.data;
          return prev.map(item => {
            const updateTask = updateTasks.find(t => t.id === item.id);
            return updateTask ? { ...item, ...updateTask } : item;
          });
        });
      }
    });

    void window.electron.getMediaDownloadTaskList().then(list => {
      if (live && !receivedFull) setDownloadList(list);
    }).catch(() => {});

    return () => {
      live = false;
      removeListener();
    };
  }, []);

  const clearDownloadList = async () => {
    await window.electron.clearMediaDownloadTaskList();
  };

  const openDownloadDir = async () => {
    await window.electron.openDirectory(downloadPath);
  };

  const getFileQuality = (item: MediaDownloadTask) => {
    if (item.outputFileType === "video") {
      return item.videoResolution
        ? `${item.videoResolution}${item.videoFrameRate ? `@${item.videoFrameRate}` : ""}`
        : "";
    }

    if (item.audioCodecs === "flac") {
      return "flac";
    }

    if (item.audioCodecs?.includes("ec-3")) {
      return "杜比音频";
    }

    if (item.audioBandwidth) {
      return `${Math.round(item.audioBandwidth / 1000)} kbps`;
    }

    return "";
  };

  return (
    <ScrollContainer enableBackToTop className="h-full w-full px-4">
      <div className="mb-2 flex items-center justify-between">
        <h1 className="flex items-center space-x-1">下载记录</h1>
        <div className="flex items-center space-x-1">
          <Button variant="flat" onPress={openDownloadDir} startContent={<RiFolderLine size={18} />}>
            {downloadPath}
          </Button>
        </div>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label>状态 <select aria-label="下载状态筛选" value={stage} onChange={event => { setStage(event.target.value); setSelected(new Set()); }}>
          {Object.entries(stageLabels).map(([key,label]) => <option key={key} value={key}>{label}（{categoryRows.filter(row => key === "all" || stageOf(row) === key).length}）</option>)}
        </select></label>
        <label>格式 <select aria-label="下载格式筛选" value={format} onChange={event => { setFormat(event.target.value); setSelected(new Set()); }}>
          <option value="all">所有格式</option>
          <option value="source">原格式（{categoryRows.filter(row => row.outputFileType === "audio" && row.audioFormat !== "mp3").length}）</option>
          <option value="mp3">MP3（{categoryRows.filter(row => row.outputFileType === "audio" && row.audioFormat === "mp3").length}）</option>
        </select></label>
        <span className="text-xs text-default-500">显示 {visibleRows.length} / {categoryRows.length} 项</span>
      </div>
      <Card radius="md" shadow="sm">
        <CardBody>
          <div className="w-full overflow-x-auto">
            <Table
              fullWidth
              radius="md"
              aria-label="下载列表"
              removeWrapper
              topContent={
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <RadioGroup
                    orientation="horizontal"
                    value={fileType}
                    onValueChange={value => { setFileType(value); setFormat("all"); setSelected(new Set()); }}
                    classNames={{
                      wrapper: "gap-4",
                    }}
                  >
                    <Radio value="all">全部</Radio>
                    <Radio value="audio">音频</Radio>
                    <Radio value="video">视频</Radio>
                  </RadioGroup>
                  <div className="flex flex-wrap items-center gap-2">
                    {!!selectedIds.length && (
                      <Button size="sm" isDisabled={retrying} onPress={() => void retry(selectedIds, "source")}>
                        改为原格式重试所选音频
                      </Button>
                    )}
                    {!!failedIds.length && (
                      <>
                        <Checkbox
                          size="sm"
                          isDisabled={retrying}
                          isSelected={selectedIds.length === failedIds.length}
                          isIndeterminate={selectedIds.length > 0 && selectedIds.length < failedIds.length}
                          onValueChange={checked => setSelected(new Set(checked ? failedIds : []))}
                        >全选本视图失败项</Checkbox>
                        <Button size="sm" isDisabled={retrying || !selectedIds.length} onPress={() => void retry(selectedIds)}>
                          重试所选（{selectedIds.length}）
                        </Button>
                        <Button size="sm" isDisabled={retrying} onPress={() => void retry(failedIds)}>
                          重试本视图全部失败（{failedIds.length}）
                        </Button>
                      </>
                    )}
                  {Boolean(downloadList.length) && (
                    <Tooltip content="清空记录" closeDelay={0}>
                      <Button size="sm" isIconOnly isDisabled={retrying} onPress={clearDownloadList}>
                        <RiDeleteBinLine size={18} />
                      </Button>
                    </Tooltip>
                  )}
                  </div>
                </div>
              }
              classNames={{
                table: "min-w-[850px]",
                th: "first:rounded-s-medium last:rounded-e-medium",
              }}
            >
              <TableHeader className="rounded-medium">
                <TableColumn width={350}>文件</TableColumn>
                <TableColumn width={220} align="center">状态</TableColumn>
                <TableColumn width={120} align="center">
                  大小
                </TableColumn>
                <TableColumn width={120} align="center">
                  下载时间
                </TableColumn>
                <TableColumn width={120} align="center">
                  操作
                </TableColumn>
              </TableHeader>
              <TableBody
                items={visibleRows}
                emptyContent={<Empty />}
              >
                {item => {
                  const quality = getFileQuality(item);

                  return (
                    <TableRow key={item.id}>
                      <TableCell className="max-w-[280px] truncate">
                        <div className="flex items-center space-x-2">
                          {item.status === "failed" && (
                            <Checkbox size="sm" aria-label={`选择失败任务：${item.title}`} isDisabled={retrying}
                              isSelected={selected.has(item.id)} onValueChange={checked => setSelected(previous => {
                                const next = new Set(previous);
                                if (checked) next.add(item.id); else next.delete(item.id);
                                return next;
                              })} />
                          )}
                          <Image radius="md" src={item.cover} width={48} height={48} className="mr-2 object-cover" />
                          <div className="flex min-w-0 flex-1 flex-col items-start space-y-1 overflow-hidden">
                            <div
                              className="group flex max-w-full min-w-0 cursor-pointer items-center space-x-1 hover:underline"
                              onClick={() =>
                                openBiliVideoLink({
                                  type: item.sid ? "audio" : "mv",
                                  bvid: item.bvid,
                                  sid: item.sid,
                                })
                              }
                            >
                              <span className="min-w-0 flex-auto truncate">{item.title}</span>
                              <RiExternalLinkLine className="w-0 flex-none group-hover:w-[16px]" />
                            </div>
                            {item.outputFileType === "audio" && <span className="text-xs text-default-500">{item.audioFormat === "mp3" ? "MP3 · 320kbps" : "原格式"}</span>}
                            {Boolean(quality) && (
                              <Chip size="sm" radius="sm" variant="flat">
                                {quality}
                              </Chip>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="min-w-[220px]">
                        <DownloadProgress data={item} />
                      </TableCell>
                      <TableCell>{item.totalBytes ? filesize(item.totalBytes) : "-"}</TableCell>
                      <TableCell>{item.createdTime ? formatMillisecond(item.createdTime) : "-"}</TableCell>
                      <TableCell>
                        <DownloadActions data={item} />
                      </TableCell>
                    </TableRow>
                  );
                }}
              </TableBody>
            </Table>
          </div>
        </CardBody>
      </Card>
    </ScrollContainer>
  );
};

export default DownloadList;
