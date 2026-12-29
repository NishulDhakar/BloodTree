import { readFileSync, writeFileSync } from 'node:fs';
const wasm = [...readFileSync(new URL('./smoke.wasm', import.meta.url))];
writeFileSync(new URL('./browser.html', import.meta.url), `<!doctype html><meta charset="utf-8"><pre>pending</pre><script>
try {
  const module = new WebAssembly.Module(new Uint8Array(${JSON.stringify(wasm)}));
  const e = new WebAssembly.Instance(module).exports;
  e.__wasm_call_ctors?.();
  const data = new TextEncoder().encode('import "./one";\\nexport {};');
  const input = e.blood_alloc(data.length, 16) >>> 0;
  const output = e.blood_alloc(256, 16) >>> 0;
  new Uint8Array(e.memory.buffer, input, data.length).set(data);
  const size = e.inspect_source(input, data.length, output, 256);
  const summary = JSON.parse(new TextDecoder().decode(new Uint8Array(e.memory.buffer, output, size)));
  e.blood_free(output, 256);
  e.blood_free(input, data.length);
  if (summary.lines !== 2 || summary.bytes !== data.length) throw Error(JSON.stringify(summary));
  document.querySelector('pre').textContent = 'PASS ' + JSON.stringify(summary);
} catch (err) {
  document.querySelector('pre').textContent = 'FAIL ' + err;
}
</script>`);
