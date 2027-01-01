import assert from 'node:assert/strict';
import test from 'node:test';
import { clipMarkup, clipOver, detectKind, pageTitleFor, parseClip, parseRss, readSourceAttributes, sourceAttributes, youtubeId, youtubeStart } from '../packages/listening-notes/src/model.ts';
import { componentArgs } from '../packages/core/src/v2/model.ts';

test('YouTube ids come from every common URL shape', () => {
  for (const u of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42', 'https://youtu.be/dQw4w9WgXcQ?t=1m30s', 'https://youtube.com/shorts/dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'https://m.youtube.com/watch?v=dQw4w9WgXcQ'])
    assert.equal(youtubeId(u), 'dQw4w9WgXcQ', u);
  assert.equal(youtubeId('https://example.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(youtubeStart('https://youtu.be/dQw4w9WgXcQ?t=1m30s'), 90);
  assert.equal(youtubeStart('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42'), 42);
});

test('source kinds: YouTube, RSS feed or plain audio', () => {
  assert.equal(detectKind('https://youtu.be/dQw4w9WgXcQ'), 'youtube');
  assert.equal(detectKind('https://feeds.example.com/show'), 'rss');
  assert.equal(detectKind('https://example.com/podcast/feed.xml'), 'rss');
  assert.equal(detectKind('https://cdn.example.com/ep1.mp3'), 'audio');
  assert.equal(detectKind('ftp://x/y.mp3'), null);
  assert.equal(detectKind('not a url'), null);
});

test('clip markup round-trips through the inline component parser', () => {
  const text = `note ${clipMarkup('Interview with Ana', 61.5, 75)} and ${clipMarkup('Interview with Ana', 3725)}`;
  assert.equal(text, 'note {{audio-clip: [[Interview with Ana]] 01:01.5–01:15}} and {{audio-clip: [[Interview with Ana]] 01:02:05}}');
  assert.deepEqual(parseClip(componentArgs(text, 'audio-clip', 0)!), { source: 'Interview with Ana', start: 61.5, end: 75 });
  assert.deepEqual(parseClip(componentArgs(text, 'audio-clip', 1)!), { source: 'Interview with Ana', start: 3725, end: undefined });
  assert.equal(parseClip(['[[x]] 00:05–00:02']), null, 'end before start is rejected');
  assert.equal(parseClip(['no page 00:05']), null);
});

test('source pages store readable attributes', () => {
  const lines = sourceAttributes({ kind: 'youtube', url: 'https://youtu.be/dQw4w9WgXcQ', title: 'T' });
  assert.deepEqual(readSourceAttributes(lines), { url: 'https://youtu.be/dQw4w9WgXcQ', kind: 'youtube' });
  assert.equal(pageTitleFor('  Ep. 12 [live] #ai  '), 'Ep. 12 live ai');
});

test('RSS episodes keep titles, enclosures and dates', () => {
  const xml = `<rss><channel><title>Build &amp; Ship</title><item><title><![CDATA[Ep 2: Pricing]]></title><pubDate>Tue, 01 Dec 2026</pubDate><enclosure url="https://cdn.example.com/2.mp3" type="audio/mpeg"/></item><item><title>Notes only</title></item><item><title>Ep 1</title><enclosure type="audio/mpeg" url='https://cdn.example.com/1.mp3'/></item></channel></rss>`;
  assert.deepEqual(parseRss(xml), { title: 'Build & Ship', episodes: [{ title: 'Ep 2: Pricing', url: 'https://cdn.example.com/2.mp3', date: 'Tue, 01 Dec 2026' }, { title: 'Ep 1', url: 'https://cdn.example.com/1.mp3', date: undefined }] });
});

// (seen in Roam) clips read `00:03.205–00:07.215`; tenths are enough and read cleanly.
test('clip times keep tenths only when present', async () => {
  const { clipTime, pillTime } = await import('../packages/listening-notes/src/model.ts');
  assert.equal(clipTime(3.205), '00:03.2');
  assert.equal(clipTime(7), '00:07');
  assert.equal(clipTime(3725.96), '01:02:06');
  assert.equal(pillTime(7.95), '00:07');
});

test('RSS episodes expose podcast:chapters and podcast:transcript links', async () => {
  const { parseRss } = await import('../packages/listening-notes/src/model.ts');
  const xml = `<rss xmlns:podcast="https://podcastindex.org/namespace/1.0"><channel><title>Show</title><item><title>Ep 1</title><enclosure url="https://x.io/1.mp3" type="audio/mpeg"/><podcast:chapters url="https://x.io/1.json" type="application/json+chapters"/><podcast:transcript url="https://x.io/1.vtt" type="text/vtt"/><podcast:transcript url="https://x.io/1.html" type="text/html"/></item></channel></rss>`;
  const ep = parseRss(xml).episodes[0];
  assert.equal(ep.chapters, 'https://x.io/1.json');
  assert.deepEqual(ep.transcript, { url: 'https://x.io/1.vtt', type: 'text/vtt' });
});

test('chapters and JSON transcripts parse into seekable entries', async () => {
  const { parseChapters, parseTranscriptJson } = await import('../packages/listening-notes/src/model.ts');
  assert.deepEqual(parseChapters({ version: '1.2.0', chapters: [{ startTime: 0, title: 'Intro' }, { startTime: 95.5, title: 'Interview' }, { startTime: 30, title: 'Ads', toc: false }] }), [{ start: 0, title: 'Intro' }, { start: 95.5, title: 'Interview' }]);
  assert.deepEqual(parseTranscriptJson({ segments: [{ startTime: 1, endTime: 2.5, body: 'Hello', speaker: 'Ana' }, { startTime: 2.5, endTime: 4, body: 'there' }] }), [{ start: 1, end: 2.5, text: 'Ana: Hello' }, { start: 2.5, end: 4, text: 'there' }]);
});

test('Apple Podcasts links resolve to an id for the lookup API', async () => {
  const { applePodcastId } = await import('../packages/listening-notes/src/model.ts');
  assert.equal(applePodcastId('https://podcasts.apple.com/us/podcast/the-show/id1234567890?i=1000'), '1234567890');
  assert.equal(applePodcastId('https://example.com/feed.xml'), null);
});

test('Roam video blocks and native video timestamps are understood', async () => {
  const { mediaUrlIn, nativeTimestamp } = await import('../packages/listening-notes/src/model.ts');
  assert.equal(mediaUrlIn('{{[[video]]: https://www.youtube.com/watch?v=jNQXAC9IVRw}}'), 'https://www.youtube.com/watch?v=jNQXAC9IVRw');
  assert.equal(mediaUrlIn('{{youtube: https://youtu.be/jNQXAC9IVRw}} notes'), 'https://youtu.be/jNQXAC9IVRw');
  assert.equal(mediaUrlIn('Listen https://cdn.x.io/ep.mp3 later'), 'https://cdn.x.io/ep.mp3');
  assert.equal(mediaUrlIn('no media here'), null);
  assert.equal(nativeTimestamp('{{[[video-timestamp]]: 01:23}} the bit about zoos'), 83);
  assert.equal(nativeTimestamp('{{video-timestamp: 1:02:03}}'), 3723);
  assert.equal(nativeTimestamp('plain'), null);
});

test('a source lists its clips in time order for review playback', async () => {
  const { clipsOf } = await import('../packages/listening-notes/src/model.ts');
  const rows: [string, string][] = [
    ['b2', 'Later {{audio-clip: [[Me at the zoo]] 00:12–00:15}}'],
    ['b1', 'Opening {{audio-clip: [[Me at the zoo]] 00:03}} and {{audio-clip: [[Other]] 00:01}}'],
  ];
  assert.deepEqual(clipsOf(rows, 'Me at the zoo').map(c => [c.blockUid, c.start, c.end]), [['b1', 3, undefined], ['b2', 12, 15]]);
});

test('transcript text between two times, for clip previews', async () => {
  const { cuesBetween } = await import('../packages/listening-notes/src/model.ts');
  const cues = [{ start: 0, end: 2, text: 'one' }, { start: 2, end: 4, text: 'two' }, { start: 4, end: 6, text: 'three' }];
  assert.equal(cuesBetween(cues, 2.5, 5), 'two three');
  assert.equal(cuesBetween(cues, 1, undefined), 'one two');
});

// Second review of Depot PR #1608.
test('entities in episode titles are decoded, in decimal, hex and double-encoded form', () => {
  const title = (t: string) => parseRss(`<rss><channel><title>S</title><item><title>${t}</title><enclosure url="https://x.io/1.mp3?a=1&amp;b=2"/></item></channel></rss>`).episodes[0];
  assert.equal(title('Don&#8217;t stop').title, 'Don’t stop');
  assert.equal(title('Don&#x2019;t &amp; can&rsquo;t').title, 'Don’t & can’t');
  assert.equal(title('<![CDATA[Q&amp;A &#8211; part 1]]>').title, 'Q&A – part 1');
  assert.equal(title('Don&amp;#8217;t').title, 'Don’t');
  assert.equal(title('odd &#99999999; &unknown;').title, 'odd &#99999999; &unknown;');
  assert.equal(title('x').url, 'https://x.io/1.mp3?a=1&b=2');
  assert.equal(pageTitleFor(title('Don&#8217;t').title), 'Don’t');
});

test('feeds on an rss. host are read as feeds', () => {
  assert.equal(detectKind('https://rss.example.com/show'), 'rss');
  assert.equal(detectKind('https://press.example.com/show.mp3'), 'audio');
});

test('a clip is over at its end, or when the recording is', () => {
  assert.equal(clipOver({ time: 15, end: 20, duration: 60, ended: false }), false);
  assert.equal(clipOver({ time: 19.98, end: 20, duration: 60, ended: false }), true);
  assert.equal(clipOver({ time: 57.99, end: 63, duration: 58, ended: false }), true);
  assert.equal(clipOver({ time: 57.5, end: 63, duration: 58, ended: true }), true);
  assert.equal(clipOver({ time: 4, end: 12, duration: 58, ended: true }), false); // the last clip ended, this one has just begun
  assert.equal(clipOver({ time: 3, end: 8, duration: 0, ended: false }), false);
});
