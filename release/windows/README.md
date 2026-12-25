# Windows 离线安装器准备

本文记录独立 Biu Capsule v33 Windows x64 离线安装器使用的构建步骤。旧 v31 的配置与说明保留在 [v31 标签](https://github.com/ZWL1527GIT/biu-capsule/tree/v1.16.0-biu-capsule.2/release/windows)；旧发布资产不变。不要直接使用上游 `plugins/electron-build.ts` 发布。下列步骤依赖已经准备好的构建输入，不是全新 clone 后的一键打包承诺。

1. 从 v33 验证快照的已构建 app-stage 复制到独立 `app`，完整 Electron 38.6.0 x64 运行目录复制到独立 `win-unpacked`；不得包含 Test-Profile、用户档案、缓存或账号数据。业务 Electron main/preload 与 renderer 必须和已验证编译输出一致。
2. app/package.json 使用 name `biu-capsule`、productName `Biu Capsule`、version `1.16.33`、main `.electron/release-entry.mjs`，homepage/repository/bugs 指向二开仓库；复制本目录 release-entry.mjs 到该路径。入口先设置独立 userData/sessionData、禁用上游更新，再异步导入主进程，失败记录错误并以非零码退出（避免历史入口顶层 await 卡住启动）。不包含 QA 开关或网络拦截代码。
3. 将运行程序重命名为 `Biu Capsule.exe`，用 @electron/asar 打包 app 到 win-unpacked/resources/app.asar。保留外置 `resources/.electron/icons/` 托盘资源，应用及安装目录中的第三方声明和许可证，包括 Electron/Chromium notices、组件 LICENSE/NOTICE 和 renderer *.LICENSE.txt；详见 [第三方来源与许可](../../THIRD-PARTY.md)。
4. 使用自建 FFmpeg 9.1 + LAME 3.100，ffmpeg.exe SHA256 `be82213097b250d0cd39af1cc1ea2c1b3ea999a25c2b7a2012aa04be97dc3c30`，放入 resources/electron/ffmpeg，保留 ffprobe、build.sh、README/SOURCES、SHA256SUMS 及 LGPL/LAME/LLVM 声明；勿混入历史 Gyan GPL 构建。施工说明与来源仅针对实际所打包的二进制。
5. 发布安装器必须同时提供完整对应源码 `biu-ffmpeg-9.1-lame-3.100-corresponding-source.tar.gz`，SHA256 `e3c3f06ea15130163f85ae0a0229b0583ee4c34e20dce7f466643eaac79a4fbe`。与 v31 为同一套对应源码和构建材料，不宣称位级可复现。
6. 在独立目录运行 `electron-builder --prepackaged win-unpacked --win nsis --x64 --publish never --config electron-builder.json`。使用 electron-builder 26.3.3 的固定 NSIS 3.0.4.1、nsis-resources 3.4.1 两个官方工具归档；构建机可按需预先取得、核对并解包，通过进程级 `ELECTRON_BUILDER_NSIS_DIR` / `ELECTRON_BUILDER_NSIS_RESOURCES_DIR` 指定。安装器本身无需联网补下载 FFmpeg。
   - nsis-3.0.4.1.7z SHA512 (Base64): `VKMiizYdmNdJOWpRGz4trl4lD++BvYP2irAXpMilheUP0pc93iKlWAoP843Vlraj8YG19CVn0j+dCo/hURz9+Q==`
   - nsis-resources-3.4.1.7z SHA512 (Base64): `Dqd6g+2buwwvoG1Vyf6BHR1b+25QMmPcwZx40atOT57gH27rkjOei1L0JTldxZu4NFoEmW4kJgZ3DlSWVON3+Q==`
   - 来源：[electron-builder-binaries](https://github.com/electron-userland/electron-builder-binaries)，核对 electron-builder 的内置 SHA512 后使用。构建工具不随安装包额外分发。

应用标识 `io.github.zwl1527git.biu-capsule` 保持不变，正式 AppData 为 `Biu Capsule`，安装不自动运行、上游自动更新禁用、卸载保留用户资料。已有原版 Biu 和内部测试版档案不动。

见 [VALIDATION-v33.md](VALIDATION-v33.md) 的本地验收、哈希及限制。真实在线歌词、系统任务栏物理点击与多屏仍未完成验收，安装器未签名，作为 Windows x64 预发布测试版，不是稳定版。安装器、源码归档与校验文件已在 [v33 预发布](https://github.com/ZWL1527GIT/biu-capsule/releases/tag/v1.16.0-biu-capsule.3) 公开，三项远端大小及 SHA256 验证一致。
