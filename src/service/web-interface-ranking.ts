import { apiRequest } from "./request";

/**
 * 分区排行榜（用于「音乐区热门榜」发现别人做好的歌/歌单）
 * GET /x/web-interface/ranking/v2
 */

export interface RankingOwner {
  mid: number;
  name: string;
  face?: string;
}

export interface RankingVideo {
  aid: number;
  bvid: string;
  cid?: number;
  tid?: number;
  tname?: string;
  title: string;
  pic: string;
  duration?: number;
  owner?: RankingOwner;
  stat?: { view?: number; danmaku?: number; favorite?: number; like?: number };
  pubdate?: number;
}

export interface RankingResponse {
  code: number;
  message?: string;
  data?: {
    list: RankingVideo[];
  };
}

/** rid=3 为音乐区 */
export const getWebInterfaceRanking = (rid = 3) =>
  apiRequest.get<RankingResponse>("/x/web-interface/ranking/v2", {
    params: { rid, type: "all" },
  });
