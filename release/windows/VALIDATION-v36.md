# v36 本地测试包验收（2026-12-30）
- 入口：biu-melos-20261230-validation-v36\Biu-Test\Biu-Melos-Test.exe；请保留完整 Biu-Test 文件夹。
- 最新源码相较 v35 改动文件数：19，详见 changes-since-v35.json。
- 独立快照编译成功；37 文件，164 测试通过、2 条件跳过；项目类型检查使用 skipLibCheck。
- 实际独立 EXE 15 项通过，涵盖歌单/清理撤销/准确分P勾选/单击播放/歌词偏移/胶囊皮肤和动效持久化；未验证物理任务栏点击、多屏、在线歌曲服务，隐藏显示面不支持截图。
- 修复搬迁导致的4600个失效依赖 junction，记录在 junction-repairs.json；不改 lockfile 或业务源码。
- ASAR SHA256：C68531EC3DA58D9BDF10C8312896C360F97E33AFA79A71A2A7B0FD8865547C79
- 仅本地便携测试包，未制作安装器、未发布或推送 Git。使用独立 Test-Profile-v36，不导入真实数据，不覆盖 v35。
- 保留 v35 的依赖与第三方 notices；FFmpeg/LAME 为此前自建 LGPL 版本。
- 包内 FFmpeg 本地 HTTP/转换专项：9 通过，2 个旧编码器条件测试跳过。类型检查 --skipLibCheck 退出0。
