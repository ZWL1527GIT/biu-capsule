# v38 本地便携测试包验收（2026-12-30）
- 构建入口：独立 v38 便携测试程序（保留完整运行目录），正式安装器验收见下节。
- 固定源码相较 v37 恰好 4 个业务文件（capsule-settings.tsx、appearance.ts、companion.ts、taskbar-layout.ts）和 2 个新增测试，未修改业务源码。
- 编译和项目类型检查 --skipLibCheck 通过；完整 FFmpeg 环境 39 文件 174 通过、2 旧编码器条件跳过，含本地 HTTP/转换9项。
- 实际 EXE 隔离 QA 首次启动18项及同一隔离档案重启1项均通过，exit 0，renderer errors 为空。真实首次默认任务栏启动；经典/立体/300px/原文/常驻/14px/封面/进度/滚动/随封面/透明/#5f2e76/频谱关，显式关闭及旧值重启保留。首轮 QA 误定位预览滑条与自动启动的 inline 窗口，最终修正主窗口选择器，不改业务代码。
- ASAR SHA256：B51D1739E49141B6DF10F4F5ED1953B4C5996E352C2143FFBB996A2E53BD9289
- 独立 Test-Profile-v38，不迁移真实资料，本节为正式发行前便携测试，非 NSIS 安装器；保留 LGPL FFmpeg 与第三方 notices。构建仅依赖现有源码和 v37，不依赖 v32。
- 物理任务栏点击、真实可见停靠、视觉、多屏、在线服务未验收。
## 正式 Windows x64 安装器

- Biu-Capsule-v38-win-x64-setup.exe，112475290 bytes，SHA256 `442d2abef56bf201eec219d0202ba28eca97da88ac73cdfe8a039f55045cfc40`。未数字签名。
- 业务编译输出与已验 v38 app-stage 对照 30 文件逐字节一致（正式 wrapper 与运行元数据独立）。正式 ASAR SHA256 `2186237adb322c633b8839f6924472fdd7c5eb57bee0cc86e02087d275e08fb4`，无 test-entry。
- 独立 appId io.github.zwl1527git.biu-capsule，应用版本 1.16.38，正式 wrapper 禁用上游更新。自建 FFmpeg 9.1 + LAME 3.100；ffmpeg SHA256 `be82213097b250d0cd39af1cc1ea2c1b3ea999a25c2b7a2012aa04be97dc3c30`，ffprobe `57edf25ca30426e2f08633ab1c1f8a387a67fae5e15105c95393ed9ebeba6045`，对应源码 SHA256 `e3c3f06ea15130163f85ae0a0229b0583ee4c34e20dce7f466643eaac79a4fbe`。340 个运行依赖许可/notice 条目及 renderer 许可证、Electron/Chromium 声明保留。
- NSIS 26.3.3 electron-builder 调用固定 NSIS3.0.4.1 + resources3.4.1，完全离线、退出0。真实静默安装至独立 QA 目录退出0，7个关键文件（ASAR、FFmpeg、ffprobe、托盘图标、声明文件）哈希匹配。
- 实际安装 payload 独立 QA 副本先重定向 Electron appData，再执行未改动的正式 release-entry；首次启动主界面、preload bridge、1.16.38、独立 userData/sessionData、禁用更新均通过，renderer 未崩溃，退出0。为防止干扰真实任务栏，QA预置显式关闭；拦截外部网络。未直接启动裸正式EXE访问真实用户资料。
- 实际已安装 FFmpeg 本地合成音频转换与 HTTP 下载：9通过/2条件跳过，退出0。实际卸载退出0、测试EXE移除且临时注册表项消失，隔离 QA 数据标记保持不变；安装器配置保留资料，未读取或迁移真实用户资料。
- 未完整验收：物理任务栏点击、实际可见停靠、视觉整体、多屏、真实在线歌词/下载、真实用户资料下的直接启动。
