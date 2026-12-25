# v33 Windows 离线安装器验收（2026-12-25）

- 业务源码：[e252e26](https://github.com/ZWL1527GIT/biu-capsule/commit/e252e26a8198cc824040654b34d84f1b515eca49)；Electron main/preload、全部 15 个 renderer 文件和已通过 v33 回归的编译输出逐字一致。正式发行入口独立，未纳入 QA 命令或网络拦截；包装过程未修改业务代码。
- 安装器：`Biu-Capsule-v33-win-x64-setup.exe`，112214364 bytes，SHA256 `a6c0d99e4e75f745f8aeb3a29c20dba9e537149dc6ebcc63554bb34cdcc1e1a4`。
- 正式 app.asar SHA256 `bf650ee237c7f46f57aee979aabde9740a23b1aea39fe98309f55b3ab92215c6`。
- 对应源归档 `biu-ffmpeg-9.1-lame-3.100-corresponding-source.tar.gz`，14137198 bytes，SHA256 `e3c3f06ea15130163f85ae0a0229b0583ee4c34e20dce7f466643eaac79a4fbe`；同 v31 对应源码，独立核验。
- `SHA256SUMS.txt` 220 bytes，SHA256 `0c3b5a72d0dd33b683f7ff3ccbba42f0af8b15c05e30660f18392b8f34d64fd4`。
- Authenticode：NotSigned。Windows 可能提示未知发布者。

## 实际验证

- NSIS 官方工具归档 SHA512 与 electron-builder 26.3.3 内置值一致；在独立目录离线构建成功，未修改 OS 代理。
- Windows 静默安装退出 0；安装目录 ASAR、自建 ffmpeg/ffprobe、托盘图标、THIRD-PARTY、Electron/Chromium notices 七项哈希与发布 staging 一致；保留组件原始 LICENSE/NOTICE、3 份 renderer 生成许可和 FFmpeg/LAME/LLVM 声明。
- 实际安装 payload 复制至独立 QA 目录，仅用隔离 QA 启动壳执行，11 项实际应用操作再次全部通过。验证的是已安装业务 payload，不等同于在用户正式 AppData 中启动完整应用；实际生产入口没有测试钩子。
- 使用实际安装目录的 FFmpeg 执行转码与本地 HTTP 下载队列回归：9 通过、2 条件跳过。MP3 是有损格式。
- 静默卸载退出 0；临时安装程序文件及注册项移除，QA 资料 marker 保留；正式 AppData 在验证前后均未创建。原版、旧测试包与用户歌单未修改。

## 未验证

- 真实生产 AppData 的启动/升级路径、系统任务栏嵌入及实体点击/展开/关闭、在线歌曲/歌词/下载、多屏完整交互尚未完成实机验收。没有把复制出的隔离 QA 验收冒充正式用户配置启动。
- 仅 Windows x64，安装器未数字签名。已公开为 [v33 预发布测试版](https://github.com/ZWL1527GIT/biu-capsule/releases/tag/v1.16.0-biu-capsule.3)。
- 源码测试 164 通过、2 条件跳过且另测旧编码器场景，详见 [RELEASE-NOTES-v33.md](../../RELEASE-NOTES-v33.md)；不得把源码回归当全部实机 UI 通过。

## 公开发布核验

2026-12-25 17:44（UTC+8）[v1.16.0-biu-capsule.3](https://github.com/ZWL1527GIT/biu-capsule/releases/tag/v1.16.0-biu-capsule.3) 发布为未签名预发布，tag 指向 `20378f06964014578ddce0528461ce9ac396f7b8`。上述安装器、FFmpeg 对应源码及 SHA256SUMS 三个附件的实际 GitHub digest 和大小均与本地记录一致，旧 v31 未修改。
