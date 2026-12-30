import test from 'node:test';
import assert from 'node:assert/strict';
import { YouTubePlayer } from '../packages/listening-notes/src/player.ts';

// Review of Depot PR #1608: after its iframe left the page, the player still counted as playing.
function setup() {
  const sent: [string, unknown[]][] = [];
  const contentWindow = { postMessage: (raw: string) => { const m = JSON.parse(raw); if (m.event === 'command') sent.push([m.func, m.args]); } };
  const onLoad: (() => void)[] = []; let receive = (_: unknown) => {};
  const g = globalThis as any;
  g.location = { origin: 'https://roamresearch.com' };
  g.window = { addEventListener: (_: string, fn: any) => { receive = fn; }, removeEventListener() {}, setInterval: () => 0 };
  g.document = { createElement: () => ({ contentWindow, addEventListener: (_: string, fn: () => void) => onLoad.push(fn), setAttribute() {} }) };
  const player = new YouTubePlayer('jNQXAC9IVRw');
  const say = (data: unknown) => receive({ source: contentWindow, data: JSON.stringify(data) });
  return { player, sent, say, info: (info: unknown) => say({ event: 'infoDelivery', info }) };
}

test('closing the dock stops the clock; reopening continues from the same place', async () => {
  const { player, sent, info } = setup();
  info({ currentTime: 0, duration: 19, playerState: 5 });
  player.play(); info({ currentTime: 7, playerState: 1 });
  assert.equal(player.playing(), true);
  player.suspend();
  const at = player.time();
  assert.ok(at >= 7 && at < 7.5);
  await new Promise(r => setTimeout(r, 60));
  assert.deepEqual([player.playing(), player.ready(), player.time()], [false, false, at]);
  sent.length = 0;
  player.play();
  assert.deepEqual([sent.length, player.playing()], [0, false]); // the iframe is not back yet
  info({ currentTime: 0, playerState: 5 });
  assert.deepEqual(sent.map(s => s[0]), ['seekTo', 'playVideo']);
  assert.equal((sent[0][1] as number[])[0], at);
});

test('a clip asked for before the player is ready starts at its time', () => {
  const { player, sent, info } = setup();
  player.seek(5); player.play();
  assert.equal(sent.length, 0);
  info({ currentTime: 0, playerState: 5 });
  assert.deepEqual(sent, [['seekTo', [5, true]], ['playVideo', []]]);
});

test('a video that cannot be embedded reports an error', () => {
  const { player, say } = setup();
  assert.equal(player.error(), '');
  say({ event: 'onError', info: 150 });
  assert.equal(player.error(), 'embed');
});
