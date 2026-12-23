import { Button } from "@heroui/react";

import { officialSearchUrl, type SearchFailureKind } from "./search-state";

export default function SearchFailureNotice({
  failure,
  keyword,
  type,
  onRetry,
}: {
  failure: SearchFailureKind;
  keyword: string;
  type: "video" | "bili_user";
  onRetry: () => void;
}) {
  const verification = failure === "verification";
  return (
    <div role="status" className="flex min-h-[280px] flex-col items-center justify-center gap-3 p-4 text-center">
      <p className="font-medium">{verification ? "B 站要求完成安全验证" : "搜索请求未成功"}</p>
      <p className="text-default-600 text-sm">
        {verification ? "请在验证窗口中手动完成验证后重试。如果验证窗口报错，可到 B 站官网搜索。" : "请检查网络后重试，或到 B 站官网搜索。"}
      </p>
      <div className="flex items-center gap-2">
        <Button variant="flat" onPress={onRetry}>重试</Button>
        <Button color="primary" variant="flat" onPress={() => window.electron.openExternal(officialSearchUrl(keyword, type))}>
          在 B 站官网搜索
        </Button>
      </div>
    </div>
  );
}
