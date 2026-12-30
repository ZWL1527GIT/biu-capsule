# v37 本地便携测试包验收（2026-12-30）
- 入口：biu-melos-20261230-validation-v37\Biu-Test\Biu-Melos-Test.exe，保留完整 Biu-Test 文件夹。
- 最新源码相较 v36 有 11 个业务文件调整，集中在设置页、快捷键输入、颜色、代理、系统及胶囊面板；未修改业务源码。
- 独立编译成功；项目类型检查 --skipLibCheck 通过；37 测试文件 164 通过、2 旧编码器条件跳过（初轮未指定完整 FFmpeg 为158通过/8跳过）。包含包内 FFmpeg 本地 HTTP/转换9项通过。
- 实际 EXE 隔离 QA 15 项通过，renderer errors 为空；物理任务栏点击、多屏、在线服务及全部新设置视觉效果未完整验收。
- ASAR SHA256：E10ABBDDEFCBC179FDED500B6737A2D32DA4F43F6A475A159277F415DCFFCCB3
- 独立 Test-Profile-v37，不迁移真实资料，未发布 GitHub，非 NSIS 安装器；保留 LGPL FFmpeg 与第三方 notices。构建仅依赖源码和 v36，不依赖 v31。