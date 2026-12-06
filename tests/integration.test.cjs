'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const root = path.resolve(__dirname, '..');

function workspace() {
  const saved = new Map();
  let fail = false;
  const storage = {
    getItem(key) { return saved.get(key) ?? null; },
    setItem(key, value) {
      if (fail) throw new Error('Simulated unavailable storage');
      saved.set(key, value);
    },
  };
  return { storage, failWrites(value) { fail = value; } };
}

function openApp(localStorage, standalone = false) {
  const nodes = new Map();
  const events = new Map();
  const element = () => ({
    innerHTML: '', textContent: '', style: {}, open: false,
    querySelector: element, addEventListener() {}, append() {}, focus() {}, remove() {}, close() {},
  });
  const location = { protocol: 'file:', value: '',
    get hash() { return this.value; },
    set hash(value) { this.value = value.startsWith('#') ? value : '#' + value; },
  };
  const context = vm.createContext({
    localStorage, location, Intl, Date, TextEncoder, URL, crypto: webcrypto, console,
    FormData: class { constructor(form) { return Object.entries(form.values); } },
    document: {
      querySelector(selector) {
        if (!nodes.has(selector)) nodes.set(selector, element());
        return nodes.get(selector);
      },
      createElement: element,
      addEventListener() {},
    },
    addEventListener(name, handler) { events.set(name, handler); },
    setTimeout() {}, setInterval() {},
  });
  const sources = standalone
    ? Array.from(fs.readFileSync(path.join(root, 'dist', 'Interval_Final_Standalone.html'), 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g), match => match[1])
    : ['core.js', 'storage.js', 'app.js'].map(file => fs.readFileSync(path.join(root, file), 'utf8'));
  for (const source of sources) vm.runInContext(source, context);
  return {
    run: (source) => vm.runInContext(source, context),
    screen: () => nodes.get('#app').innerHTML,
    navigate(hash) {
      location.hash = hash;
      events.get('hashchange')();
    },
    async submit(type, values, submitter) {
      const error = { textContent: '' };
      context.form = {
        dataset: { form: type }, values, isConnected: true,
        querySelector: () => error,
        elements: { email: { validity: { valid: true } }, due: { validity: { valid: true } } },
      };
      context.submitter = submitter;
      await vm.runInContext('handleForm({ target: form, submitter, preventDefault() {} })', context);
      return error.textContent;
    },
  };
}

test('new account, task and custom durations persist into a new app instance', async () => {
  const { storage } = workspace();
  const app = openApp(storage);
  const email = 'sample@example.com';
  assert.equal(await app.submit('register', { name: 'Sample User', email, password: 'SampleOnly123' }), '');
  app.navigate('focus');
  assert.equal(await app.submit('task', { title: 'Review notes', priority: 'High', description: '', due: '2026-12-10' }), '');
  assert.equal(await app.submit('durations', { focus: '30', short: '7', long: '20' }), '');

  const next = openApp(storage, true);
  assert.match(next.screen(), /Focus timer/);
  assert.equal(next.run('getAccount().tasks[0].title'), 'Review notes');
  assert.equal(next.run('getAccount().timer.remaining'), 1800);
  next.run('model.active = ""; persistWorkspace();');
  const signedOut = openApp(storage);
  assert.match(signedOut.screen(), /Welcome back/);
  assert.equal(await signedOut.submit('login', { email, password: 'SampleOnly123' }), '');
  signedOut.navigate('focus');
  assert.match(signedOut.screen(), /Review notes/);
});

test('task storage failure retains the draft and retry creates exactly one task', async () => {
  const store = workspace();
  const app = openApp(store.storage);
  app.run('model.demo = sampleAccount(); signIn(demo, false);');
  app.navigate('focus');
  const draft = { title: 'Draft due today', priority: 'Medium', description: 'Two pages', due: '2026-12-06' };
  store.failWrites(true);
  assert.match(await app.submit('task', draft), /Your draft is still here/);
  assert.equal(app.run('form.values.description'), 'Two pages');
  assert.equal(app.run('getAccount().tasks.some(task => task.title === form.values.title)'), false);
  store.failWrites(false);
  assert.equal(await app.submit('task', draft), '');
  const next = openApp(store.storage);
  assert.equal(next.run('getAccount().tasks.filter(task => task.title === "Draft due today").length'), 1);
});

test('Spotify playlist persists, opens separately, and can be removed while timing', async () => {
  const { storage } = workspace();
  const app = openApp(storage);
  app.run('model.demo = sampleAccount(); signIn(demo, false); getAccount().settings.sound = false;');
  app.navigate('focus');
  app.run('timerAction(getAccount(), "start");');
  const endsAt = app.run('getAccount().timer.endsAt');

  const playlist = 'https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO';
  assert.equal(await app.submit('spotify-playlist', { playlist: playlist + '?si=example' }), '');
  const next = openApp(storage, true);
  assert.match(next.screen(), /href="https:\/\/open.spotify.com\/playlist\/37i9dQZF1DX4sWSpwq3LiO" target="_blank" rel="noopener noreferrer"/);
  assert.equal(next.run('getAccount().timer.endsAt'), endsAt);
  assert.equal(await next.submit('spotify-playlist', { playlist }, { value: 'remove' }), '');
  const afterRemoval = openApp(storage, true);
  assert.match(afterRemoval.screen(), /Add Spotify playlist/);
  assert.equal(afterRemoval.run('getAccount().timer.endsAt'), endsAt);
});
