'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeTimer, finishTimer, secondsLeft, readDurations, validTaskTitle } = require('../core.js');

test('default modes last 25, 5 and 15 minutes', () => {
  assert.deepEqual(['focus', 'short', 'long'].map(mode => makeTimer(mode).remaining), [1500, 300, 900]);
});

test('paused time stays fixed and running time rounds up', () => {
  assert.equal(secondsLeft({ status: 'paused', remaining: 12 }, 2000), 12);
  assert.equal(secondsLeft({ status: 'running', endsAt: 2501 }, 2000), 1);
});

test('stopped or unfinished timers never complete a session', () => {
  assert.equal(finishTimer({ status: 'stopped', endsAt: 1000 }, 1000), null);
  assert.equal(finishTimer({ status: 'running', endsAt: 1001 }, 1000), null);
});

test('first three completed focus sessions advance to short breaks', () => {
  for (let cycle = 0; cycle < 3; cycle++) {
    const result = finishTimer({ ...makeTimer('focus', cycle), status: 'running', endsAt: 1000, task: 'Read notes' }, 1000);
    assert.equal(result.timer.mode, 'short');
    assert.equal(result.timer.cycle, cycle + 1);
    assert.deepEqual(result.session, { at: 1000, minutes: 25, task: 'Read notes' });
  }
});

test('fourth focus session advances to a long break without auto-starting', () => {
  const result = finishTimer({ ...makeTimer('focus', 3), status: 'running', endsAt: 1000 }, 1000);
  assert.equal(result.timer.mode, 'long');
  assert.equal(result.timer.status, 'ready');
  assert.equal(result.timer.cycleComplete, true);
});

test('finishing a break returns to focus without logging a focus session', () => {
  const result = finishTimer({ ...makeTimer('short', 2), status: 'running', endsAt: 1000 }, 1000);
  assert.equal(result.timer.mode, 'focus');
  assert.equal(result.timer.cycle, 2);
  assert.equal(result.session, null);
});

test('settings accept whole minutes at inclusive bounds and reject invalid input', () => {
  assert.deepEqual(readDurations({ focus: '1', short: '120', long: '15' }), { focus: 1, short: 120, long: 15 });
  for (const focus of ['', '0', '121', '1.5', 'no']) {
    assert.equal(readDurations({ focus, short: '5', long: '15' }), null);
  }
});

test('task title validation counts trimmed characters', () => {
  assert.equal(validTaskTitle(' '), false);
  assert.equal(validTaskTitle(' x '), true);
  assert.equal(validTaskTitle('x'.repeat(100)), true);
  assert.equal(validTaskTitle('x'.repeat(101)), false);
});

test('a running focus session logs its original duration after settings change', () => {
  const started = makeTimer('focus', 0, { focus: 30, short: 5, long: 15 });
  const result = finishTimer({ ...started, status: 'running', endsAt: 1000 }, 1000, { focus: 45, short: 7, long: 20 });
  assert.equal(result.session.minutes, 30);
  assert.equal(result.timer.remaining, 420);
});

test('Spotify playlist links are canonicalized and unrelated links are rejected', () => {
  const { spotifyPlaylistUrl } = require('../core.js');
  const id = '37i9dQZF1DX4sWSpwq3LiO';
  const canonical = 'https://open.spotify.com/playlist/' + id;
  assert.equal(spotifyPlaylistUrl(' https://open.spotify.com/intl-es/playlist/' + id + '?si=example '), canonical);
  for (const invalid of [
    'javascript:alert(1)',
    'https://open.spotify.com.example.com/playlist/' + id,
    'https://open.spotify.com/track/' + id,
    'http://open.spotify.com/playlist/' + id,
    'https://name@open.spotify.com/playlist/' + id,
    'https://open.spotify.com/playlist/' + id + '/extra',
  ]) assert.equal(spotifyPlaylistUrl(invalid), null);
});
