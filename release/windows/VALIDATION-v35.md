# v35 本地独立测试包验收（2026-12-29 UTC+8）

## 使用入口
- `biu-melos-20261229-validation-v35\Biu-Test\Biu-Melos-Test.exe`
- 保留完整 Biu-Test 文件夹，不能只复制 EXE。此为便携测试目录，不是 NSIS 安装器，不替换正式版，不上传 Git。
- 普通双击使用全新 `Biu-Test/Test-Profile-v35`。没有迁移旧歌单、登录凭据或真实音乐。自动更新禁用。
- 自动测试另用 `QA-Profile-<pid>`，已归档到同级 `qa-profiles`，不会出现在普通启动的歌单中。

## 代码基线及本轮动作
- 10:17 左右从本机最新工作树固定544文件快照；Git HEAD仍为上游7d49920，累计二开尚有大量未提交内容。与v33构建快照相比，src/electron/shared/plugins共有60个新增或变更文件。
- 涵盖当前任务栏五皮肤、三档动效、五行圆柱/光场歌词、面板定位/进度与倍速同步、导入分批/草稿恢复/待确认分集等工作树更新。这里只表示已编入，不将未测功能声称全量验收。
- 本轮没有改业务逻辑。修正三份旧测试的接口适配：歌词组件新的getPlayItem选择器、歌词加载封装改为mock服务并走真实loadLyricLines、专注模式关闭按钮用aria-label定位。原断言保留。同步前校验原文件SHA，未覆盖并发编辑。
- 另有会话曾更新/移除v34产物；本包不依赖v34，快照后业务源码哈希复核无漂移。不执行pull/reset/commit/push。

## 构建与验证结果
- 使用Windows Node24.22.3及项目现有依赖。package.json建议Node22.17.1；本轮未安装/更新依赖，pnpm不在当前PATH，直接调用本地工具入口。Electron38.6.0，Rsbuild1.7.2，Vitest4.0.16。
- 安全入口 `node node_modules/@rsbuild/core/bin/rsbuild.js build --config plugins/rsbuild-compile.config.ts` 成功；未运行带历史清理/发布钩子的pnpm build/release。
- 首轮源码146通过/18失败/2条件跳过；18失败来自上述旧mock/定位。修复测试后全量37文件、164通过、0失败、2条件跳过。
- 2跳过为完整FFmpeg下不适用的旧缺MP3编码器场景；另用原始旧编码器跑3通过/8条件跳过，两个防护场景均覆盖。
- 最终包内自建LGPL FFmpeg直接执行本地HTTP/真实编码转换：9通过/2条件跳过；不覆盖成品、失败恢复等通过。MP3仍为有损。
- 原生tsc --noEmit未通过：第三方声明冲突涉及Electron/@types-node、React/组件库/Rspack等，完整日志types.log保留。`--noEmit --skipLibCheck`项目源码检查通过；不能称严格全量类型检查通过。
- 最终交付目录EXE自动实测15项通过，退出0，QA-Profile-24092，无renderer崩溃、stderr为空：歌单创建/刷新持久化/删除/撤销；明确失效清理保护当前和未知项/队列撤销；准确P2勾选播放保留队列/P1单击；歌词偏移真实IPC保存并保留另一曲/跨窗切歌；浮动窗口创建且初始位置稳定；五种皮肤/三档动效可选择；长句面板预览；皮肤和动效重载保持。
- 中途隐藏截图不可用导致一次QA脚本终止，后改为记录视觉限制并继续验收；另修复本轮打包脚本过滤误漏resources.pak，补齐后逐项比对所有Electron根运行时哈希，并重新跑最终15项全部通过。不是产品业务修复。

## 尚未验证
- 当前显示表面不可供隐藏窗口截图，未完成实体视觉审美验收。真实Win11任务栏停靠/鼠标实体点击/展开收起、多屏、前台输入框遮挡、系统缩放全部交互仍需用户实测。
- 在线搜索/字幕/歌曲下载未测试；无登录、无抓取受版权保护音乐。全部QA采用虚构BVID、本地合成静音WAV和模拟接口。
- 新增分批导入暂停恢复/断电恢复、真实大歌单草稿、完整文件迁移等未逐场景实包验收。旧100分P导入回归通过不等于覆盖全部新恢复场景。
- 尚未做新NSIS安装/卸载测试；本次用户请求的本地测试包未公开发布、未签名。

## 来源与可追溯材料
- 基于wood3n/biu，许可证保持PolyForm Noncommercial1.0.0。Melos V2.0.13是样式/交互参考，不能宣称完整逐行移植，范围见项目THIRD-PARTY.md。
- Electron运行时和自建FFmpeg9.1/LAME3.100复用v33已验证构件；保留340个依赖LICENSE/NOTICE、Electron/Chromium和FFmpeg/LAME/LLVM声明。本轮没有新增第三方依赖或素材。
- ASAR SHA256 `1202F241022D1A8AFF9020831047F4B9D2218B0BDC43255ECD0453C0B6DA313F`
- EXE SHA256 `A2EFEAC946D271C7A8A4BC3BB508A448ADA8529A5BA7E61A83FEA02859AB76C0`（Electron宿主，业务版本以ASAR为准）
- FFmpeg SHA256 `BE82213097B250D0CD39AF1CC1EA2C1B3EA999A25C2B7A2012AA04BE97DC3C30`
- 本目录保存snapshot-manifest.json、validated-source-manifest.json、changes-since-v33.json、source-results-final.json、SHA256SUMS.json、qa-entry-v35.mjs、全部源码/类型/构建/FFmpeg/EXE日志及隔离QA档案。