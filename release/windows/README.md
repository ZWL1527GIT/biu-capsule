# Windows 离线安装器准备

这些文件记录已发布的独立 Biu Capsule v31 Windows x64 离线安装器准备流程。[v31 预发布及实际附件](https://github.com/ZWL1527GIT/biu-capsule/releases/tag/v1.16.0-biu-capsule.2)。不要直接使用上游 plugins/electron-build.ts 发布；下列步骤依赖已准备好的构建输入，不是全新 clone 后一键打包的承诺。

- 从 v31 的已构建 app-stage 复制到独立 `app`，完整 Electron 38.6.0 x64 运行目录复制到 `win-unpacked`；不得包含 Test-Profile、用户档案、缓存或账号数据。
- app/package.json 使用 name `biu-capsule`、productName `Biu Capsule`、version `1.16.31`、main `.electron/release-entry.mjs`。复制本目录 release-entry.mjs 到该路径，其他业务 bundle 不变。
- 将运行程序重命名为 `Biu Capsule.exe`。用 @electron/asar 打包 app 到 win-unpacked/resources/app.asar。
- 使用自建 FFmpeg 9.1 + LAME 3.100，ffmpeg.exe SHA256 `be82213097b250d0cd39af1cc1ea2c1b3ea999a25c2b7a2012aa04be97dc3c30`，放入 resources/electron/ffmpeg。附 LGPL、LAME、LLVM runtime 声明及来源，勿混入之前 Gyan GPL 构建。
- 完整对应源码 `biu-ffmpeg-9.1-lame-3.100-corresponding-source.tar.gz` SHA256 `e3c3f06ea15130163f85ae0a0229b0583ee4c34e20dce7f466643eaac79a4fbe`，发布安装器时必须作为同处的独立资产提供。
- 在独立目录运行 `electron-builder --prepackaged win-unpacked --win nsis --x64 --publish never --config electron-builder.json`。编译用 NSIS 工具提前取得；安装器本身不可联网补下载 FFmpeg。

启动入口在导入业务代码前隔离 userData/sessionData 到 `Biu Capsule`，关闭上游更新；卸载不删用户资料。未改变现有原版 Biu 或 v31 测试版档案。

已在 Windows 实测 FFmpeg AAC/FLAC→320 kbps MP3、音视频合并及原格式复制；应用生产转换器/本地 HTTP 下载队列回归 9 通过、2 条件跳过。Windows 11 x64 静默安装、ASAR 一致、卸载保留用户资料已验证。真实在线歌词、任务栏及多屏完整界面尚待实机验收，因此为未签名预发布版。详见 [VALIDATION-v31.md](VALIDATION-v31.md)。
