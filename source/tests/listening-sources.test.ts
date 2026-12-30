import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureSourcePage, isPrivateUrl, PRIVATE_NOTE, readSourcePage } from '../packages/listening-notes/src/sources.ts';
import { clipIn, clipMarkup, clipsOf, pageTitleFor } from '../packages/listening-notes/src/model.ts';
import { fakeGraph } from './fixtures/fake-graph.ts';

// Review of Depot PR #1608.
function setup(pages: Record<string, string[]>) {
  const g = fakeGraph(pages);
  const kept = new Map<string, string>();
  const secrets = { get: (uid: string) => kept.get(uid), set: async (uid: string, url: string) => void kept.set(uid, url) };
  const open = (url: string, title: string, extra = {}) => ensureSourcePage(g.api, { kind: 'audio', url, title, ...extra }, secrets);
  return { g, kept, secrets, open };
}

test('recordings with the same title get their own pages; the same recording reuses its page', async () => {
  const { open, g, secrets } = setup({});
  assert.equal(await open('https://a.example/1.mp3', 'Episode 1'), 'Episode 1');
  assert.equal(await open('https://b.example/1.mp3', 'Episode 1'), 'Episode 1 (recording)');
  assert.equal(await open('https://c.example/1.mp3', 'Episode 1'), 'Episode 1 (recording 2)');
  assert.equal(await open('https://b.example/1.mp3', 'Episode 1'), 'Episode 1 (recording)');
  assert.equal(await open('https://b.example/1.mp3', 'Episode 1 (recording)'), 'Episode 1 (recording)'); // from "Recent"
  assert.equal(readSourcePage(g.api, 'Episode 1 (recording)', secrets)?.url, 'https://b.example/1.mp3');
});

test("an ordinary page with the recording's title is left alone", async () => {
  const { open, g } = setup({ Leadership: ['my notes'] });
  assert.equal(await open('https://a.example/l.mp3', 'Leadership'), 'Leadership (recording)');
  assert.deepEqual(g.blocks().filter(b => b.pageTitle === 'Leadership').map(b => b.text), ['my notes']);
});

test('a page that exists only because notes link to it becomes the source page', async () => {
  const { open, g, secrets } = setup({ 'Episode 9': [], Notes: ['listen to [[Episode 9]]'] });
  const uid = g.page('Episode 9')!.uid;
  assert.equal(await open('https://a.example/9.mp3', 'Episode 9'), 'Episode 9');
  assert.deepEqual([readSourcePage(g.api, 'Episode 9', secrets)?.url, g.page('Episode 9')!.uid], ['https://a.example/9.mp3', uid]);
});

test('YouTube links to the same video share a page', async () => {
  const { open } = setup({ Zoo: ['source-url:: https://youtu.be/jNQXAC9IVRw'] });
  assert.equal(await open('https://www.youtube.com/watch?v=jNQXAC9IVRw', 'Zoo'), 'Zoo');
});

test('addresses with a login or token are recognised', () => {
  for (const url of ['https://user:pw@feeds.example/a.mp3', 'https://a.example/a.mp3?auth=x1', 'https://a.example/a.mp3?access_token=x', 'https://a.example/a.mp3?X-Amz-Signature=1', 'https://a.example/rss?Key=abc']) assert.equal(isPrivateUrl(url), true, url);
  for (const url of ['https://a.example/a.mp3', 'https://a.example/a.mp3?utm_source=feed&episode=3', 'https://www.youtube.com/watch?v=jNQXAC9IVRw', 'local:notes.mp3']) assert.equal(isPrivateUrl(url), false, url);
});

test('a private address never enters the graph but still replays', async () => {
  const { open, g, secrets, kept } = setup({});
  const url = 'https://feeds.example/ep.mp3?auth=s3cret';
  assert.equal(await open(url, 'Paid show'), 'Paid show');
  assert.equal(await open('https://cdn.example/ep2.mp3', 'Paid show 2', { private: true }), 'Paid show 2');
  assert.ok(!g.dump().includes('s3cret') && !g.dump().includes('cdn.example'));
  assert.ok(g.dump().includes(PRIVATE_NOTE));
  assert.equal(readSourcePage(g.api, 'Paid show', secrets)?.url, url);
  assert.equal(await open(url, 'Paid show'), 'Paid show');
  assert.equal(kept.size, 2);
});

test('titles with a bar work from the page to the clip', () => {
  const page = pageTitleFor('How to speak | TED {live}');
  assert.equal(page, 'How to speak | TED live');
  const text = `note ${clipMarkup(page, 5, 10)}`;
  assert.deepEqual(clipIn(text), { source: page, start: 5, end: 10 });
  assert.equal(clipsOf([['b1', text]], page).length, 1);
});
