import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../packages/listening-notes/src/store.ts';
import { fakeGraph } from './fixtures/fake-graph.ts';

// Second review of Depot PR #1608: what loading a recording does to the graph. The audio element is a stand-in.
class FakeAudio {
  listeners = new Map<string, (() => void)[]>(); readyState = 0; duration = NaN; currentTime = 0; paused = true; ended = false; error: unknown = null; src = ''; preload = ''; playbackRate = 1; defaultPlaybackRate = 1; volume = 1; muted = false;
  addEventListener(name: string, fn: () => void) { this.listeners.set(name, [...(this.listeners.get(name) ?? []), fn]); }
  fire(name: string) { for (const fn of this.listeners.get(name) ?? []) fn(); }
  async play() { this.paused = false; } pause() { this.paused = true; } load() {} removeAttribute() {}
}
function setup(pages: Record<string, string[]> = {}) {
  const g = fakeGraph(pages), saved = new Map<string, unknown>(), made: FakeAudio[] = [], off: (() => void)[] = [];
  const w = globalThis as any;
  w.window = { setInterval: () => 0 }; w.document = { createElement: () => { const a = new FakeAudio(); made.push(a); return a; } };
  const ctx = {
    api: g.api, signal: new AbortController().signal, dispose: (fn: () => void) => { off.push(fn); return () => {}; }, toast() {}, t: (_: string, en: string) => en,
    settings: { get: (k: string, d: unknown) => saved.get(k) ?? d, set: async (k: string, v: unknown) => void saved.set(k, v) },
  };
  const store = createStore(ctx as any), tick = () => new Promise(r => setTimeout(r, 5));
  /** Starts a load and lets the audio answer: metadata, or an error. */
  const answer = async <T,>(work: Promise<T>, ok = true): Promise<T> => { await tick(); const a = made.at(-1)!; if (ok) { a.readyState = 4; a.duration = 60; a.fire('loadedmetadata'); } else { a.error = { code: 4 }; a.fire('error'); } return work; };
  const recent = () => saved.get('recent') as any[] | undefined;
  const rename = (from: string, to: string) => g.api.data.page.update({ page: { uid: g.page(from)!.uid, title: to } });
  return { g, store, answer, made, recent, rename, tick };
}
const pagesOf = (g: ReturnType<typeof fakeGraph>) => [...g.nodes.values()].filter(n => n.title !== undefined && !/^(source-url|source-type|Type)$/.test(n.title)).map(n => n.title);

test('a link that is not a recording leaves no page and no recent entry', async () => {
  const { g, store, answer, recent } = setup();
  const load = store.loadUrl('https://blog.example/article', '');
  assert.deepEqual(pagesOf(g), []);
  assert.equal(await answer(load, false), null);
  assert.deepEqual([pagesOf(g), recent(), store.timestamp()], [[], undefined, null]);
  assert.match(store.get().error, /could not be loaded/);
  assert.equal((await answer(store.loadUrl('https://a.example/1.mp3', 'Episode 1')))?.page, 'Episode 1');
  assert.deepEqual(pagesOf(g), ['Episode 1']);
});

test('a renamed page is used again from a clip, from Recent and by address', async () => {
  const { g, store, answer, recent, rename } = setup();
  await answer(store.loadUrl('https://a.example/1.mp3', 'Episode 1'));
  const title = `Talk #1 ${'very '.repeat(30)}long`;
  await rename('Episode 1', title);
  assert.ok(store.timestamp()!.includes(`[[${title}]]`), 'a clip made now uses the new title');
  assert.equal(await store.loadPage(title), true);
  store.unload();
  assert.equal(await answer(store.loadPage(title)), true);
  store.unload();
  assert.equal((await answer(store.loadRecent(recent()![0])))?.page, title);
  store.unload();
  assert.equal((await answer(store.loadUrl('https://a.example/1.mp3', '')))?.page, title);
  assert.deepEqual([pagesOf(g), recent()!.length], [[title], 1]);
});

test('an episode of a private feed stays private from Recent and from its clips', async () => {
  const { g, store, answer, recent } = setup();
  await answer(store.loadEpisode({ title: 'Paid', url: 'https://cdn.example/2.mp3', private: true }));
  store.unload(); await answer(store.loadPage('Paid'));
  assert.equal(recent()![0].private, true);
  await g.api.data.page.delete({ page: { uid: g.page('Paid')!.uid } }); store.unload();
  await answer(store.loadRecent(recent()![0]));
  assert.deepEqual(pagesOf(g), ['Paid']);
  assert.ok(!g.dump().includes('cdn.example'));
});

test('a newer load, or unloading, ends one that is still waiting', async () => {
  const { g, store, answer } = setup();
  const first = store.loadUrl('https://a.example/slow.mp3', 'Slow');
  await new Promise(r => setTimeout(r, 5));
  assert.equal((await answer(store.loadUrl('https://a.example/2.mp3', 'Two')))?.page, 'Two');
  assert.equal(await first, null);
  const third = store.loadUrl('https://a.example/3.mp3', 'Three');
  await new Promise(r => setTimeout(r, 5)); store.unload();
  assert.equal(await third, null);
  assert.deepEqual(pagesOf(g), ['Two']);
});

test('the chosen speed stays when the source changes', async () => {
  const { store, answer, made } = setup();
  await answer(store.loadUrl('https://a.example/1.mp3', 'One'));
  store.rate(1.5); store.unload();
  await answer(store.loadUrl('https://a.example/2.mp3', 'Two'));
  assert.deepEqual([store.get().rate, made.at(-1)!.playbackRate], [1.5, 1.5]);
});
