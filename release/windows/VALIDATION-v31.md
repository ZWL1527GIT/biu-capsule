# v31 Windows 离线安装器验收（2026-12-23）

安装器：`Biu-Capsule-v31-win-x64-setup.exe`，112137441 bytes，SHA256 `40af21bfe5e9139d5d2e1b22bd0c7c130f0ff7641d6240f439c710820ee4daf7`。未代码签名（NotSigned），Windows 可能提示未知发布者。

## 已实际验证

- Windows 11 x64，独立 QA 目录静默安装退出 0，EXE 存在，安装后 app.asar 与打包输入哈希相同。
- 包内自建 FFmpeg SHA256 `be82213097b250d0cd39af1cc1ea2c1b3ea999a25c2b7a2012aa04be97dc3c30`，附 LGPL/LAME/LLVM runtime 声明。
- AAC、FLAC 转码 MP3 经 ffprobe 确认为 320000 bit/s；视频/音频合并及原格式复制通过。
- 真实应用 production converter 与本地 HTTP 下载队列：9 通过、2 条件跳过，包含失败恢复不重复下载和不覆盖已有输出。
- 静默卸载退出 0，程序文件删除，独立用户数据测试标记保留。只清理本次测试标记，原版 Biu、v31 测试包和用户歌单未改变。

## 未验证与分发约束

- 完整真实在线音乐、歌词、任务栏/多屏交互尚未通过本次安装器 UI 验收，不能将源码 156 项测试视为以上全部通过。
- 仅 Windows x64，不提供或宣称 macOS/Linux/ARM64 验收。
- 必须同时提供完整对应源码资产 `biu-ffmpeg-9.1-lame-3.100-corresponding-source.tar.gz`，SHA256 `e3c3f06ea15130163f85ae0a0229b0583ee4c34e20dce7f466643eaac79a4fbe`。
- 安装无需下载 FFmpeg。编译用 NSIS 不属于安装运行时依赖。
- 发布状态以 GitHub Releases 的实际资产为准；本文记录本地验证，不冒充远端已上传。
