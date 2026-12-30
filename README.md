# Biu 音乐胶囊

基于 [wood3n/biu](https://github.com/wood3n/biu) 的非官方二开，重点是 **Windows 11 主任务栏歌词**和**桌面浮动歌词胶囊**。与哔哩哔哩及上游项目均无官方关联。

## v38 · Windows x64 完整离线预发布（2026-12-30）

**[下载安装包](https://github.com/ZWL1527GIT/biu-capsule/releases/download/v1.16.0-biu-capsule.4/Biu-Capsule-v38-win-x64-setup.exe)** · [发布页、对应源码和 SHA256 校验](https://github.com/ZWL1527GIT/biu-capsule/releases/tag/v1.16.0-biu-capsule.4) · [更新说明](RELEASE-NOTES-v38.md) · [Windows 验收](release/windows/VALIDATION-v38.md)

新默认外观、任务栏开启行为、设置与歌词面板改进；保留已有个性化和显式关闭。内置 FFmpeg 9.1 与 LAME 3.100，安装不依赖在线下载转码组件。仅 Windows x64，未签名预发布测试版。

## 开发与维护

- [二开更新日志](CHANGELOG-CAPSULE.md)：独立记录各版本功能、修复、优化、验收及未完成事项；上游 CHANGELOG 保留。
- [维护交接说明](HANDOFF-CAPSULE.md)：新电脑接手、源码导航、构建与测试、发行检查和后续待办。
- [第三方来源与许可说明](THIRD-PARTY.md)：Biu 上游、Melos 设计/功能参考、实际软件组件、FFmpeg/LAME 对应源码与外部接口来源。
- [历史优化评审](OPTIMIZATION-PLAN.md) · [任务栏离线外观示意](TASKBAR-PREVIEW.html)（历史评审/模拟数据，不是实机效果证明）。

## v33 · 历史 Windows x64 完整离线预发布（2026-12-25）

**[下载安装包](https://github.com/ZWL1527GIT/biu-capsule/releases/download/v1.16.0-biu-capsule.3/Biu-Capsule-v33-win-x64-setup.exe)**（约 107 MiB） · [发布页、SHA256 校验及 FFmpeg 对应源码](https://github.com/ZWL1527GIT/biu-capsule/releases/tag/v1.16.0-biu-capsule.3) · [安装器验收记录](release/windows/VALIDATION-v33.md)

内置 FFmpeg 9.1 与 LAME 3.100，安装无需联网下载转码依赖；在线功能仍需网络。MP3 转码是有损的；安装包未签名。独立安装/卸载保留资料以及安装 payload 隔离 UI、FFmpeg 回归已验证。

[更新及验收说明](RELEASE-NOTES-v33.md)：新增独立本地歌单、音源关联、分 P 操作、队列和失效清理撤销、任务栏胶囊新版外观与展开面板；修复歌词缓存写入失败被误报为成功。Windows 源码回归 164 项通过、2 项条件跳过，缺 MP3 编码器的两项条件测试另行通过；隔离 EXE 使用合成数据的 11 项实包操作通过。真实任务栏物理点击、多屏与完整在线歌词/下载尚待验收。

**v33 已公开发布为测试版，正式稳定版仍待完整实机验收。** 旧 v31 下载保持不变。

## v31 · 历史 Windows x64 离线预发布

**[下载安装包](https://github.com/ZWL1527GIT/biu-capsule/releases/download/v1.16.0-biu-capsule.2/Biu-Capsule-v31-win-x64-setup.exe)**（约 107 MiB） · [发布页、校验文件及 FFmpeg 对应源码](https://github.com/ZWL1527GIT/biu-capsule/releases/tag/v1.16.0-biu-capsule.2) · [更新记录](RELEASE-NOTES-v31.md) · [Windows 验收记录](release/windows/VALIDATION-v31.md)

安装包内置 FFmpeg 9.1 与 LAME 3.100，无需联网安装转码依赖；在线功能仍需网络。MP3 320 kbps 是有损转换。安装包未数字签名，Windows 可能提示未知发布者。

- 新增歌曲管理、批量下载、配置备份及歌词加载修复。
- v31 源码测试 156 项通过、8 项条件跳过；离线安装、卸载保留资料、转码及本地 HTTP 下载队列已验证。
- 完整真实在线歌词、任务栏和多屏交互尚未完成本次安装器实机验收，因此为预发布测试版。仅提供 Windows x64 安装包。

## v23 历史源码预览

[查看 GitHub Release](https://github.com/ZWL1527GIT/biu-capsule/releases/tag/v1.16.0-biu-capsule.1-source) · [版本说明](RELEASE-NOTES-v23.md)

**v23 仅发布源码，没有安装包或便携包。** 本仓库的胶囊功能与上游 Biu 原版的安装包无关。

## 音乐胶囊

- **任务栏歌词**：在 Windows 11 主任务栏检测到的安全空位显示封面、当前歌词和播放进度；找不到安全空位就不显示。支持透明、半透明、纯色背景；文字可随系统任务栏明暗切换，也可手动选色。
- **浮动歌词胶囊**：在桌面上独立显示。文字、背景、透明度和鼠标穿透单独设置，不影响任务栏歌词。
- 入口：**设置 → 歌词胶囊**。在「任务栏歌词」区开启任务栏显示；设为「自定义」后可选任务栏文字颜色。

## v38 验收范围

- 源码39文件174通过、2条件跳过，隔离便携EXE19项通过；本地HTTP/转换9项通过。测试使用模拟资料，不迁移真实登录或歌单。
- 实际可见任务栏停靠、物理点击、多屏与真实在线服务仍待验，不承诺其他平台。安装器详细测试见 [VALIDATION-v38.md](release/windows/VALIDATION-v38.md)。

## 来源与许可

基于 [wood3n/biu 的提交 `7d49920`](https://github.com/wood3n/biu/tree/7d499206f6b19876c2f2fd2a84580b1cee683101)。保留上游的 [PolyForm Noncommercial License 1.0.0](LICENSE) 和版权声明。

Required Notice: Copyright (c) 2022–2025 wood3n
