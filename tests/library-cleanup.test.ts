import { describe, it, expect } from "vitest";
import { classify, localDay, removable } from "../src/components/library-cleanup/model";
describe("cleanup safety", () => {
  it("only explicit missing metadata qualifies", () => {
    expect(classify(-404).status).toBe("missing");
    for (const code of [-403, -412, 62002, 62004, 62012, undefined, 404]) expect(classify(code).status).toBe("unknown");
    expect(classify(0).status).toBe("valid");
  });
  it("protects current track and groups by local date", () => {
    const rows = ["a","b"].map(id => ({id,title:id,...classify(-404)}));
    expect(removable(rows,"a").map(x=>x.id)).toEqual(["b"]);
    expect(localDay(new Date(2026,11,22,1))).toBe("2026-12-22");
  });
});
