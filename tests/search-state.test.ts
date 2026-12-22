import { describe, expect, it } from "vitest";
import { officialSearchUrl, readSearchPage, SearchFailure, searchFailureKind } from "../src/pages/search/search-state";

describe("search responses", () => {
  it("preserves successful matches and genuine no-result responses", () => {
    expect(readSearchPage({ code: 0, data: { result: ["answer"], numResults: 8 } })).toEqual({
      items: ["answer"],
      total: 8,
    });
    expect(readSearchPage({ code: 0, data: null })).toEqual({ items: [], total: 0 });
  });

  it("reports a verification response separately from an empty search", () => {
    try {
      readSearchPage({ code: 0, data: { v_voucher: "fixture" } });
      throw new Error("Expected search to fail");
    } catch (error) {
      expect(searchFailureKind(error)).toBe("verification");
    }
  });

  it("reports other server failures without labeling them verification", () => {
    expect(() => readSearchPage({ code: -1 })).toThrow(SearchFailure);
    expect(() => readSearchPage()).toThrow("request");
    expect(searchFailureKind(new Error("offline"))).toBe("request");
  });

  it("puts the keyword in a query value on the official site", () => {
    const url = new URL(officialSearchUrl("安和桥&x=1", "video"));
    expect(url.origin).toBe("https://search.bilibili.com");
    expect(url.pathname).toBe("/video");
    expect(url.searchParams.get("keyword")).toBe("安和桥&x=1");
    expect(url.searchParams.has("x")).toBe(false);
    expect(new URL(officialSearchUrl("example", "bili_user")).origin).toBe(url.origin);
  });
});