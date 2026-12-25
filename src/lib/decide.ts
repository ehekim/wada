import type { Lang, WadaDecision } from '../types';
import { COLORS, COMBINATIONS, getColorById, getCombinationById } from './wada';

// Set VITE_WORKER_URL in .env to override the default deployed worker
export const WORKER_URL =
  (import.meta.env.VITE_WORKER_URL as string | undefined)?.trim() ||
  'https://wada-api.ehekim-wada.workers.dev/decide';

const REQUEST_TIMEOUT_MS = 4000;

const MONO_HINTS = [
  'fincan',
  'kupa',
  'bardak',
  'vazo',
  'kase',
  'tabak',
  'çaydanlık',
  'tava',
  'tencere',
  'gömlek',
  'kazak',
  'palto',
  'ceket',
  'defter',
  'duvar',
  'koltuk',
  'sandalye',
  'masa',
  'lamba',
  'taş',
  'seramik',
  'beton',
  'keten',
  'deri',
  'cup',
  'mug',
  'vase',
  'bowl',
  'plate',
  'kettle',
  'pan',
  'shirt',
  'coat',
  'sweater',
  'notebook',
  'wall',
  'chair',
  'table',
  'lamp',
  'ceramic',
  'stoneware',
  'linen',
  'leather',
  'concrete',
  'single',
  'tek',
  'yalın',
  'mono',
];

const COMBO_HINTS = [
  'arayüz',
  'uygulama',
  'web',
  'site',
  'afiş',
  'poster',
  'ambalaj',
  'kutu',
  'etiket',
  'marka',
  'logo',
  'kitap',
  'dergi',
  'kapak',
  'oda',
  'salon',
  'mutfak',
  'kafe',
  'mekan',
  'sunum',
  'ui',
  'app',
  'website',
  'packaging',
  'label',
  'brand',
  'editorial',
  'magazine',
  'cover',
  'interior',
  'room',
  'cafe',
  'kitchen',
  'deck',
  'palette',
  'palet',
];

function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function normalizeQuery(query: string): string {
  return query.trim().toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ');
}

export function decideOffline(query: string, excludeIds: number[] = []): WadaDecision {
  const normalized = normalizeQuery(query);
  const hash = fnv1a(normalized);
  const hash2 = fnv1a(`wada:${normalized}`);
  const excludeSet = new Set(excludeIds);

  const hasMonoHint = MONO_HINTS.some((w) => normalized.includes(w));
  const hasComboHint = COMBO_HINTS.some((w) => normalized.includes(w));

  let mode: 'mono' | 'combo';
  if (hasMonoHint && !hasComboHint) {
    mode = 'mono';
  } else if (hasComboHint && !hasMonoHint) {
    mode = 'combo';
  } else {
    // Deterministic ~35% mono, ~65% combo distribution
    mode = hash2 % 100 < 35 ? 'mono' : 'combo';
  }

  if (mode === 'mono') {
    const start = hash % COLORS.length;
    for (let step = 0; step < COLORS.length; step++) {
      const color = COLORS[(start + step) % COLORS.length];
      if (!excludeSet.has(color.id)) {
        return { mode: 'mono', id: color.id };
      }
    }
    return { mode: 'mono', id: COLORS[start].id };
  }

  const start = hash % COMBINATIONS.length;
  for (let step = 0; step < COMBINATIONS.length; step++) {
    const combo = COMBINATIONS[(start + step) % COMBINATIONS.length];
    if (!excludeSet.has(combo.id)) {
      return { mode: 'combo', id: combo.id };
    }
  }
  return { mode: 'combo', id: COMBINATIONS[start].id };
}

function validateRemoteDecision(raw: unknown, excludeSet: Set<number>): WadaDecision | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const mode = obj.mode;
  const id = typeof obj.id === 'number' ? Math.trunc(obj.id) : Number.parseInt(String(obj.id), 10);
  const reason =
    typeof obj.reason === 'string' && obj.reason.trim().length > 0
      ? obj.reason.trim()
      : undefined;

  if (!Number.isInteger(id)) return null;
  if (excludeSet.has(id)) return null;

  if (mode === 'mono' && getColorById(id)) {
    return reason ? { mode: 'mono', id, reason } : { mode: 'mono', id };
  }
  if (mode === 'combo' && getCombinationById(id)) {
    return reason ? { mode: 'combo', id, reason } : { mode: 'combo', id };
  }
  return null;
}

export async function decideColor(
  query: string,
  lang: Lang = 'tr',
  excludeIds: number[] = []
): Promise<WadaDecision> {
  const trimmed = query.trim();
  if (!trimmed) {
    return decideOffline('wada', excludeIds);
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return decideOffline(trimmed, excludeIds);
  }

  const excludeSet = new Set(excludeIds);
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const bodyPayload: { query: string; lang: Lang; excludeIds?: number[] } = {
      query: trimmed,
      lang,
    };
    if (excludeIds.length > 0) {
      bodyPayload.excludeIds = excludeIds;
    }

    const res = await fetch(WORKER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyPayload),
      signal: controller.signal,
    });

    if (!res.ok) {
      return decideOffline(trimmed, excludeIds);
    }

    const data: unknown = await res.json();
    const valid = validateRemoteDecision(data, excludeSet);
    return valid ?? decideOffline(trimmed, excludeIds);
  } catch {
    return decideOffline(trimmed, excludeIds);
  } finally {
    window.clearTimeout(timeoutId);
  }
}
