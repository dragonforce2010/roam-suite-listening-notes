# 1.1.2

- Fixed: an episode that is private only because of its feed could be written into the graph when it was loaded again from Recent.
- A recording finds its page again after you rename it, from a clip, from Recent or by its link. Clips made while it plays use the new title.
- A source page is created only after the recording has loaded, so a link that is not a recording leaves nothing behind.
- Inserting keeps selected text and goes after it. *Insert as clip* waits until Roam has saved the block, and inserts nothing when the text does not match.
- Selecting transcript lines no longer picks up their times.
- The chosen speed stays when you change the source.
- Clip review no longer gets stuck on a clip close to the end of the recording.
- Episode titles such as `Don&#8217;t` are decoded.
- Local files with the same name but a different size get their own pages.
- The dock says so when the source page was deleted.

# 1.1.1

- Recordings with the same title get their own source pages, and a page of yours with that title is left alone.
- Links with a login or an access token (paid podcast feeds) are kept in the extension's settings instead of the graph.
- Collapsing the dock keeps the recording playing; closing it stops the player, which continues from the same place.
- The shortcuts are Roam hotkeys now: change them under Settings → Hotkeys.
- A timestamp shortcut never writes into a block you have left.
- Turning native timestamps into clips leaves blocks alone that changed since, and can be undone from the message.
- Fixed: clips of titles with `|` or `}`, clips inside block references, and audio from sites without CORS headers. Audio and videos that cannot be loaded show an error. Clip pills are readable in dark mode.
- Less work while the page changes and while a recording plays; nothing is left behind when the extension is unloaded during a load.

# 1.1.0

- Redesigned dock: welcoming empty state with recent sources and a sample, one progress bar (YouTube's own controls hidden), seek bar with the A–B range and chapter ticks, large play button, speed menu, mute.
- A–B loop; clips tab listing every clip of the source in time order with "Play every clip in order"; collapsed mini player.
- Podcasts: podcast:chapters and podcast:transcript load with the episode; Apple Podcasts links resolve to the feed.
- Transcript: select text and insert it as a clip with its exact time; clip pills preview the transcript on hover.
- Roam video blocks: "Open in Listening Notes"; native video timestamps become clips after a preview.
- Keys: ⌥⇧R loop, ⌥⇧P play the clip in this block, ⌥⇧M mute, ⌥⇧↑/↓ volume; 5 or 10 s skips; media keys for audio.
- The dock never hangs off the bottom of the window.

# 1.0.0

First release.

- Docked player for YouTube, podcast RSS episodes, audio URLs and local files (never uploaded).
- ⌥⇧T inserts `{{audio-clip: [[Source]] mm:ss}}` at the cursor while typing; clips render as play pills.
- A–B clips, ±5 s, speed, play/pause shortcuts (also as palette commands).
- SRT / WebVTT transcript: follow along, seek, turn a line into a clip.
- A source page per recording with readable `source-url::` and `source-type::` attributes.
