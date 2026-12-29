import { label } from './format.mjs';

const entries = new Map([['ash', { key: 'ash', name: 'Ash' }]]);

export function lookup(key) {
  return entries.get(key);
}

export function labels() {
  return Array.from(entries.values(), label);
}
