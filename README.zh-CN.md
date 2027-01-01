# Roam Suite：听写笔记

**边听 YouTube 和播客边记，不再来回找进度。打字时按 Option+Shift+T，当前这一刻就变成笔记里可以回放的片段。**

![Roam Suite：听写笔记](https://raw.githubusercontent.com/dragonforce2010/roam-suite-listening-notes/main/docs/media/market.gif)

- 🎧 **播放器一直在旁边，** 换页面也不会断。
- ⏱️ **一个快捷键，一个片段。** 光标不用离开正在写的块。
- 🔁 **只听精华。** 一集里的所有片段按顺序连播。

![听写笔记](https://raw.githubusercontent.com/dragonforce2010/roam-suite-listening-notes/main/docs/media/hero.webp)

**▶ 观看演示视频**（本扩展从 0:57 开始）：[https://youtu.be/adLNlHr05ag?t=57](https://youtu.be/adLNlHr05ag?t=57)

[![Roam Suite 1.1 演示](https://raw.githubusercontent.com/dragonforce2010/roam-suite-listening-notes/main/docs/media/video-thumbnail.webp)](https://youtu.be/adLNlHr05ag?t=57)

[English](https://github.com/dragonforce2010/roam-suite-listening-notes/blob/main/README.md)

## 和同类插件比

| | YouTube Timestamp | Roam 原生视频时间戳 / Folio | Youtube Transcripts、Otter | **听写笔记** |
|---|---|---|---|---|
| 来源 | 仅 YouTube | Roam 视频块 | 只导入 | **YouTube、播客订阅源、Apple Podcasts、音频链接、本地文件** |
| 打字时插入时间点 | 插在块开头 | 点按钮 | 无 | **⌥⇧T 插在光标处，块保持编辑状态** |
| 片段（A–B 区间） | 无 | 无 | 无 | **标记 A、B，循环播放，插入为片段** |
| 复习 | 无 | 无 | 无 | **按顺序连播一个来源的所有片段** |
| 字幕与转写 | 无 | 无 | 导入为块（需代理、API key 或账号） | **字幕文件和播客自带转写；选中一句即可生成片段** |
| 播放器 | 在页面里，会滚走 | 在页面里 | 无 | **停靠窗跨页不中断，迷你条，音频可用系统媒体键** |

- **不打断写作。** 切换页面时停靠窗一直在。在任意块里按 **⌥⇧T**，会在光标处插入 `{{audio-clip: [[来源]] 01:02}}`，不退出编辑；它显示为 ▶ 胶囊，点一下就回到那一刻。
- **片段，而不只是时间点。** **⌥⇧A**、**⌥⇧B** 标记区间，**⌥⇧R** 循环，**⌥⇧C** 插入。载入转写后，悬停胶囊就能看到那段说了什么。
- **复习记下的内容。** “片段”页按时间列出当前来源的所有片段；**按顺序连播所有片段** 把笔记变成精华合集。
- **转写与章节。** 粘贴或选择 SRT/WebVTT 文件；播客单集若带 `podcast:transcript` 和 `podcast:chapters`，会自动载入。选中任意转写文字，就能连同准确时间插入为片段。
- **兼容 Roam 视频块。** 右键带 `{{[[video]]}}` 或 YouTube/音频链接的块 → “用听写笔记打开”；原生的 `{{[[video-timestamp]]}}` 子块可预览后一键转为片段。
- **可读、私密。** 片段是纯文本，不装扩展也能读懂。来源页记录 `source-url::` 和 `source-type::`。本地文件只在浏览器里播放，从不上传。带登录信息或访问凭证的链接（例如付费播客）只保存在插件设置里，不写进图谱。藏在地址路径里的凭证（如 `/private/abc123/feed.xml`）无法识别，这样的链接会和普通链接一样写进来源页。

## 安装

1. 在 Roam 左侧栏打开 **Roam Depot**。
2. 搜索 **Roam Suite: Listening Notes**，点击 **Install**。
3. 点击顶栏的耳机图标，粘贴链接，或选择 **用示例试试**。

## 使用

### 打字时插入时间点

![打字时插入时间点](https://raw.githubusercontent.com/dragonforce2010/roam-suite-listening-notes/main/docs/media/notes.gif)

粘贴 YouTube、播客订阅源、Apple Podcasts 或音频链接（或选择本地文件），点 **载入**，会自动为它建一个来源页。播放后点进任意块写笔记，遇到要点就按 **⌥⇧T**。之后点 ▶ 胶囊即可跳回；Shift+点击打开来源页。

### 片段复习与迷你条

![片段复习](https://raw.githubusercontent.com/dragonforce2010/roam-suite-listening-notes/main/docs/media/review.gif)

标记 **A** 和 **B**，插入片段，然后打开“片段”页，选择 **按顺序连播所有片段**。需要空间时可把停靠窗收成迷你条（播放/暂停、时间、插入时间点）。

### 从字幕生成片段

![从字幕生成片段](https://raw.githubusercontent.com/dragonforce2010/roam-suite-listening-notes/main/docs/media/transcript.gif)

载入字幕后，点击某一句跳到那里，或选中文字后点 **插入为片段**。

### 按键

| 按键 | 作用 |
|---|---|
| ⌥⇧T | 在光标处插入当前时间点 |
| ⌥⇧K | 播放 / 暂停 |
| ⌥⇧J · ⌥⇧L | 后退 / 前进（5 秒；命令面板可改为 10 秒） |
| ⌥⇧A · ⌥⇧B · ⌥⇧C | 标记 A · 标记 B · 插入 A–B 片段 |
| ⌥⇧R | A–B 循环 |
| ⌥⇧P | 播放正在编辑的块里的片段 |
| ⌥⇧M · ⌥⇧↑ · ⌥⇧↓ | 静音 · 音量加大 · 音量减小 |

在 Windows 和 Linux 上，⌥⇧ 是 Alt+Shift。这些只是默认按键，都可以在 **Settings → Hotkeys** 里修改。

耳机和键盘上的媒体键可以控制音频和播客的播放。

## 它会写入什么

每个媒体来源一个来源页（三行属性），以及你插入的片段。播放位置、A/B 标记、字幕等只存在于当前浏览器会话里。

## 致谢

原创实现；字幕解析器与早期的 Roam Suite 音频扩展共用（MIT，许可声明见 `licenses/`）。

**Roam Suite** 系列：[图谱医生](https://github.com/dragonforce2010/roam-suite-graph-doctor) · [活的脑图与 PDF](https://github.com/dragonforce2010/roam-suite-living-mindmap) · [听写笔记](https://github.com/dragonforce2010/roam-suite-listening-notes)

## 从源码构建

Roam Depot 会运行仓库根目录的 `build.sh`，从 `source/` 构建 `extension.js`（未压缩）。本地复现：

```bash
./build.sh
shasum -a 256 extension.js   # 与 build.json 中的 sha256 一致
```
