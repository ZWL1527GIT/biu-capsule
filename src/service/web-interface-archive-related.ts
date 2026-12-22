import { apiRequest } from "./request";

/**
 * 相关视频推荐（用于「根据当前歌找同类型歌」）
 * GET /x/web-interface/archive/related
 */

export interface RelatedVideoOwner {
  mid: number;
  name: string;
  face?: string;
}

export interface RelatedVideo {
  aid: number;
  bvid: string;
  cid?: number;
  /** 分区 id，3 = 音乐区 */
  tid?: number;
  tname?: string;
  title: string;
  pic: string;
  duration?: number;
  owner?: RelatedVideoOwner;
  stat?: { view?: number; danmaku?: number };
  rcmd_reason?: string;
}

export interface ArchiveRelatedResponse {
  code: number;
  message?: string;
  data: RelatedVideo[];
}

export const getArchiveRelated = (bvid: string) =>
  apiRequest.get<ArchiveRelatedResponse>("/x/web-interface/archive/related", {
    params: { bvid },
  });
