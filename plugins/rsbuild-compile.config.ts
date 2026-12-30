import { stat } from "node:fs/promises";
import path from "node:path";

import { ELECTRON_OUT_DIR } from "../shared/path";
import { buildElectronConfig } from "./electron-config-build";
import { rendererConfig } from "./rsbuild-renderer";

// Keep this entry independent of the development launcher, dist cleanup and installer hooks.
export default rendererConfig({
  name: "capsule-compile",
  setup(api) {
    api.onBeforeBuild(async () => {
      await buildElectronConfig("production");
    });
    api.onAfterBuild(async () => {
      for (const file of [
        path.join(ELECTRON_OUT_DIR, "main.mjs"),
        path.join(ELECTRON_OUT_DIR, "preload.cjs"),
        path.resolve("dist/web/index.html"),
      ]) {
        const info = await stat(file);
        if (!info.isFile() || !info.size) throw new Error("Missing compile output: " + file);
      }
    });
  },
});
