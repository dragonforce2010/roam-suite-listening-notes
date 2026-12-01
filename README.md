# Roam Suite: Listening Notes

**Take notes while you listen. A player docked beside your page; one shortcut drops the current moment into the block you're typing as a clip you can replay. YouTube, podcasts and audio files, in [Roam Research](https://roamresearch.com).**

![Listening Notes](docs/media/hero.webp)

**▶ Watch the 1:28 walkthrough on YouTube** (this extension starts at 1:01): [https://youtu.be/9U-l6uJ6n90?t=61](https://youtu.be/9U-l6uJ6n90?t=61)

[![Roam Suite 1.0 walkthrough](docs/media/video-thumbnail.webp)](https://youtu.be/9U-l6uJ6n90?t=61)

[简体中文说明](README.zh-CN.md)

## Why

- **The player stays beside your notes.** A small dock you can move, collapse and keep open while you switch pages — never a popup covering your writing.
- **⌥⇧T while typing.** Inserts `{{audio-clip: [[Source]] 12:31}}` at your cursor without leaving the block. It renders as a ▶ 12:31 pill; click it later to jump back.
- **Clips with A–B.** Mark A and B (⌥⇧A, ⌥⇧B) and insert a clip (⌥⇧C) that plays exactly that range.
- **YouTube, podcasts, files.** YouTube links, podcast RSS feeds (pick an episode), direct audio URLs, or a local file — local files play in your browser and are never uploaded.
- **Transcripts.** Paste or open SRT/WebVTT subtitles: click a line to seek, or turn a line into a clip.
- **Readable data.** Each source gets its own page (`source-url::`, `source-type::`), and clips are plain text that link to it.
- **English and 简体中文**.

## Install

1. In Roam, open **Roam Depot** from the left sidebar.
2. Search for **Roam Suite: Listening Notes** and click **Install**.
3. Click the headset icon in the top bar.

## Using it

### Notes with timestamps

![Timestamped notes](docs/media/notes.gif)

1. Click the **headset** icon, paste a YouTube, podcast RSS or audio link and press **Load** (or **Choose a local file…**). A source page is created, named after the title.
2. Play, then write in any block. Press **⌥⇧T** to insert the current moment; keep typing.
3. Click a **▶ pill** later to jump back to that moment (Shift-click opens the source page).

| Shortcut | Action |
| --- | --- |
| ⌥⇧K | Play / pause |
| ⌥⇧J / ⌥⇧L | Back / forward 5 s |
| ⌥⇧T | Insert the current timestamp |
| ⌥⇧A / ⌥⇧B | Mark A / B |
| ⌥⇧C | Insert the A–B clip |

The same actions are in the command palette (*Listening Notes: …*), so you can rebind them in Roam's hotkey settings. If no block is being edited, the clip is added to the source page.

### Transcript

![Transcript](docs/media/transcript.gif)

In the **Transcript** tab, paste SRT/WebVTT text or choose a subtitle file, then **Load transcript**. The current line is highlighted while playing; click a line to seek, or ✂ to insert it as a clip.

## Privacy

Local files are played from memory and never uploaded; choose the file again after reloading. YouTube plays through its standard embedded player. Podcast feeds are read directly by your browser; feeds that block browser access ask for an episode link instead.

## Credits

Inspired by [logseq-audiosnippet-plugin](https://github.com/tinpotnick/logseq-audiosnippet-plugin) by Nick Knight (MIT, notice in `licenses/`). Demo video: *Big Buck Bunny* © 2008 Blender Foundation, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).

Part of **Roam Suite**: [Graph Doctor](https://github.com/dragonforce2010/roam-suite-graph-doctor) · [Living Mindmap & PDF](https://github.com/dragonforce2010/roam-suite-living-mindmap) · [Listening Notes](https://github.com/dragonforce2010/roam-suite-listening-notes)

## Build from source

Roam Depot runs `build.sh` at the repository root, which builds the unminified
`extension.js` from `source/` (this extension's package, the shared packages it imports,
their unit tests and upstream provenance in `source/docs/upstreams/`). To reproduce:

```bash
./build.sh
shasum -a 256 extension.js   # matches sha256 in build.json
```
