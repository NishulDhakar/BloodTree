import { parseRepository } from './github.js';
import type { AnalysisRequest, InputFile, WorkerReply } from './protocol.js';

const picker = document.querySelector<HTMLInputElement>('#picker')!;
const activity = document.querySelector<HTMLElement>('#activity')!;
const frame = document.querySelector<HTMLIFrameElement>('#report')!;
const empty = document.querySelector<HTMLElement>('#empty')!;
const cancel = document.querySelector<HTMLButtonElement>('#cancel')!;
const template = fetch('./report.html').then(response => response.ok ? response.text() : null).catch(() => null);

let worker: Worker | undefined;
let generation = 0;

function stop() {
  generation++;
  worker?.terminate();
  worker = undefined;
  cancel.hidden = true;
}

function run(request: AnalysisRequest | Promise<AnalysisRequest>) {
  stop();
  const job = generation;
  cancel.hidden = false;
  activity.textContent = 'Reading project…';

  Promise.resolve(request).then(input => {
    if (job !== generation) return;
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.onerror = () => {
      if (job !== generation) return;
      stop();
      activity.textContent = 'Could not start the analysis worker.';
    };
    worker.onmessage = async (event: MessageEvent<WorkerReply>) => {
      if (job !== generation) return;
      const message = event.data;
      if (message.type === 'report') {
        const html = await template;
        if (job !== generation) return;
        stop();
        if (!html) {
          activity.textContent = 'Could not load the graph viewer.';
          return;
        }
        frame.srcdoc = html.replace('__BLOODTREE_REPORT__', () => message.report.replaceAll('<', '\\u003c'));
        frame.hidden = false;
        empty.hidden = true;
        const privacy = input.github ? 'Public files fetched from GitHub' : 'Source files stayed on this device';
        const skipped = message.skipped ? ` · ${message.skipped} files skipped during import` : '';
        activity.textContent = `Analyzed in ${Math.round(message.elapsed)} ms · ${privacy}${skipped}.`;
      } else {
        if (message.type === 'error') stop();
        activity.textContent = message.text;
      }
    };
    worker.postMessage(input);
  }).catch(error => {
    if (job !== generation) return;
    stop();
    activity.textContent = error instanceof Error ? error.message : 'Could not read the folder.';
  });
}

const githubForm = document.querySelector<HTMLFormElement>('#github-form')!;
const repositoryInput = document.querySelector<HTMLInputElement>('#repository-url')!;
repositoryInput.addEventListener('input', () => repositoryInput.setCustomValidity(''));
githubForm.addEventListener('submit', event => {
  event.preventDefault();
  try {
    const github = parseRepository(repositoryInput.value);
    run({ name: `${github.owner}/${github.repo}`, github });
  } catch (error) {
    repositoryInput.setCustomValidity((error as Error).message);
    repositoryInput.reportValidity();
  }
});

document.querySelector('#open')!.addEventListener('click', () => picker.click());
document.querySelector('#sample')!.addEventListener('click', () => run({ name: 'Cycle sample' }));
cancel.addEventListener('click', () => {
  stop();
  activity.textContent = 'Analysis canceled.';
});
picker.addEventListener('change', () => {
  const chosen = Array.from(picker.files ?? []);
  picker.value = '';
  if (!chosen.length) return;
  const first = chosen[0].webkitRelativePath || chosen[0].name;
  run({
    name: first.includes('/') ? first.split('/')[0] : 'Local project',
    files: chosen.map(body => ({
      path: body.webkitRelativePath ? body.webkitRelativePath.split('/').slice(1).join('/') : body.name,
      body,
    })),
  });
});

let dragDepth = 0;
document.addEventListener('dragenter', event => {
  if (!event.dataTransfer?.types.includes('Files')) return;
  event.preventDefault();
  dragDepth++;
  document.body.classList.add('dragging');
});
document.addEventListener('dragover', event => {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
});
document.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) document.body.classList.remove('dragging');
});
document.addEventListener('drop', event => {
  event.preventDefault();
  dragDepth = 0;
  document.body.classList.remove('dragging');
  if (!event.dataTransfer) return;
  const entries = Array.from(event.dataTransfer.items, item => item.webkitGetAsEntry?.()).filter((entry): entry is FileSystemEntry => Boolean(entry));
  const ordinary = Array.from(event.dataTransfer.files);
  run(readDrop(entries, ordinary));
});

async function readDrop(entries: FileSystemEntry[], ordinary: File[]): Promise<AnalysisRequest> {
  const root = entries.length === 1 && entries[0].isDirectory ? entries[0] : undefined;
  const files: InputFile[] = [];
  const pending = entries.map(entry => ({ entry, path: entry === root ? '' : entry.name }));
  while (pending.length) {
    const { entry, path } = pending.pop()!;
    if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      while (true) {
        const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
        if (!batch.length) break;
        for (const child of batch) pending.push({ entry: child, path: path ? path + '/' + child.name : child.name });
      }
    } else if (entry.isFile) {
      const body = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
      files.push({ path, body });
    }
  }
  if (!entries.length) {
    for (const body of ordinary) files.push({ path: body.name, body });
  }
  if (!files.length) throw new Error('No readable files were found. Try Open folder.');
  return { name: root?.name ?? 'Dropped project', files };
}

run({ name: 'Cycle sample' });
