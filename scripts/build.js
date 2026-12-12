const fs = require('node:fs');
const path = require('node:path');
const { isPublic } = require('../server');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
for (const entry of fs.readdirSync(root, { recursive: true })) {
    if (!isPublic(entry)) continue;
    const source = path.join(root, entry);
    if (!fs.statSync(source).isFile()) continue;
    fs.mkdirSync(path.dirname(path.join(out, entry)), { recursive: true });
    fs.copyFileSync(source, path.join(out, entry));
}
console.log('Site public préparé dans dist/');
