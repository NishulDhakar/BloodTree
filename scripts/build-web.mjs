import { cp, readFile, readdir, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const write = (path, data) => writeFile(new URL(path, root), data);
const ui = await read('src/report_ui.blood');
const parts = [...ui.matchAll(/pub const REPORT_(?:HEAD|TAIL): str = """\n([\s\S]*?)\n"""/g)];
if (parts.length !== 2) throw new Error('Expected two Blood report templates');
const styles = await read('web/report.css');
const head = parts[0][1].replace('</style>', styles + '</style>');
const tail = parts[1][1];
await write('web/dist/report.html', head + '__BLOODTREE_REPORT__' + tail);
const sample = await readdir(new URL('examples/cycle/src/', root));
const files = await Promise.all(sample.sort().map(async name => ({
  path: 'src/' + name,
  text: await read('examples/cycle/src/' + name),
})));
await write('web/dist/sample.json', JSON.stringify(files));
await Promise.all(['index.html', 'app.css', 'public/bloodtree.wasm'].map(path =>
  cp(new URL('web/' + path, root), new URL('web/dist/' + path.split('/').at(-1), root))));
await cp(new URL('THIRD-PARTY-NOTICES.md', root), new URL('web/dist/THIRD-PARTY-NOTICES.txt', root));
await cp(new URL('LICENSE', root), new URL('web/dist/LICENSE.txt', root));
