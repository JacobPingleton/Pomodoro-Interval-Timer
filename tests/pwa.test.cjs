'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const dist = path.join(__dirname, '..', 'dist');
const scope = 'https://example.test/Pomodoro-Interval-Timer/';

test('built app launches under the GitHub Pages subpath with real install icons', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(dist, 'manifest.webmanifest'), 'utf8'));
  assert.equal(new URL(manifest.start_url, scope).href, scope);
  assert.equal(new URL(manifest.scope, scope).href, scope);
  assert.equal(manifest.display, 'standalone');
  const [packagingIcon, ...localIcons] = manifest.icons;
  const iconUrl = new URL(packagingIcon.src);
  assert.equal(iconUrl.origin, 'https://raw.githubusercontent.com');
  assert.equal(packagingIcon.sizes, '512x512');
  const localIcon = localIcons.find(icon => icon.sizes === packagingIcon.sizes);
  assert.ok(localIcon, 'Keep a local icon for browser installation');
  assert.ok(iconUrl.pathname.endsWith('/' + localIcon.src));
  for (const { src, sizes } of localIcons) {
    const png = fs.readFileSync(path.join(dist, src));
    assert.equal(png.subarray(12, 16).toString(), 'IHDR');
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes);
  }
  const standalone = fs.readFileSync(path.join(dist, 'Interval_Final_Standalone.html'), 'utf8');
  assert.doesNotMatch(standalone, /(?:href|src)="(?:manifest\.webmanifest|pwa\.js)"/);
});

test('service worker serves the cached app offline and leaves Spotify alone', async () => {
  const listeners = new Map();
  const entries = new Map();
  const context = vm.createContext({
    self: {
      registration: { scope },
      addEventListener: (type, handler) => listeners.set(type, handler),
    },
    caches: {
      open: async () => ({
        addAll: async files => files.forEach(file => entries.set(file, { url: file })),
        match: async file => entries.get(typeof file === 'string' ? file : file.url),
      }),
    },
    URL, Response,
    fetch: async () => { throw new Error('Offline'); },
  });
  vm.runInContext(fs.readFileSync(path.join(dist, 'sw.js'), 'utf8'), context);
  let work;
  listeners.get('install')({ waitUntil: promise => { work = promise; } });
  await work;

  function handle(request) {
    let result;
    listeners.get('fetch')({ request, respondWith: promise => { result = promise; } });
    return result;
  }
  const home = await handle({ method: 'GET', mode: 'navigate', url: scope });
  assert.equal(home.url, scope + 'index.html');
  const script = await handle({ method: 'GET', url: scope + 'app.js' });
  assert.equal(script.url, scope + 'app.js');
  assert.equal(handle({ method: 'GET', url: 'https://open.spotify.com/playlist/example' }), undefined);
});
