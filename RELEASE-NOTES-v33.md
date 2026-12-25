# v33 源码更新与本地验证说明（2026-12-25）

本次源代码及独立 Windows x64 完整离线安装器已在 [v1.16.0-biu-capsule.3](https://github.com/ZWL1527GIT/biu-capsule/releases/tag/v1.16.0-biu-capsule.3) 公开预发布；[下载安装包](https://github.com/ZWL1527GIT/biu-capsule/releases/download/v1.16.0-biu-capsule.3/Biu-Capsule-v33-win-x64-setup.exe)。发布标签精确指向提交 `20378f06964014578ddce0528461ce9ac396f7b8`，三个附件的远端 SHA256 和大小均已核对。v33 本地测试包独立配置、禁用上游自动更新、不覆盖原版或旧测试包。

## 更新范围

- 本地独立歌单、按准确 BVID/CID/SID 手动关联本机音源、歌单/队列分 P 选择及单曲操作、队列搜索与撤销。
- 失效检查的分集核对、暂停/继续和重试、清理保护及撤销。保留正在播放项和未知状态，手工确认后只移除明确失效且可清理的条目。
- 任务栏胶囊布局与视觉预设、长歌词、封面配色、展开面板、宽度及配置备份；保留原生安全空位限制、Biu-only、浮动与任务栏独立。
- 播放请求竞态保护、保留原队列、分 P 批量操作、收藏反馈及下载队列状态优化。
- 修复 `electron/ipc/store.ts` 歌词缓存写入异常被吞掉，导致前端可能提示保存成功的实际 Bug：仅歌词缓存写入失败时抛出安全错误。补齐 `tests/lyrics-store-ipc.test.ts` 实际 IPC handler 回归，并更新旧清理/歌词偏移/歌单往返测试的有效 BVID、Router 和真实 store 合并语义，不删除业务安全断言。

## 实际验证结果

- 独立 Windows 源码快照编译 Electron main、preload、renderer 成功；完整 FFmpeg 条件下 37/37 测试文件：**164 通过、0 失败、2 条件跳过**。跳过专为旧缺 MP3 编码器场景；另使用旧编码器模式运行该套件，3 通过、8 条件跳过，两项旧编码器测试通过。
- v33 独立真实 Windows EXE 使用合成媒体和 mock 网络数据进行 11 项操作验收，**11/11 通过**：
  1. 当前队列保存为独立 IndexedDB 本地歌单。
  2. 刷新后歌单持久化。
  3. 删除歌单不改队列。
  4. 撤销删除歌单。
  5. 检查后仅清除可移除明确失效项，保留正在播放及未知项。
  6. 撤销队列清理。
  7. 勾选分 P 的 P2 播放准确 CID，保留原队列 5 首。
  8. 单击 P1 切换播放。
  9. 实际桌面歌词偏移 200→300ms，其他分集 500ms 偏移保留。
  10. 跨窗口切 P2 显示 500ms 偏移。
  11. 浮动歌词原生窗口打开，初始位置稳定。
- 未发现 renderer 崩溃。源快照与本机最终修复文件逐文件核对一致。
- 本机便携测试包 ASAR SHA256 `0f5a43f2eb71559fe032dce26a08e5188e8c5f0da00a73d91034633adaa16f42`；EXE runtime SHA256 `a2efeac946d271c7a8a4bc3bb508a448ada8529a5ba7e61a83fea02859ab76c0`。这些校验值仅用于本机测试产物，不是公开安装器校验值。

## 尚待验证

真实系统任务栏嵌入、实体点击及展开/收起、不同 DPI 和多屏、实际有权使用的在线歌曲及歌词/下载完整实机验收尚未完成；不得仅依据合成数据与隐藏窗口测试宣称全部通过。全新电脑独立纯编译与正式发布打包流程仍待验收。

## 来源与后续维护

[第三方来源与许可说明](THIRD-PARTY.md) 区分 Biu 上游、Melos 设计参考、实际软件组件、自建 FFmpeg/LAME、外部服务及审计范围。保留原许可及版权。另见 [二开变更日志](CHANGELOG-CAPSULE.md)、[交接说明](HANDOFF-CAPSULE.md) 和 [Windows 构建说明](release/windows/README.md)。源码更新不意味着公开安装器升级。

## v33 正式离线安装器准备与验证

安装器 112214364 bytes，SHA256 `a6c0d99e4e75f745f8aeb3a29c20dba9e537149dc6ebcc63554bb34cdcc1e1a4`，未签名；同源 FFmpeg 内置。实际静默安装/卸载保留资料及隔离安装 payload 11 项 UI 操作、安装目录 FFmpeg 本地回归已验证，正式 AppData 未启动/读取。详见 [Windows 安装器验收](release/windows/VALIDATION-v33.md)。
