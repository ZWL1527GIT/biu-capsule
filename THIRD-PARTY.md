# 第三方来源与许可说明

Biu Capsule 是非官方 Biu 二开。本文件记录实际使用的软件、设计/功能参考、构建及外部服务，区分直接依赖、源码继承和仅作参考。各项目保留原有版权与许可证；不以本文件重新许可第三方代码。

## 1. 原始项目：Biu

- 项目：[wood3n/biu](https://github.com/wood3n/biu)，基础提交 [7d49920](https://github.com/wood3n/biu/tree/7d499206f6b19876c2f2fd2a84580b1cee683101)。
- 使用方式：直接基于其 Electron、React、Bilibili 接口客户端及播放器源码二次开发。
- 许可证：[PolyForm Noncommercial License 1.0.0](LICENSE)；保留 Required Notice: Copyright (c) 2022–2025 wood3n。公开源码并不等于获得商业使用权。
- 二开仓库和发行：[ZWL1527GIT/biu-capsule](https://github.com/ZWL1527GIT/biu-capsule)。修改记录：[CHANGELOG-CAPSULE.md](CHANGELOG-CAPSULE.md)，维护交接：[HANDOFF-CAPSULE.md](HANDOFF-CAPSULE.md)。不代表上游作者认可本二开。

## 2. 设计与功能参考：Melos

- 项目：[Yourkaikai/Melos](https://github.com/Yourkaikai/Melos)，参考版本 V2.0.13，固定提交 [863d1ed2](https://github.com/Yourkaikai/Melos/tree/863d1ed212b1e9885f7812306c4ce0024adc4a53)。
- 参考范围：任务栏胶囊的紧凑布局、封面/歌名/歌词/播放状态、材质/颜色、桌面歌词卡片、频谱、专注模式等视觉或交互思路。只面向 Biu 自己的播放状态，不宣称完整移植 Melos；不集成 Melos WPF 应用、外部播放器控制桥或其原生任务栏子窗口停靠实现。
- Melos 许可证：[GPL-3.0-or-later](https://github.com/Yourkaikai/Melos/blob/863d1ed212b1e9885f7812306c4ce0024adc4a53/COPYING)。其 [README](https://github.com/Yourkaikai/Melos/blob/863d1ed212b1e9885f7812306c4ce0024adc4a53/README.md) 声明包括 AF Media Bar（MIT）、FluentFlyout（GPL-3.0-or-later，部分窗口及任务栏相关实现）、GradFlow（MIT）等来源；不能将单个 MIT 文件的许可视作整个 Melos 的许可。

### 2026-12-25 源码抽查与边界

核对 Melos 上述固定提交的 `TaskbarDockService.cs`、`TaskBarMediaControl.xaml` 与 `TaskBarMediaControl.xaml.cs`，以及当前本项目的 `electron/windows/taskbar-probe.ts`、`electron/windows/taskbar-gap.ts`、`electron/windows/companion.ts`、`shared/taskbar-layout.ts`、`src/components/current-lyric/taskbar-line.tsx`、`src/pages/mini-player/use-companion-sync.ts`。

| 范围 | Melos | Biu Capsule |
| --- | --- | --- |
| 任务栏窗口 | WPF 和原生窗口停靠，调用 SetParent 等接口；TaskbarDockService 标明源自 FluentFlyout | PowerShell UIAutomation 只读占用区域，TS 安全空隙计算，独立 Electron BrowserWindow，并复核边界、失败时隐藏 |
| 歌词与外观 | WPF XAML、ProgressBar、磨砂/唱片等视觉元素 | React/DOM、ResizeObserver、CSS/文本动画、类型校验及独立素材样式 |
| 播放交互 | 多播放器场景 | 通过 Biu 状态及 BroadcastChannel 同步，仅服务 Biu |
 
在上述抽查中未发现直接逐行复制、Melos 特有实现类名或原文注释移植；当前相对 Biu 上游的修改和未跟踪文件中未发现新增或修改 png/webp/svg/ico/jpg/cs/xaml/dll/exe。此结论只覆盖抽查，非全仓素材哈希/语义派生审计，不能据此保证不存在派生关系。Win32 通用接口名称及相同视觉概念本身不能证明复制。如果今后发现、采用、翻译或改编第三方源文件，需明确文件、确切来源提交、修改内容、版权与许可证，并在公开发行前解决相应许可兼容性；单加致谢不能替代许可义务。

## 3. 主要直接软件组件

以下为 2026-12-25 本机依赖声明的核对结果；版本以对应提交的 `package.json`、`pnpm-lock.yaml` 和实际发行构建为准。

| 项目 | 核对版本 | 用途 | 包声明许可证 |
| --- | --- | --- | --- |
| [Electron](https://github.com/electron/electron) | 38.6.0 | 桌面应用运行时 | MIT；内置组件另有许可 |
| [React / React DOM](https://github.com/facebook/react) | 19.1.1 | 界面 | MIT |
| [Rsbuild](https://github.com/web-infra-dev/rsbuild) | 1.7.2 | 构建工具 | MIT |
| [TypeScript](https://github.com/microsoft/TypeScript) | 5.9.3 | 类型检查与编译工具 | Apache-2.0 |
| [HeroUI](https://github.com/heroui-inc/heroui) | 2.8.7 | 界面组件 | MIT |
| [Zustand](https://github.com/pmndrs/zustand) | 5.0.8 | 状态管理 | MIT |
| [fluent-ffmpeg](https://github.com/fluent-ffmpeg/node-fluent-ffmpeg) | 2.1.3 | FFmpeg 进程调用封装 | MIT |
| [music-metadata](https://github.com/Borewit/music-metadata) | 11.10.6 | 音频元数据读取 | MIT |
| @internationalized/date | 3.10.1 | 日期处理 | Apache-2.0 |
| @remixicon/react | 4.8.0 | 图标组件 | Apache-2.0 |
| filesize | 11.0.13 | 文件大小展示 | BSD-3-Clause |
| qrcode.react | 4.2.0 | 二维码组件 | ISC |
| react-image-crop | 11.0.10 | 图片裁切 | ISC |
| spark-md5 | 3.0.2 | 摘要计算 | WTFPL OR MIT |

此表为主要直接组件，并非完整传递依赖清单。发行前按实际 lockfile/产物核验全部分发依赖，随包保留各组件的原始 LICENSE、NOTICE、Electron 内置第三方声明及构建生成的 *.LICENSE.txt。后续新增或替换依赖时，在本文件与变更日志记录实际用途和版本，不将参考项目误作打包组件。

## 4. Windows 离线转码组件

v31、v33 与 v38 正式离线安装器使用同一套单独自建的 [FFmpeg 9.1](https://ffmpeg.org/) 与 [LAME 3.100](https://lame.sourceforge.io/)：FFmpeg LGPL-2.1-or-later，LAME LGPL-2.0-or-later；构建未启用 GPL、nonfree 或 version3 组件，并保留 LLVM 运行时相关许可声明。应用通过独立 ffmpeg/ffprobe 进程调用。详见 [Windows 构建说明](release/windows/README.md)。v33 安装器已核对 ffmpeg 与对应源归档哈希及原始组件、Electron/Chromium、renderer 许可声明；构建工具 NSIS 来源及校验见 Windows 构建说明。

- v31/v33/v38 分发二进制 ffmpeg.exe SHA256：`be82213097b250d0cd39af1cc1ea2c1b3ea999a25c2b7a2012aa04be97dc3c30`。
- 完整对应源码归档 `biu-ffmpeg-9.1-lame-3.100-corresponding-source.tar.gz` SHA256：`e3c3f06ea15130163f85ae0a0229b0583ee4c34e20dce7f466643eaac79a4fbe`。归档、实际构建选项、配方、许可证及校验值见 [v31 发布页](https://github.com/ZWL1527GIT/biu-capsule/releases/tag/v1.16.0-biu-capsule.2)。
- 安装资源目录 `resources/electron/ffmpeg` 保留来源、构建材料、校验清单、licenses。历史内部测试曾使用 Gyan FFmpeg，其来源和许可不能套用于自建 LGPL 发行包。后续发行更换二进制时重新验证实际对应源码、构建选项、哈希与 notices，并修正旧 staging 文案。
- MP3 转换属于有损转换。软件许可证不授予任何媒体内容下载、复制或传播许可。

## 5. 外部服务与接口资料

Biu 客户端包含 Bilibili 接口、[LRCLIB](https://lrclib.net/) 歌词服务以及网易云相关歌词接口，主要调用入口在 `electron/ipc/api/`。它们是外部服务，不代表打包服务器软件、媒体或歌词内容库，不表示官方合作或者背书。

原 Biu 的接口资料致谢包括 [SocialSisterYi/bilibili-API-collect](https://github.com/SocialSisterYi/bilibili-API-collect)。该项目是接口参考资料，不等同于本应用的运行依赖；文档、软件代码和服务返回的媒体内容许可各不相同。使用任何在线内容时须有相应权限。

## 6. 后续维护要求

每次引入新项目、第三方源码、图标或组件时，在此文件登记项目 URL、固定版本/提交、用途、实际所在文件、是否为直接复制/改编或仅参考、适用许可证及必要 notices；在二开日志依据实际测试与发布情况记录。不擅自更换已有项目许可证，不把未完成的来源审计描述为完整合规认证。

## v38 发行前增量核对（2026-12-30）

相对此前公开源码，改动集中在 Biu 自有 React/TypeScript/CSS、Electron 面板 IPC、歌词浏览及导入草稿/默认设置；依赖及锁定版本不变，图标及图片与原公开版本一致。抽查新增窗口 IPC 的发送方、参数检查和安全备份白名单，未发现 Melos/FluentFlyout/AFMediaBar 专有实现类名或新增第三方代码来源声明。该检查不等于全面的语义派生审计。仍保持 Biu PolyForm Noncommercial 许可，Melos GPL 仅设计参考，分发 FFmpeg 与对应源码一致。
