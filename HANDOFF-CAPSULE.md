# Biu Capsule 维护交接说明

更新日期：2026-12-25（UTC+8）。本文件与 [二开更新日志](CHANGELOG-CAPSULE.md) 配套：更换电脑、开发人员或 AI 工具后，从这里恢复，不依赖聊天历史或旧电脑的绝对路径。

## 1. 项目定位和当前基线

- 二开仓库：<https://github.com/ZWL1527GIT/biu-capsule>；默认分支 `main`。
- 原版：[wood3n/biu](https://github.com/wood3n/biu)，基础提交 `7d499206f6b19876c2f2fd2a84580b1cee683101`。上游 `CHANGELOG.md` 和 PolyForm Noncommercial License 1.0.0、版权声明保持原样。
- Electron 38.6.0、React 19、TypeScript、Rsbuild、Zustand。Windows 原生开发，当前公开安装器只支持 Windows x64。
- [Melos V2.0.13](https://github.com/Yourkaikai/Melos/tree/V2.0.13)（`863d1ed212b1e9885f7812306c4ce0024adc4a53`）用作功能及样式参考。只适配 Biu 自身播放；不要恢复外部播放器 GSMTC 控制或 Explorer 注入，也不要声称完整移植所有 Melos 功能。引用或新增第三方代码前核实许可证兼容性，不随意改变现有许可。
- 当前公开预发布 [v1.16.0-biu-capsule.2](https://github.com/ZWL1527GIT/biu-capsule/releases/tag/v1.16.0-biu-capsule.2)，即 v31 安装器；源码提交 `34c3e71d8652c2ec5f5d3d41a21b8265ebbaa6fe`。后续仅文档的提交不等于安装包更新。
- 历史版本 v23 仅源码：[v1.16.0-biu-capsule.1-source](https://github.com/ZWL1527GIT/biu-capsule/releases/tag/v1.16.0-biu-capsule.1-source)。内部 v12–v31 多为独立测试包，不等于 GitHub tag。
- [v31 更新说明](RELEASE-NOTES-v31.md)、[安装器验证](release/windows/VALIDATION-v31.md)；README 只列实际实现和验收范围，避免直接照搬上游跨平台说明。

## 2. 换电脑接手

先使用新目录克隆二开仓库。不要覆盖旧的工作区、用户安装、测试包及用户档案。之前在旧电脑开发的工作树可能仍保留未提交改动；如果其 Git HEAD 指向上游版本，不代表工作树没有二开，更不要执行强制重置、清理或覆盖。应先核对差异，并将属于本项目的改动有选择地合并到二开分支。

```powershell
git clone https://github.com/ZWL1527GIT/biu-capsule.git
cd biu-capsule
git remote -v
git status
git log -5 --oneline
git switch -c fix/your-task
```

按 package.json 声明优先使用 Node 22.17.1、pnpm 10.24.0，实际版本和锁文件以当前提交为准。Windows 原生 PowerShell/Git for Windows 即可，无需 WSL。

```powershell
node --version
pnpm --version
pnpm install --frozen-lockfile
pnpm exec vitest run
```

开发用 `pnpm dev`，启动前必须确认独立测试配置/目录，避免沿用原版 Biu 用户资料。上述命令不意味着全新电脑已验收。

**构建注意：当前 `pnpm build` 不是纯源码编译。** 它会通过 [`pluginElectron`](plugins/rsbuild-plugin-electron.ts) 的 `onAfterBuild` 调用[原版 Biu 打包器](plugins/electron-build.ts)，使用上游应用 ID、名称、卸载删除 AppData 的设置和按标签发布至上游仓库的配置。不能将其产物用于 Capsule 安装验收；日志捕获打包异常后不重新抛出，退出码 0 也不证明安装器成功生成。正式离线打包仅按 [Capsule Windows 构建说明](release/windows/README.md)。纯编译命令尚待独立实现及干净 Windows clone 验证。禁止盲跑 `pnpm release`、`release:beta`、`release:alpha`（历史脚本包含版本、标签、远程推送操作）。项目旧 homepage、bugs、发布脚本或自动更新字段可能仍指向上游，正式分发前逐项审查。

## 3. 源码导航

从当前调用链定位，不依赖旧行号。以下列出已核实的关键路径：

| 模块 | 入口/主要文件 | 维护重点 |
|---|---|---|
| React 业务 UI | `src/` | 组件、状态、选择/播放交互 |
| 主进程、IPC、窗口 | `electron/` | 独立窗口、安全 IPC、持久化 |
| 类型/共享定义 | `shared/` | 变更需同步主进程及前端 |
| 歌词 | `src/components/lyrics/get-lyrics.ts`、`src/components/lyrics/index.tsx`、`src/components/current-lyric/index.tsx` | 有效缓存、准确 CID、错误状态、重试、切歌竞态 |
| 发现/推荐 | `src/components/discover-panel/index.tsx` | 请求竞态、单击播放、勾选及批量动作 |
| 左侧队列 | `src/components/playlist-panel/index.tsx` | 全选、勾选播放/下载/删除、队列数据一致性 |
| 下载 | `electron/ipc/download/` 下的 `download-core.ts`、`download-queue.ts`、`ffmpeg-processor.ts` | 检查点、暂停/恢复/失败重试、格式固化、成品保护 |
| 胶囊/窗口 | `electron/mini-player.ts`、`electron/ipc/window.ts` 及其调用链 | 浮动与任务栏窗口、主题、重启恢复、点击 |
| 测试 | `tests/`、`vitest.config.ts` | Vitest/jsdom，初始化 `tests/setup.ts`；@ 映射 src，@shared 映射 shared |
| 独立发行 | `release/windows/` | release-entry、electron-builder 配置、许可与验证 |

## 4. 当前功能约束与验收清单

每次改动前明确影响范围，变更后至少复测受影响项和关联旧功能。优先使用离线合成 fixture 或有权使用的本地材料；实际在线测试应选有权使用的资源。不得把“源码测试通过”写成“实际公开安装器全部通过”。

| 保留能力 | 验收标准 |
|---|---|
| 主播放/搜索/推荐 | 封面或标题单击播放，进度条可点击跳转并显示左右时间；搜索列表/卡片、推荐和左队列都能逐项勾选、全选及批量操作，不误触播放；切换关键词/分类使旧选择和请求失效 |
| 任务栏歌词 | 只适配 Biu，Win11 主任务栏安全空位显示，不遮挡系统按钮；无法确认安全区域就隐藏；点击歌词不消失、不抢焦点、不跳出无关窗口；颜色跟随系统或自定义、重启恢复；测试不同 DPI/主题/任务栏布局 |
| 浮动胶囊 | 与任务栏独立；歌词为重点、歌名较小；支持材质/透明度/文字背景颜色/字号/宽度/穿透等显示设置；避免遮挡输入框；隐藏与位置变化不跳动；实际桌面效果单独验收 |
| 歌单导入导出 | v2 JSON 保留公开元数据、准确 BVID/CID/SID、分 P 名称等；兼容 v1、去重与补齐；不猜第一 P、不打断正在播放，不覆盖有效标识或媒体缓存、不导出凭据/真实媒体 URL/本机绝对路径 |
| 歌曲失效清理 | 手动检查，明确 -404 才允许确认清理，正在播放与网络、权限等未知情况保留；清理前核验队列与条目版本；日期汇总可查看；不删除本地音乐、不写远程收藏 |
| 下载 | 批量选择真实分集；任务创建时固定格式；失败/暂停/恢复不重复排队，安全检查点匹配才复用中间文件，不覆盖成品；过滤及定位文件清晰；MP3 320 kbps 是有损 |
| 配置备份 | v1/v2 兼容，显示偏好白名单、预览确认；不导出登录、代理凭据及私有路径；颜色/材质/字号等实际生效并重启保存 |
| 歌词加载 | 缓存必须有有效定时歌词，不能因无效文本、仅翻译、缓存异常阻止正确 BVID/CID 字幕回退；网络错误与确实无字幕区分，提供重试；切歌取消旧请求；不猜测同名配词 |
| 本地音乐 | 独立本地添加、重复筛查、主动内容核验，不擅自删除文件。网络资源失效与已保存本地文件的关联尚未完成 |
| 安装、升级 | 独立 AppData、配置、测试安装/卸载保留数据，绝不覆盖原 Biu 和用户资料；真实安装后启动、窗口及歌词另行回归；旧包不因文档更新而变更 |

历史 UI 风格优化见 [二开更新日志](CHANGELOG-CAPSULE.md)。对于用户感知的视觉问题，需真实 Windows 窗口或明确标记的隔离测试验证，不能只以 DOM、CSS 或隐藏窗口就声称像素级复刻。

## 5. 安装包与分发

安装器：[Biu-Capsule-v31-win-x64-setup.exe](https://github.com/ZWL1527GIT/biu-capsule/releases/download/v1.16.0-biu-capsule.2/Biu-Capsule-v31-win-x64-setup.exe)。项目名 `Biu Capsule`，appId `io.github.zwl1527git.biu-capsule`；发行入口在主程序加载前隔离 userData/sessionData 到系统 AppData 下独立目录，禁止上游自动更新。卸载保留用户资料。

详见 [Windows 构建说明](release/windows/README.md)：

- 历史 `tests/package-local.ps1` 依赖同级历史测试目录、运行文件及 asar 工具，不是跨电脑独立打包入口；其中 Gyan FFmpeg 文案不适用于当前公开的自建 LGPL 发行工具。不要把该脚本原样当公开安装器流程，也不要创建假目录绕过缺失依赖。
- 先获得可验证的业务 build、Electron x64 运行目录、独立 app/预打包 win-unpacked、正确的自建 FFmpeg 及构建工具；再按发行配置构建：

```powershell
electron-builder --prepackaged win-unpacked --win nsis --x64 --publish never --config electron-builder.json
```

- 自建 FFmpeg 9.1 + LAME 3.100 Windows x64，FFmpeg LGPL 2.1+，明确验证对应二进制及源码 SHA256；对应源码归档、许可证、实际构建配置与校验文件随发行提供。历史 Gyan 构建不混入发行包；不承诺位级可复现。
- 公开安装器未数字签名，Windows 可能显示未知发布者。安装无需联网下载 FFmpeg，但在线音乐服务仍需网络。
- 打包前检查任何用户档案、歌单、账户/代理凭据、缓存、日志、测试 profile、本机私有路径都不进入仓库或安装器。
- 发布前使用独立 QA 路径检查真实安装、启动、核心 UI、卸载、资料保留；先在明确范围的测试包验收，发布资产及校验文件逐个读回确认。仅在用户明确需要测试包或发布时打包，不每次优化都重新打包。

## 6. 已知验证状态与下一步

- 已发布 v31 源码的历史回归：36 个文件、156 项通过、8 条件跳过；全项目严格 TypeScript 有第三方声明问题，未宣称通过。
- Windows 安装器：静默安装/卸载保留资料、ASAR 一致、AAC/FLAC→MP3 320 kbps、合并及原格式复制通过；实际本地 HTTP 下载队列和生产转换器 9 项通过、2 条件跳过。具体 SHA256 与测试范围见 [VALIDATION-v31.md](release/windows/VALIDATION-v31.md)。
- 2026-12-25 本次仅文档整理，未重跑程序测试或重建安装包。

按优先级接续：

- **P0：实际 v31 安装器 UI 回归。** 完整真实在线歌词、任务栏点击/配色/重启、多屏仍未完成。历史隔离歌词 QA 提前退出，检查真实 userData 初始化顺序、单实例锁、启动日志、实际窗口；使用隔离 profile，不动原版和已使用的数据。
- **P1：新机器可构建/打包。** 提供不触发上游打包钩子的纯编译入口，仍生成 Electron main/preload 与 renderer bundle；验证干净 Windows clone 的锁定依赖安装、Vitest、编译产物、无新增安装器及失败退出码。随后去掉历史同级目录的隐式依赖，记录锁定工具版本、下载校验、独立构建入口与完整对应源码，修复全项目严格 TypeScript 的第三方声明问题。实际执行干净 clone 后编译/回归/安装再结项。
- **P1：既有功能不丢失。** 所有三处勾选播放/下载、单击播放、歌单多 P 往返、配置备份及失效记录均纳入统一实包清单。
- **P2：B 站默认收藏夹。** 尚待明确是云端收藏夹还是 Biu 本地分组；未确认前不改变云端行为。
- **P2：失效链接与本地文件关联。** 设计显式绑定/切换播放来源，确认身份不按同名自动假设。保留条目及本地文件，清理失效时不丢本地备份。
- **P2：可选歌词缓存迁移。** 歌单 v2 不包含用户以前手工匹配的歌词缓存；输入歌单后无歌词可能是数据缺失而非软件 Bug。只有用户明确要求迁移才读取必要键；先修软件加载错误，不一概要求重新导入数据。

## 7. 每次维护的交接规范

- 开工：读取本文件及 [CHANGELOG-CAPSULE.md](CHANGELOG-CAPSULE.md)，确认当前 Git 分支/工作树、用户需求、已有功能、已知问题和验收边界。
- 修改：小范围、可回滚，原版、历史安装包、用户数据保持不动。记录需求/复现步骤、实际修改的文件及原因、数据兼容性、测试结果；保持已有功能不退化。
- 完成：将本轮实际变化追加至二开日志的 Unreleased，更新此文件的待办及验收状态。记录失败、跳过和未验证项，不删除旧历史。
- 发布：准确 Git commit/tag，验证安装包哈希及对应第三方源码、发布说明、README 一致；确保下一位维护者能从仓库接续工作。文档与代码同步，不为凑版本擅自推送上游。
- 每次提交建议附简要的验证说明，可引用二开日志对应条目。数据和密码只通过本地受控方式管理，不进 Git。

```markdown
### YYYY-MM-DD / vXX（或 Unreleased）
- 需求/问题：
- 实际修改及主要文件：
- 原因和兼容性：
- 验证命令与通过/失败/跳过：
- 实包/真实 UI 验收：
- Git commit / tag / 安装包 SHA256（若有）：
- 未验证 / 待办 / 回退方法：
```
