export interface GitHubRepository {
  owner: string;
  repo: string;
}

export interface SourceFile {
  path: string;
  size: number;
  read(): Promise<Uint8Array>;
}

export function parseRepository(value: string): GitHubRepository {
  const input = value.trim();
  const shorthand = /^[\w.-]+\/[\w.-]+$/.test(input);
  let url: URL;
  try {
    url = new URL(shorthand ? 'https://github.com/' + input : input);
  } catch {
    throw new Error('Enter a public GitHub repository URL or owner/repo.');
  }
  const path = url.pathname.match(/^\/([\w-]+)\/([\w.-]+)\/?$/);
  const repo = path?.[2].replace(/\.git$/i, '') ?? '';
  if (url.origin !== 'https://github.com' || url.username || url.password || !path ||
      !repo || repo === '.' || repo === '..') {
    throw new Error('Enter a public GitHub repository URL or owner/repo.');
  }
  return { owner: path[1], repo };
}

async function githubJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(30_000) });
  if (response.status === 403 || response.status === 429) {
    throw new Error('GitHub is limiting requests. Try again later or open a local checkout.');
  }
  if (response.status === 404) throw new Error('GitHub repository not found. Enter a public repository URL.');
  if (response.status === 409) throw new Error('This GitHub repository has no commits yet.');
  if (!response.ok) throw new Error(`GitHub returned HTTP ${response.status}. Try again later.`);
  return response.json();
}

export async function githubFiles({ owner, repo }: GitHubRepository): Promise<SourceFile[]> {
  const slug = `${owner}/${repo}`;
  const api = `https://api.github.com/repos/${slug}`;
  const head = await githubJson<{ sha: string; commit: { tree: { sha: string } } }>(api + '/commits/HEAD');
  const treeId = head.commit.tree.sha;
  if (![head.sha, treeId].every(sha => /^[a-f0-9]{40}$/.test(sha))) {
    throw new Error('GitHub returned an invalid commit or tree ID.');
  }
  const listing = await githubJson<{
    truncated: boolean;
    tree: { path: string; size?: number; type: string; mode: string }[];
  }>(`${api}/git/trees/${treeId}?recursive=1`);
  if (listing.truncated) {
    throw new Error('GitHub truncated this repository’s file list. Open a local checkout to analyze it.');
  }
  const raw = `https://raw.githubusercontent.com/${slug}/${head.sha}/`;
  return listing.tree.flatMap(file => {
    if (file.type !== 'blob' || !['100644', '100755'].includes(file.mode) ||
        file.size === undefined || !Number.isSafeInteger(file.size) || file.size < 0) return [];
    const size = file.size;
    return [{
      path: file.path,
      size,
      read: () => readRaw(raw + file.path.split('/').map(encodeURIComponent).join('/'), size),
    }];
  });
}

async function readRaw(url: string, size: number): Promise<Uint8Array> {
  const response = await fetch(url, { credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(20_000) });
  if (!response.ok || !response.body) throw new Error('GitHub file download failed.');
  const reader = response.body.getReader();
  const bytes = new Uint8Array(size);
  let offset = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > size) throw new Error('GitHub file exceeded its listed size.');
      bytes.set(value, offset);
      offset += value.length;
    }
    if (offset !== size) throw new Error('GitHub file size differed from the file list.');
    return bytes;
  } finally {
    await reader.cancel();
  }
}
