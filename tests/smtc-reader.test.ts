import { expect, it } from "vitest";
import { parseSmtcSessions } from "../electron/windows/smtc";

it("normalizes local Windows metadata and never selects duplicate app sources", () => {
  expect(parseSmtcSessions([
    { sourceId: "Z.Artist", title: " Song ", artist: " Artist ", status: "Playing", position: 2.5, duration: 9.2, isCurrent: true },
    { sourceId: "A.App", title: "Song", status: "Paused", position: -1, duration: NaN },
    { sourceId: "dup.app", title: "Do not select" },
    { sourceId: "DUP.APP" },
    { sourceId: "com.biu.player", title: "Own app" },
    { sourceId: "Electron.exe", title: "Own dev app" },
  ])).toEqual([
    { sourceId: "A.App", title: "Song", artist: "", status: "paused", isCurrent: false, position: 0, duration: 0 },
    { sourceId: "Z.Artist", title: "Song", artist: "Artist", status: "playing", isCurrent: true, position: 2.5, duration: 9.2 },
  ]);
});

it("rejects malformed and empty rows without synthesizing track names", () => {
  expect(parseSmtcSessions({ sourceId: "A.App", title: "Song" })).toEqual([]);
  expect(parseSmtcSessions([undefined, null, { sourceId: "a", title: "" }, { sourceId: 1, title: "Song" }])).toEqual([]);
});
