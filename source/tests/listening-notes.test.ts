import assert from 'node:assert/strict';
import test from 'node:test';
import { clipMarkup, detectKind, pageTitleFor, parseClip, parseRss, readSourceAttributes, sourceAttributes, youtubeId, youtubeStart } from '../packages/listening-notes/src/model.ts';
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
