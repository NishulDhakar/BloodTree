import { githubFiles, type SourceFile } from './github.js';
import type { AnalysisRequest, InputFile, WorkerReply } from './protocol.js';

interface Engine extends WebAssembly.Exports {
  memory: WebAssembly.Memory;
  __wasm_call_ctors: () => void;
  blood_alloc: (size: number, alignment: number) => number;
  blood_free: (address: number, size: number) => void;
  bt_accept: (address: number, size: number) => number;
  bt_analyze: (address: number, size: number) => number;
}

const utf8 = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const maxFileBytes = 2 * 1024 * 1024;
const maxProjectBytes = 96 * 1024 * 1024;
const maxFiles = 20_000;

function reply(message: WorkerReply) {
  self.postMessage(message);
}

async function analyze(request: AnalysisRequest) {
  let engine: Engine;
  let report: string | undefined;
  const moduleResponse = await fetch('./bloodtree.wasm');
  if (!moduleResponse.ok) throw new Error('Unable to load the Blood engine.');
  const module = await WebAssembly.compile(await moduleResponse.arrayBuffer());
  const { exports } = await WebAssembly.instantiate(module, {
    env: {
      getentropy(address: number, size: number) {
        crypto.getRandomValues(new Uint8Array(engine.memory.buffer, address >>> 0, size >>> 0));
        return 0;
      },
      bt_report(address: number, size: number) {
        report = decoder.decode(new Uint8Array(engine.memory.buffer, address >>> 0, size >>> 0));
      },
    },
  });
  engine = exports as Engine;
  engine.__wasm_call_ctors();
  let inputs: SourceFile[];
  if (request.github) {
    reply({ type: 'progress', text: 'Reading the GitHub repository…' });
    inputs = await githubFiles(request.github);
  } else {
    const files = request.files ?? await loadSample();
    inputs = files.map(({ path, body }) => ({
      path, size: body.size, read: async () => new Uint8Array(await body.arrayBuffer()),
    }));
  }
  const name = utf8.encode(request.name);
  const accepted: { path: Uint8Array; read: SourceFile['read'] }[] = [];
  let total = 8 + name.length;
  let skipped = 0;

  function allocate(size: number) {
    const address = engine.blood_alloc(size, 16) >>> 0;
    if (!address) throw new Error('The Blood engine ran out of memory.');
    return address;
  }

  const scratch = allocate(4096);
  try {
    for (const entry of inputs) {
      const path = utf8.encode(entry.path);
      if (path.length > 4096) { skipped++; continue; }
      new Uint8Array(engine.memory.buffer, scratch, path.length).set(path);
      if (!engine.bt_accept(scratch, path.length)) continue;
      const size = 8 + path.length + entry.size;
      if (entry.size > maxFileBytes || total + size > maxProjectBytes || accepted.length === maxFiles) {
        skipped++;
        continue;
      }
      accepted.push({ path, read: entry.read });
      total += size;
    }
  } finally {
    engine.blood_free(scratch, 4096);
  }

  const address = allocate(total);
  let position = 0;
  let written = 0;
  function putLength(value: number) {
    new DataView(engine.memory.buffer).setUint32(address + position, value, true);
    position += 4;
  }
  function put(data: Uint8Array) {
    new Uint8Array(engine.memory.buffer, address + position, data.length).set(data);
    position += data.length;
  }
  try {
    putLength(name.length);
    put(name);
    putLength(skipped);
    const batchSize = request.github ? 8 : 1;
    for (let offset = 0; offset < accepted.length; offset += batchSize) {
      const batch = accepted.slice(offset, offset + batchSize);
      const results = await Promise.allSettled(batch.map(file => file.read()));
      for (const [index, outcome] of results.entries()) {
        if (outcome.status === 'rejected') {
          skipped++;
          continue;
        }
        const { path } = batch[index];
        const data = outcome.value;
        putLength(path.length);
        put(path);
        putLength(data.length);
        put(data);
        written++;
      }
      const processed = offset + batch.length;
      if (request.github || processed % 100 === 0) {
        reply({ type: 'progress', text: `Read ${processed} of ${accepted.length} files…` });
      }
    }
    if (request.github && accepted.length > 0 && written === 0) {
      throw new Error('Could not download repository files from GitHub. Try again or open a local checkout.');
    }
    new DataView(engine.memory.buffer).setUint32(address + 4 + name.length, skipped, true);
    reply({ type: 'progress', text: `Analyzing ${written} files in Blood…` });
    const start = performance.now();
    const result = engine.bt_analyze(address, position);
    if (result || report === undefined) throw new Error('The Blood engine could not analyze this folder.');
    reply({ type: 'report', report, elapsed: performance.now() - start, skipped });
  } finally {
    engine.blood_free(address, total);
  }
}

async function loadSample(): Promise<InputFile[]> {
  const response = await fetch('./sample.json');
  if (!response.ok) throw new Error('Unable to load the sample project.');
  const data: { path: string; text: string }[] = await response.json();
  return data.map(file => ({ path: file.path, body: new Blob([file.text]) }));
}

self.onmessage = (event: MessageEvent<AnalysisRequest>) => {
  analyze(event.data).catch(error => reply({
    type: 'error',
    text: error instanceof Error ? error.message : 'Analysis failed.',
  }));
};
