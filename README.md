# Roam Suite: Listening Notes

**Take notes on YouTube and podcasts without losing your place. Press Option+Shift+T while typing, and this exact moment becomes a clip you can replay from your notes.**

![Roam Suite: Listening Notes](https://raw.githubusercontent.com/dragonforce2010/roam-suite-listening-notes/main/docs/media/market.gif)

- 🎧 **The player stays put** while you move between pages.
- ⏱️ **One shortcut, one clip.** Your cursor never leaves the block.
- 🔁 **Play back only the good parts.** Every clip of an episode, in order.

![Listening Notes](https://raw.githubusercontent.com/dragonforce2010/roam-suite-listening-notes/main/docs/media/hero.webp)

**▶ Watch the walkthrough** (this extension starts at 0:57): [https://youtu.be/adLNlHr05ag?t=57](https://youtu.be/adLNlHr05ag?t=57)

[![Roam Suite 1.1 walkthrough](https://raw.githubusercontent.com/dragonforce2010/roam-suite-listening-notes/main/docs/media/video-thumbnail.webp)](https://youtu.be/adLNlHr05ag?t=57)

[简体中文说明](https://github.com/dragonforce2010/roam-suite-listening-notes/blob/main/README.zh-CN.md)

## Why it is different

| | YouTube Timestamp | Roam's video timestamps / Folio | YouTube Transcripts, Otter | **Listening Notes** |
|---|---|---|---|---|
| Sources | YouTube | Roam video blocks | import only | **YouTube, podcast feeds, Apple Podcasts, audio links, local files** |
| Stamping while typing | at the start of the block | via a button | – | **⌥⇧T at the cursor, the block stays in edit mode** |
| Clips (A–B ranges) | – | – | – | **mark A and B, loop, insert as a clip** |
| Review | – | – | – | **play every clip of a source in order** |
| Transcripts | – | – | imported as blocks (proxy, API key or account) | **subtitle files and podcast transcripts; select a line to clip it** |
| Player | inside the page, scrolls away | inside the page | – | **dock that stays put across pages, mini bar, media keys for audio** |

- **Keep typing.** The dock stays on screen while you move between pages. In any block, **⌥⇧T** inserts `{{audio-clip: [[Source]] 01:02}}` at the cursor without leaving the block; it renders as a ▶ pill that replays that moment.
- **Clips, not just timestamps.** **⌥⇧A** and **⌥⇧B** mark a range, **⌥⇧R** loops it, **⌥⇧C** inserts it. Hover a pill to see what was said when a transcript is loaded.
- **Review what you saved.** The Clips tab lists every clip of the current source in time order; **Play every clip in order** turns your notes into a highlight reel.
- **Transcripts and chapters.** Paste or choose an SRT/WebVTT file — or load a podcast episode that ships `podcast:transcript` and `podcast:chapters`, which appear automatically. Select any transcript text and insert it as a clip with its exact time.
- **Works with Roam's video blocks.** Right-click a block with `{{[[video]]}}` or a YouTube/audio link → *Open in Listening Notes*; native `{{[[video-timestamp]]}}` children can be turned into clips in one reviewed step.
- **Readable and private.** Clips are plain text that still reads well without the extension. The source page keeps `source-url::` and `source-type::`. Local files play in your browser and are never uploaded. Links that contain a login or an access token, as paid podcast feeds do, are kept in the extension's settings instead of the graph. A token inside the path of an address (`/private/abc123/feed.xml`) can't be recognised, so such a link is written to its source page like any other.

## Install

1. In Roam, open **Roam Depot** from the left sidebar.
2. Search for **Roam Suite: Listening Notes** and click **Install**.
3. Click the headset icon in the top bar, paste a link — or choose **Try with a sample**.

## Using it

### Timestamps while typing

![Timestamps while typing](https://raw.githubusercontent.com/dragonforce2010/roam-suite-listening-notes/main/docs/media/notes.gif)

Paste a YouTube, podcast feed, Apple Podcasts or audio link (or choose a local file) and press **Load**. A source page is created for it. Play, click into any block, write, and press **⌥⇧T** whenever something matters. Click a ▶ pill later to jump back; Shift-click opens the source page.

### Clip review and the mini bar

![Clip review](https://raw.githubusercontent.com/dragonforce2010/roam-suite-listening-notes/main/docs/media/review.gif)

Mark **A** and **B**, insert the clip, then open **Clips** and **Play every clip in order**. Collapse the dock to a mini bar (play/pause, time, timestamp) when you need the space.

### Transcript to clip

![Transcript to clip](https://raw.githubusercontent.com/dragonforce2010/roam-suite-listening-notes/main/docs/media/transcript.gif)

Load a transcript, click a line to jump there, or select text and **Insert as clip**.

### Keys

| Keys | Action |
|---|---|
| ⌥⇧T | Insert the current time at the cursor |
| ⌥⇧K | Play / pause |
| ⌥⇧J · ⌥⇧L | Back / forward (5 s; 10 s from the command palette) |
| ⌥⇧A · ⌥⇧B · ⌥⇧C | Mark A · mark B · insert the A–B clip |
| ⌥⇧R | Loop A–B |
| ⌥⇧P | Play the clip in the block you are editing |
| ⌥⇧M · ⌥⇧↑ · ⌥⇧↓ | Mute · volume up · volume down |

⌥⇧ is Alt+Shift on Windows and Linux. These are defaults: change any of them under **Settings → Hotkeys**.

Headphone and keyboard media keys control audio and podcast playback.

## What it writes

A source page per media source (three attribute lines), and the clips you insert. Everything else — position, A/B marks, transcript — lives only in your browser session.

## Credits

Original implementation; the subtitle parser is shared with the earlier Roam Suite audio extension (MIT, notice in `licenses/`).

Part of **Roam Suite**: [Graph Doctor](https://github.com/dragonforce2010/roam-suite-graph-doctor) · [Living Mindmap & PDF](https://github.com/dragonforce2010/roam-suite-living-mindmap) · [Listening Notes](https://github.com/dragonforce2010/roam-suite-listening-notes)

## Build from source

Roam Depot runs `build.sh` at the repository root, which builds the unminified
`extension.js` from `source/` (this extension's package, the shared packages it imports,
their unit tests and upstream provenance in `source/docs/upstreams/`). To reproduce:

```bash
./build.sh
shasum -a 256 extension.js   # matches sha256 in build.json
```
