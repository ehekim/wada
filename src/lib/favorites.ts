import type { FavoriteItem, WadaDecision } from '../types';
import { decisionKey } from './wada';

const STORAGE_KEY = 'wada.favorites.v2';

export function loadFavorites(): FavoriteItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is FavoriteItem =>
        Boolean(item) &&
        typeof item.key === 'string' &&
        (item.mode === 'mono' || item.mode === 'combo') &&
        typeof item.id === 'number'
    );
  } catch {
    return [];
  }
}

export function saveFavorites(items: FavoriteItem[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota / private mode failures silently
  }
}

export function toggleFavoriteItem(
  items: FavoriteItem[],
  decision: WadaDecision,
  query?: string
): FavoriteItem[] {
  const key = decisionKey(decision);
  const exists = items.some((i) => i.key === key);
  const next = exists
    ? items.filter((i) => i.key !== key)
    : [
        {
          key,
          mode: decision.mode,
          id: decision.id,
          query: query?.trim() || undefined,
          reason: decision.reason?.trim() || undefined,
          savedAt: Date.now(),
        },
        ...items,
      ];
  saveFavorites(next);
  return next;
}
