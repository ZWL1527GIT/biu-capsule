import { describe, expect, it } from "vitest";
import { exportSettings, parseSettings } from "../src/pages/settings/safe-settings-backup";
describe("safe settings backups", () => {
  it("excludes credentials and paths and unknown keys", () => {
    const result = exportSettings({ themeMode: "dark", proxySettings: { password: "secret" }, downloadPath: "C:/private", cookie: "x" });
    expect(result.settings).toEqual({ themeMode: "dark" });
    expect(parseSettings(JSON.stringify(result)).settings).toEqual({ themeMode: "dark" });
  });
  it("rejects invalid values, versions and oversized files before application", () => {
    for (const value of [
      { format: "biu-safe-settings", version: 3, settings: { themeMode: "dark" } },
      { format: "biu-safe-settings", version: 1, settings: { themeMode: "evil" } },
      { format: "biu-safe-settings", version: 1, settings: { proxySettings: {} } },
    ]) expect(() => parseSettings(JSON.stringify(value))).toThrow();
    expect(() => parseSettings(" ".repeat(65537))).toThrow();
  });
});

it("reads v1 card/compact and round-trips only explicitly portable v2 fields", () => {
  for (const displayMode of ["card", "compact"])
    expect(parseSettings(JSON.stringify({format: "biu-safe-settings", version: 1, settings: {displayMode}})).settings).toEqual({displayMode});
  const capsule = {background:"#112233", foreground:"#ddeeff", opacity:45, fontSize:22, width:520, material:"translucent", taskbarColour:"auto"} as const;
  const leaked = { ...capsule, x:400, displayId:1234, clickThrough:true, taskbarInlineEnabled:true };
  expect(parseSettings(JSON.stringify(exportSettings({}, leaked))).capsule).toEqual(capsule);
  expect(parseSettings(JSON.stringify({format:"biu-safe-settings",version:2,settings:{proxySettings:{password:"secret"}, localMusicDirs:["C:/private"]},capsule:leaked}))).toEqual({settings:{},capsule});
  expect(() => parseSettings(JSON.stringify({format:"biu-safe-settings",version:2,settings:{},capsule:{width:10}}))).toThrow();
  expect(() => parseSettings(JSON.stringify({format:"biu-safe-settings",version:1,settings:{displayMode:"grid"}}))).toThrow();
});
