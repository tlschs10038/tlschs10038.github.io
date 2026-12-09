/**
 * Rulepack registry.
 *
 * Packs are static JSON so they can be bundled, cached offline, audited in a
 * pull request, and swapped without a code change. The order here is the order
 * users see in the picker.
 */

export const PACK_FILES = [
  { id: 'seoul', file: 'seoul.json' },
  { id: 'new-york-city', file: 'new-york-city.json' },
  { id: 'san-francisco', file: 'san-francisco.json' },
  { id: 'berlin', file: 'berlin.json' },
  { id: 'generic', file: 'generic.json' },
];

const cache = new Map();

export async function loadPack(id, baseUrl = new URL('../rulepacks/', import.meta.url)) {
  if (cache.has(id)) return cache.get(id);
  const entry = PACK_FILES.find((p) => p.id === id) || PACK_FILES.find((p) => p.id === 'generic');
  const url = new URL(entry.file, baseUrl);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load rulepack ${entry.id}: ${response.status}`);
  const pack = await response.json();
  cache.set(pack.id, pack);
  return pack;
}

export function clearPackCache() {
  cache.clear();
}
