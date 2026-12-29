import { lookup } from './catalog.mjs';

export function label(entry) {
  return entry?.name ?? 'Unknown';
}

export function labelFor(key) {
  return label(lookup(key));
}
