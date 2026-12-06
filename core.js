'use strict';

const IntervalCore = (() => {
  const modes = Object.freeze({
    focus: Object.freeze({ label: 'Focus', minutes: 25 }),
    short: Object.freeze({ label: 'Short break', minutes: 5 }),
    long: Object.freeze({ label: 'Long break', minutes: 15 }),
  });

  function readDurations(values) {
    const durations = {};
    for (const id of Object.keys(modes)) {
      const minutes = Number(values[id]);
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) return null;
      durations[id] = minutes;
    }
    return durations;
  }

  function makeTimer(mode = 'focus', cycle = 0, durations, cycleComplete = false) {
    const duration = (durations?.[mode] ?? modes[mode].minutes) * 60;
    return { mode, cycle, duration, cycleComplete, status: 'ready', remaining: duration, endsAt: 0, task: null };
  }

  function secondsLeft(timer, now) {
    return timer.status === 'running' ? Math.max(0, Math.ceil((timer.endsAt - now) / 1000)) : timer.remaining;
  }

  function finishTimer(timer, now, durations) {
    if (timer.status !== 'running' || timer.endsAt > now) return null;
    const focus = timer.mode === 'focus';
    const cycle = focus ? (timer.cycle + 1) % 4 : timer.cycle;
    const nextMode = focus ? (cycle === 0 ? 'long' : 'short') : 'focus';
    const session = focus ? {
      at: timer.endsAt,
      minutes: (timer.duration ?? modes.focus.minutes * 60) / 60,
      task: timer.task,
    } : null;
    return { timer: makeTimer(nextMode, cycle, durations, focus && cycle === 0), session };
  }

  function validTaskTitle(value) {
    return typeof value === 'string' && value.trim().length >= 1 && value.trim().length <= 100;
  }

  function spotifyPlaylistUrl(value) {
    if (typeof value !== 'string') return null;
    try {
      const url = new URL(value.trim());
      if (url.origin !== 'https://open.spotify.com' || url.username || url.password) return null;
      const playlist = url.pathname.match(/^\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?playlist\/([A-Za-z0-9]{22})\/?$/i);
      return playlist ? `https://open.spotify.com/playlist/${playlist[1]}` : null;
    } catch {
      return null;
    }
  }

  return { modes, readDurations, makeTimer, secondsLeft, finishTimer, validTaskTitle, spotifyPlaylistUrl };
})();

if (typeof module === 'object' && module.exports) module.exports = IntervalCore;
