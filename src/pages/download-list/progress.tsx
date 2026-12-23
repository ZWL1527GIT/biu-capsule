import { Progress } from "@heroui/react";
import { RiCheckboxCircleLine } from "@remixicon/react";

import { StatusDesc } from "./status-desc";

interface Props {
  data: MediaDownloadTask;
}

const StageProgress = ({ data }: Props) => {
  if (data.status === "waiting") {
    return <span className="text-xs">等待下载...</span>;
  }

  if (data.status === "completed") {
    return (
      <div className="text-success flex items-center justify-center space-x-1">
        <RiCheckboxCircleLine size={16} />
        <span>下载完成</span>
      </div>
    );
  }

  if (data.status === "failed") {
    return (
      <div className="text-danger min-w-[180px] space-y-1 text-start text-xs">
        <p className="font-medium">任务失败，文件未完成</p>
        {data.error && <p title={data.error} className="line-clamp-2 break-words">{data.error}</p>}
      </div>
    );
  }

  const progressValue = data.status === "merging" || data.status === "mergePaused"
    ? data.mergeProgress
    : data.status === "converting" || data.status === "convertPaused"
      ? data.convertProgress
      : data.downloadProgress;
  const status = StatusDesc[data.status];

  return (
    <div className="flex h-full flex-col justify-center space-y-1">
      <Progress
        aria-label={status}
        value={progressValue ?? 0}
        maxValue={100}
        showValueLabel={false}
        size="sm"
        radius="md"
        className="w-full"
        classNames={{ indicator: "bg-blue-500" }}
      />
      <div className="flex justify-between space-x-2 text-start text-xs">
        <span className="flex-1 text-nowrap">{status}</span>
        <span>{progressValue ?? 0}%</span>
      </div>
    </div>
  );
};

export default StageProgress;
