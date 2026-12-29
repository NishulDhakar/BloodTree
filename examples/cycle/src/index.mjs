import { lookup } from './catalog.mjs';
import { label } from './format.mjs';

export function describe(key) {
  return label(lookup(key));
}
