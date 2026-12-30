import React from "react";
import { Controller } from "react-hook-form";
import type { Control, UseFormSetValue } from "react-hook-form";

import {
  Button,
  Form,
  Input,
  Radio,
  RadioGroup,
  Select,
  SelectItem,
  Slider,
  Switch,
  Tab,
  Tabs,
} from "@heroui/react";
import {
  RiArrowRightLongLine,
  RiComputerLine,
  RiFileListLine,
  RiLayoutGridFill,
  RiListView,
  RiMoonLine,
  RiSunLine,
} from "@remixicon/react";

import FontSelect from "@/components/font-select";
import UpdateCheckButton from "@/components/update-check-button";

import ColorSettings from "./color-settings";
import ImportExport from "./export-import";

type SystemSettingsTabProps = {
  appVersion: string;
  audioQuality: AudioQuality;
  control: Control<AppSettings>;
  isUpdateAvailable: boolean;
  latestVersion?: string;
  setValue: UseFormSetValue<AppSettings>;
};

export const SystemSettingsTab = ({
  appVersion,
  audioQuality,
  control,
  isUpdateAvailable,
  latestVersion,
  setValue,
}: SystemSettingsTabProps) => {
  return (
    <Form className="settings-sections settings-system">
      <section className="settings-panel" aria-label="外观设置">
        <h2>外观</h2>
        {/* 显示模式 */}
        <div className="settings-row flex w-full items-center justify-between">
          <div className="mr-6 space-y-1">
            <div className="text-medium font-medium">数据显示样式</div>
            <div className="text-sm text-zinc-500">选择媒体内容的显示样式</div>
          </div>
          <Controller
            control={control}
            name="displayMode"
            render={({ field }) => (
              <Tabs
                aria-label="数据展示"
                classNames={{
                  cursor: "rounded-medium",
                }}
                selectedKey={field.value}
                onSelectionChange={key => field.onChange(key)}
              >
                <Tab
                  key="list"
                  title={
                    <div className="flex items-center space-x-2">
                      <RiListView size={18} />
                      <span>列表</span>
                    </div>
                  }
                />
                <Tab
                  key="card"
                  title={
                    <div className="flex items-center space-x-2">
                      <RiLayoutGridFill size={18} />
                      <span>网格</span>
                    </div>
                  }
                />
                <Tab
                  key="compact"
                  title={
                    <div className="flex items-center space-x-2">
                      <RiFileListLine size={18} />
                      <span>紧凑</span>
                    </div>
                  }
                />
              </Tabs>
            )}
          />
        </div>
        {/* 主题模式 */}
        <div className="settings-row flex w-full items-center justify-between">
          <div className="mr-6 space-y-1">
            <div className="text-medium font-medium">主题</div>
            <div className="text-sm text-zinc-500">选择浅色或深色主题</div>
          </div>

          <Controller
            control={control}
            name="themeMode"
            render={({ field }) => (
              <Tabs
                aria-label="主题切换"
                classNames={{
                  cursor: "rounded-medium",
                }}
                selectedKey={field.value}
                onSelectionChange={key => field.onChange(key)}
              >
                <Tab
                  key="system"
                  title={
                    <div className="flex items-center space-x-2">
                      <RiComputerLine size={18} />
                      <span>跟随系统</span>
                    </div>
                  }
                />
                <Tab
                  key="light"
                  title={
                    <div className="flex items-center space-x-2">
                      <RiSunLine size={18} />
                      <span>浅色</span>
                    </div>
                  }
                />
                <Tab
                  key="dark"
                  title={
                    <div className="flex items-center space-x-2">
                      <RiMoonLine size={18} />
                      <span>深色</span>
                    </div>
                  }
                />
              </Tabs>
            )}
          />
        </div>
        {/* color 自定义 */}
        <div className="settings-row flex w-full items-center justify-between">
          <div className="mr-6 space-y-1">
            <div className="text-medium font-medium">界面配色</div>
            <div className="text-sm text-zinc-500">自定义背景颜色和主色</div>
          </div>
          <ColorSettings control={control} />
        </div>
        {/* 字体选择 */}
        <div className="settings-row flex w-full items-center justify-between">
          <div className="mr-6 space-y-1">
            <div className="text-medium font-medium">字体</div>
            <div className="text-sm text-zinc-500">选择界面显示的字体</div>
          </div>
          <div className="w-[180px]">
            <Controller
              control={control}
              name="fontFamily"
              render={({ field }) => <FontSelect value={field.value} onChange={field.onChange} popoverClassName="settings-popover" />}
            />
          </div>
        </div>

        {/* 页面切换动画 FIXME:暂时移除，该功能会导致页面切换时重复渲染，数据请求double */}
        {/* <div className="settings-row flex w-full items-center justify-between">
          <div className="mr-6 space-y-1">
            <div className="text-medium font-medium">页面切换动画</div>
            <div className="text-sm text-zinc-500">选择页面切换时的过渡效果</div>
          </div>
          <div className="w-[180px]">
            <Controller
              control={control}
              name="pageTransition"
              render={({ field }) => (
                <Select
                  aria-label="页面切换动画"
                  selectedKeys={field.value ? new Set([field.value]) : new Set()}
                  onSelectionChange={keys => {
                    const value = Array.from(keys)[0] as PageTransition;
                    field.onChange(value);
                  }}
                >
                  <SelectItem key="none">无动画</SelectItem>
                  <SelectItem key="fade">淡入淡出</SelectItem>
                  <SelectItem key="slide">滑动</SelectItem>
                  <SelectItem key="scale">缩放</SelectItem>
                  <SelectItem key="slideUp">上浮</SelectItem>
                </Select>
              )}
            />
          </div>
        </div> */}
        {/* 全局圆角设置 */}
        <div className="settings-row flex w-full items-center justify-between">
          <div className="mr-6 space-y-1">
            <div className="text-medium font-medium">圆角</div>
            <div className="text-sm text-zinc-500">调整界面控件的圆角大小</div>
          </div>
          <div className="w-[360px]">
            <Controller
              control={control}
              name="borderRadius"
              render={({ field }) => (
                <Slider
                  showTooltip={false}
                  size="sm"
                  endContent={<span>{field.value}px</span>}
                  aria-label="全局圆角"
                  value={field.value}
                  onChange={v => field.onChange(Number(v))}
                  minValue={0}
                  maxValue={24}
                  step={1}
                  classNames={{
                    thumb: "after:hidden",
                  }}
                />
              )}
            />
          </div>
        </div>
      </section>
      <section className="settings-panel" aria-label="播放设置">
        <h2>播放</h2>
        {/* 音质选择 */}
        <div className="settings-row flex w-full items-center justify-between">
          <div className="mr-6 space-y-1">
            <div className="text-medium font-medium">音质偏好</div>
            <div className="text-sm text-zinc-500">
              {audioQuality === "auto" && "自动选择最高音质"}
              {audioQuality === "lossless" && "FLAC / Hi-Res"}
              {audioQuality === "high" && "180-320 kbps"}
              {audioQuality === "medium" && "100-140 kbps"}
              {audioQuality === "low" && "60-80 kbps"}
            </div>
          </div>
          <div className="w-[180px]">
            <Controller
              control={control}
              name="audioQuality"
              render={({ field }) => (
                <Select
                  disallowEmptySelection
                  aria-label="音质偏好"
                  classNames={{ popoverContent: "settings-popover" }}
                  selectedKeys={field.value ? new Set([field.value]) : new Set()}
                  onSelectionChange={keys => {
                    const value = Array.from(keys)[0] as AudioQuality;
                    field.onChange(value);
                  }}
                >
                  <SelectItem key="auto">自动</SelectItem>
                  <SelectItem key="lossless">无损</SelectItem>
                  <SelectItem key="high">高品质</SelectItem>
                  <SelectItem key="medium">中等</SelectItem>
                  <SelectItem key="low">低品质</SelectItem>
                </Select>
              )}
            />
          </div>
        </div>
        {/* 播放记录上报 */}
        <div className="settings-row flex w-full items-center justify-between">
          <div className="mr-6 space-y-1">
            <div className="text-medium font-medium">上报本机播放记录</div>
            <div className="text-sm text-zinc-500">将播放进度同步到Bilibili服务器</div>
          </div>
          <Controller
            control={control}
            name="reportPlayHistory"
            render={({ field }) => <Switch disableAnimation isSelected={field.value} onValueChange={field.onChange} />}
          />
        </div>

      </section>
      <section className="settings-panel" aria-label="下载设置">
        <h2>下载</h2>
        <div className="settings-row flex w-full items-center justify-between">
          <div className="mr-6 space-y-1">
            <div className="text-medium font-medium">下载目录</div>
            <div className="text-sm text-zinc-500">选择音视频保存的位置</div>
          </div>
          <div className="w-[360px]">
            <Controller
              control={control}
              name="downloadPath"
              render={({ field }) => (
                <div className="settings-path-control">
                  <Input aria-label="下载目录" isDisabled placeholder="选择文件夹" value={field.value} onValueChange={field.onChange} />
                  <Button className="settings-button"
                    variant="flat"
                    onPress={async () => {
                      const path = await window.electron.selectDirectory();
                      if (path) setValue("downloadPath", path, { shouldDirty: true, shouldTouch: true });
                    }}
                  >
                    选择
                  </Button>
                </div>
              )}
            />
          </div>
        </div>

        <div className="settings-row flex w-full items-center justify-between">
          <div className="mr-6 space-y-1">
            <div className="text-medium font-medium">下载音频格式</div>
            <div className="text-sm text-zinc-500">适用于之后的单曲和批量下载，已排队任务不变。MP3 转换有损，不会提升原音质。</div>
          </div>
          <Controller control={control} name="downloadAudioFormat" render={({ field }) => (
            <Select aria-label="下载音频格式" className="w-[300px]" classNames={{ popoverContent: "settings-popover" }} selectedKeys={[field.value || "source"]}
              onSelectionChange={keys => { const value = Array.from(keys)[0]; if (value === "source" || value === "mp3") field.onChange(value); }}>
              <SelectItem key="source">保留原格式（默认）</SelectItem>
              <SelectItem key="mp3">转 MP3（320 kbps，有损）</SelectItem>
            </Select>
          )} />
        </div>
        {/* FFmpeg 路径配置 */}
        <div className="settings-row flex w-full items-center justify-between">
          <div className="mr-6 space-y-1">
            <div className="text-medium font-medium">FFmpeg 路径</div>
            <div className="text-sm text-zinc-500">手动指定 FFmpeg 可执行文件路径</div>
          </div>
          <div className="w-[360px]">
            <Controller
              control={control}
              name="ffmpegPath"
              render={({ field }) => (
                <div className="settings-path-control">
                  <Input aria-label="FFmpeg 路径" isDisabled placeholder="自动检测" value={field.value} onValueChange={field.onChange} />
                  <Button className="settings-button"
                    variant="flat"
                    onPress={async () => {
                      const path = await window.electron.selectFile();
                      if (path) setValue("ffmpegPath", path, { shouldDirty: true, shouldTouch: true });
                    }}
                  >
                    选择
                  </Button>
                </div>
              )}
            />
          </div>
        </div>
      </section>
      <section className="settings-panel" aria-label="搜索设置">
        <h2>搜索</h2>
        {/* 显示搜索历史 */}
        <div className="settings-row flex w-full items-center justify-between">
          <div className="mr-6 space-y-1">
            <div className="text-medium font-medium">显示搜索历史</div>
            <div className="text-sm text-zinc-500">在搜索框中显示搜索历史记录</div>
          </div>
          <Controller
            control={control}
            name="showSearchHistory"
            render={({ field }) => <Switch disableAnimation isSelected={field.value} onValueChange={field.onChange} />}
          />
        </div>

      </section>
      <section className="settings-panel" aria-label="系统设置">
        <h2>系统</h2>
        {/* 窗口关闭选项 */}
        <div className="settings-row flex w-full items-center justify-between">
          <div className="mr-6 space-y-1">
            <div className="text-medium font-medium">窗口关闭</div>
            <div className="text-sm text-zinc-500">选择窗口关闭时的行为</div>
          </div>
          <Controller
            control={control}
            name="closeWindowOption"
            render={({ field }) => (
              <RadioGroup orientation="horizontal" value={field.value} onValueChange={field.onChange}>
                <Radio value="hide">隐藏到托盘</Radio>
                <Radio value="exit">直接退出</Radio>
              </RadioGroup>
            )}
          />
        </div>

        {/* 开机自启动开关 */}
        <div className="settings-row flex w-full items-center justify-between">
          <div className="mr-6 space-y-1">
            <div className="text-medium font-medium">开机自启动</div>
            <div className="text-sm text-zinc-500">系统登录后自动启动应用</div>
          </div>
          <div className="flex w-[360px] justify-end">
            <Controller
              control={control}
              name="autoStart"
              render={({ field }) => <Switch disableAnimation isSelected={field.value} onValueChange={field.onChange} />}
            />
          </div>
        </div>

      </section>
      <section className="settings-panel" aria-label="关于应用">
        <h2>关于应用</h2>
        <div className="settings-row flex w-full items-center justify-between">
          <div className="mr-6 flex items-center space-x-1">
            <span>当前版本 {appVersion}</span>
            {isUpdateAvailable && Boolean(latestVersion) && (
              <>
                <RiArrowRightLongLine size={16} />
                <span className="text-primary">{latestVersion}</span>
              </>
            )}
          </div>
          <div className="settings-update-action"><UpdateCheckButton /></div>
        </div>
        <ImportExport />
      </section>
    </Form>
  );
};
