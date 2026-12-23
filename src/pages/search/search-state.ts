export type SearchFailureKind = "verification" | "request";

type SearchPayload<T> = {
  code?: number;
  data?: { v_voucher?: unknown; result?: T[]; numResults?: number } | null;
};

export class SearchFailure extends Error {
  constructor(public readonly kind: SearchFailureKind) {
    super(kind);
    this.name = "SearchFailure";
  }
}

export function readSearchPage<T>(response?: SearchPayload<T> | null) {
  if (response?.data?.v_voucher) throw new SearchFailure("verification");
  if (response?.code !== 0) throw new SearchFailure("request");
  return { items: response.data?.result ?? [], total: response.data?.numResults ?? 0 };
}

export function searchFailureKind(error: unknown): SearchFailureKind {
  return error instanceof SearchFailure ? error.kind : "request";
}

export function officialSearchUrl(keyword: string, type: "video" | "bili_user") {
  const url = new URL(type === "video" ? "/video" : "/upuser", "https://search.bilibili.com");
  url.searchParams.set("keyword", keyword);
  return url.href;
}
