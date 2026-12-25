import rawData from '../data/wadaData.json';
import type { WadaColor, WadaCombination, WadaDecision } from '../types';

export const COLORS: WadaColor[] = rawData.colors as WadaColor[];
export const COMBINATIONS: WadaCombination[] = rawData.combinations as WadaCombination[];

const colorById = new Map<number, WadaColor>(COLORS.map((c) => [c.id, c]));
const comboById = new Map<number, WadaCombination>(COMBINATIONS.map((c) => [c.id, c]));

export function getColorById(id: number): WadaColor | undefined {
  return colorById.get(id);
}

export function getCombinationById(id: number): WadaCombination | undefined {
  return comboById.get(id);
}

export function getColorsForDecision(decision: WadaDecision): WadaColor[] {
  if (decision.mode === 'mono') {
    const color = getColorById(decision.id);
    return color ? [color] : [];
  }
  const combo = getCombinationById(decision.id);
  if (!combo) return [];
  return combo.colorIds
    .map((cid) => getColorById(cid))
    .filter((c): c is WadaColor => Boolean(c));
}

export function formatRgb(rgb: [number, number, number]): string {
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

export function decisionKey(decision: WadaDecision): string {
  return `${decision.mode}:${decision.id}`;
}
