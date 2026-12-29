import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
const browser = await chromium.launch({channel: 'chrome', headless: true});
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => requests.push([request.method(), request.url()]));
  await page.goto(process.argv[2] ?? 'http://127.0.0.1:8765');
  const report = page.frameLocator('#report');
  await report.locator('#stats .metric').first().waitFor({timeout: 10000});
  const payload = () => report.locator('#report-data').textContent().then(JSON.parse);
  const sample = await payload();
  assert.equal(sample.metrics.files, 3);
  assert.deepEqual(sample.directories, ['.', 'src']);
  const view = report.locator('#view');
  const output = report.locator('#output');
  await view.selectOption('ascii');
  assert.match(await output.innerText(), /[|]-- catalog.mjs/);
  await view.selectOption('emoji');
  assert.match(await output.innerText(), /📄 format.mjs/);
  await view.selectOption('mermaid');
  assert.equal(await output.locator('button').count(), 5);
  await report.locator('#source').click();
  assert.match(await output.innerText(), /dir1 --> file0/);
  await view.selectOption('galaxy');
  assert.ok(await report.locator('.galaxy canvas').isVisible());
  await view.selectOption('interactive');
  const language = report.locator('.language-row').first();
  await language.click();
  assert.equal(await report.locator('#language').inputValue(), 'JavaScript');
  await language.click();
  assert.equal(await report.locator('#language').inputValue(), '');
  assert.equal(sample.metrics.cycles, 1);
  await report.getByRole('button', {name:'Cycles',exact:true}).click();
  assert.equal(await report.locator('#cycles').getAttribute('aria-pressed'), 'true');
  await report.getByRole('button', {name:'Directories',exact:true}).click();
  await report.getByRole('button', {name:'Files',exact:true}).click();
  await report.locator('#search').fill('catalog');
  await report.getByRole('button', { name: 'catalog.mjs', exact: true }).click();
  assert.match(await report.locator('#details').innerText(), /catalog\.mjs/);
  await report.getByRole('button', {name:'Zoom in',exact:true}).click();
  await report.locator('#language').selectOption('JavaScript');
  assert.match(await report.locator('#status').innerText(), /^1 file/);
  console.log('Sample and graph interaction checks passed');
  for (const folder of process.argv.slice(3)) {
    const previous = (await payload()).repository;
    await page.locator('#picker').setInputFiles(folder);
    await report.locator('#repo').filter({hasText: folder.split('/').at(-1)}).waitFor({timeout: 45000});
    const {repository, metrics} = await payload();
    assert.notEqual(repository, previous);
    assert.ok(metrics.files > 0);
    console.log(JSON.stringify({repository, files:metrics.files, lines:metrics.lines, edges:metrics.internal, cycles:metrics.cycles, status:await page.locator('#activity').innerText()}));
  }
  await page.locator('header').evaluate(header => {
    const sources = {
      'index.ts': 'import "./util.js"\nimport "external"\n',
      'util.ts': 'import "./index"\n',
      'app.py': 'import helper\n',
      'helper.py': 'print("sample")\n',
      'node_modules/skip.js': 'import "skip"\n',
      '<script>.js': 'export {};\n',
    };
    const items = Object.entries(sources).map(([name, contents]) => ({
      webkitGetAsEntry: () => ({
        name,
        isFile: true,
        file: resolve => resolve(new File([contents], name)),
      }),
    }));
    const event = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: { items, files: [] } });
    header.dispatchEvent(event);
  });
  await report.locator('#repo').filter({ hasText: 'Dropped project' }).waitFor();
  const dropped = await payload();
  assert.equal(dropped.metrics.files, 5);
  assert.equal(dropped.metrics.internal, 3);
  assert.equal(dropped.metrics.external, 1);
  assert.equal(dropped.metrics.cycles, 1);
  assert.ok(dropped.files.some(file => file.path === '<script>.js'));
  assert.ok(requests.every(([method, url]) => method === 'GET' && new URL(url).origin === new URL(page.url()).origin));

  if (process.env.BLOODTREE_TEST_GITHUB) {
    const githubInput = page.getByRole('textbox', { name: 'Public GitHub repository' });
    const submit = page.getByRole('button', { name: 'Analyze GitHub' });
    await githubInput.fill('https://example.com/NishulDhakar/BloodTree');
    await submit.click();
    assert.match(await githubInput.evaluate(input => input.validationMessage), /public GitHub repository/);
    await githubInput.fill('https://github.com/NishulDhakar/BloodTree');
    await submit.click();
    await report.locator('#repo').filter({ hasText: 'NishulDhakar/BloodTree' }).waitFor({ timeout: 45_000 });
    const github = await payload();
    assert.ok(github.metrics.files > 20);
    assert.ok(github.metrics.internal >= 3);
    assert.ok(github.metrics.cycles >= 1);
    assert.match(await page.locator('#activity').innerText(), /Public files fetched from GitHub/);
    assert.ok(requests.some(([, url]) => url.startsWith('https://raw.githubusercontent.com/')));
    console.log(`GitHub import passed with ${github.metrics.files} files and ${github.metrics.internal} dependency edges`);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
