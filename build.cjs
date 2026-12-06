'use strict';

const fs = require('node:fs');
const path = require('node:path');

const project = __dirname;
const output = path.join(project, 'dist');
const read = (file) => fs.readFileSync(path.join(project, file), 'utf8');
const scripts = ['core.js', 'storage.js', 'app.js'];
const assets = [
  'index.html', 'style.css', ...scripts, 'pwa.js', 'sw.js', 'manifest.webmanifest',
  'icons/interval-192.png', 'icons/interval-512.png',
];
fs.mkdirSync(output, { recursive: true });

for (const file of assets) {
  const destination = path.join(output, file);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(path.join(project, file), destination);
}

const stylesheet = read('style.css');
if (/<\/style/i.test(stylesheet)) throw new Error('Unexpected style close tag');
let html = read('index.html')
  .replace('  <link rel="manifest" href="manifest.webmanifest">\n', '')
  .replace('  <script defer src="pwa.js"></script>\n', '')
  .replace(
    '  <link rel="stylesheet" href="style.css">',
    `  <style>\n${stylesheet}\n  </style>`,
  );
for (const file of scripts) html = html.replace(`  <script defer src="${file}"></script>\n`, '');
const scriptTags = scripts.map((file) => {
  const source = read(file);
  if (/<\/script/i.test(source)) throw new Error(`Unexpected script close tag in ${file}`);
  return `  <script>\n${source}\n  </script>`;
});
html = html.replace('</body>', () => `${scriptTags.join('\n')}\n</body>`);
fs.writeFileSync(path.join(output, 'Interval_Final_Standalone.html'), html);
