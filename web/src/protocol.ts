import type { GitHubRepository } from './github.js';

export interface InputFile {
  path: string;
  body: Blob;
}

export interface AnalysisRequest {
  name: string;
  files?: InputFile[];
  github?: GitHubRepository;
}

export type WorkerReply =
  | { type: 'progress' | 'error'; text: string }
  | { type: 'report'; report: string; elapsed: number; skipped: number };
