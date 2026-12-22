# Biu 音乐胶囊

基于 [wood3n/biu](https://github.com/wood3n/biu) 的非官方二开，重点是 **Windows 11 主任务栏歌词**和**桌面浮动歌词胶囊**。与哔哩哔哩及上游项目均无官方关联。

## v23 源码预览

[查看 GitHub Release](https://github.com/ZWL1527GIT/biu-capsule/releases/tag/v1.16.0-biu-capsule.1-source) · [版本说明](RELEASE-NOTES-v23.md)

**这个版本只发布源码，没有安装包或便携包。** 本仓库的胶囊功能与上游 Biu 原版的安装包无关。

## 音乐胶囊

- **任务栏歌词**：在 Windows 11 主任务栏检测到的安全空位显示封面、当前歌词和播放进度；找不到安全空位就不显示。支持透明、半透明、纯色背景；文字可随系统任务栏明暗切换，也可手动选色。
- **浮动歌词胶囊**：在桌面上独立显示。文字、背景、透明度和鼠标穿透单独设置，不影响任务栏歌词。
- 入口：**设置 → 歌词胶囊**。在「任务栏歌词」区开启任务栏显示；设为「自定义」后可选任务栏文字颜色。

## 验收范围

- Windows 11 主任务栏：已验证歌词颜色实时生效、重启后保留、点击歌词后仍显示。未验证其他平台上的胶囊行为。
- 使用隔离测试包和本地测试音频。在线搜索和播放未在本次发布验收中测试。首轮全量检查的频谱用例超时，未计入定向复测。

## 来源与许可

基于 [wood3n/biu 的提交 `7d49920`](https://github.com/wood3n/biu/tree/7d499206f6b19876c2f2fd2a84580b1cee683101)。保留上游的 [PolyForm Noncommercial License 1.0.0](LICENSE) 和版权声明。

Required Notice: Copyright (c) 2022–2025 wood3n
