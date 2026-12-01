# Roam Suite: Listening Notes（听写笔记）

**边听边记。播放器停靠在页面旁，按一个快捷键就把当前时刻作为可回放的片段插入你正在写的块。支持 YouTube、播客和音频文件，适用于 [Roam Research](https://roamresearch.com)。**

![听写笔记](docs/media/hero.webp)

**▶ 在 YouTube 观看 1 分 28 秒演示视频**（本扩展从 1:01 开始）：[https://youtu.be/9U-l6uJ6n90?t=61](https://youtu.be/9U-l6uJ6n90?t=61)

[![Roam Suite 1.0 演示视频](docs/media/video-thumbnail.webp)](https://youtu.be/9U-l6uJ6n90?t=61)

[English](README.md)

## 亮点

- **播放器停在笔记旁边。** 一个可拖动、可收起的小停靠窗，切换页面也继续播放，不会挡住你写字。
- **打字时按 ⌥⇧T。** 在光标处插入 `{{audio-clip: [[来源]] 12:31}}`，不离开当前块；它显示为 ▶ 12:31 小胶囊，以后点击即可跳回。
- **A–B 片段。** ⌥⇧A、⌥⇧B 标记起止，⌥⇧C 插入只播放这一段的片段。
- **YouTube、播客、文件。** YouTube 链接、播客 RSS（选择某一集）、音频直链或本地文件；本地文件只在浏览器里播放，从不上传。
- **字幕。** 粘贴或打开 SRT/WebVTT：点一句跳转，或把一句变成片段。
- **数据可读。** 每个来源有自己的页面（`source-url::`、`source-type::`），片段是链接到它的普通文本。
- **中英文界面。**

## 安装

1. 在 Roam 左侧栏打开 **Roam Depot**。
2. 搜索 **Roam Suite: Listening Notes**，点击 **Install**。
3. 点击顶栏的耳机图标。

## 使用

### 带时间点的笔记

![带时间点的笔记](docs/media/notes.gif)

1. 点击**耳机**图标，粘贴 YouTube、播客 RSS 或音频链接，点**载入**（或**选择本地文件…**）。会以标题创建一个来源页面。
2. 开始播放，在任意块里写笔记，按 **⌥⇧T** 插入当前时刻，接着写。
3. 之后点击 **▶ 胶囊**即可跳回那一刻（Shift+点击打开来源页面）。

| 快捷键 | 作用 |
| --- | --- |
| ⌥⇧K | 播放 / 暂停 |
| ⌥⇧J / ⌥⇧L | 后退 / 前进 5 秒 |
| ⌥⇧T | 插入当前时间点 |
| ⌥⇧A / ⌥⇧B | 标记 A / B |
| ⌥⇧C | 插入 A–B 片段 |

这些操作也在命令面板中（*Listening Notes: …*），可在 Roam 快捷键设置里改绑。没有正在编辑的块时，片段会添加到来源页面。

### 字幕

![字幕](docs/media/transcript.gif)

在**字幕**页粘贴 SRT/WebVTT 文本或选择字幕文件，点**载入字幕**。播放时当前句会高亮；点一句跳转，点 ✂ 把它作为片段插入。

## 隐私

本地文件从内存播放，从不上传；刷新后需重新选择文件。YouTube 使用其标准嵌入播放器。播客 RSS 由浏览器直接读取；不允许浏览器读取的源会提示改用某一集的链接。

## 致谢

灵感来自 Nick Knight 的 [logseq-audiosnippet-plugin](https://github.com/tinpotnick/logseq-audiosnippet-plugin)（MIT，声明见 `licenses/`）。演示视频：*Big Buck Bunny* © 2008 Blender Foundation，[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)。

**Roam Suite** 系列：[Graph Doctor](https://github.com/dragonforce2010/roam-suite-graph-doctor) · [Living Mindmap & PDF](https://github.com/dragonforce2010/roam-suite-living-mindmap) · [Listening Notes](https://github.com/dragonforce2010/roam-suite-listening-notes)

## 从源码构建

Roam Depot 会运行仓库根目录的 `build.sh`，从 `source/` 构建 `extension.js`（未压缩）。本地复现：

```bash
./build.sh
shasum -a 256 extension.js   # 与 build.json 中的 sha256 一致
```
