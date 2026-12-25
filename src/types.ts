export type Lang = 'tr' | 'en';

export interface WadaColor {
  id: number;
  name: string;
  hex: string;
  rgb: [number, number, number];
  combinations: number[];
}

export interface WadaCombination {
  id: number;
  colorIds: number[];
}

export interface WadaDecision {
  mode: 'mono' | 'combo';
  id: number;
  reason?: string;
}

export interface FavoriteItem {
  key: string; // e.g. "mono:42" or "combo:128"
  mode: 'mono' | 'combo';
  id: number;
  query?: string;
  reason?: string;
  savedAt: number;
}

export type ViewMode = 'home' | 'result' | 'favorites' | 'browse';
