import type { WadaColor } from '../types';

export interface ProportionSegment {
  hex: string;
  pct: number;
  label: string;
}

export interface ContextRoles {
  bg: string;
  fg: string;
  accent: string;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [clampByte(r), clampByte(g), clampByte(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  ratio: number
): [number, number, number] {
  return [
    clampByte(a[0] * (1 - ratio) + b[0] * ratio),
    clampByte(a[1] * (1 - ratio) + b[1] * ratio),
    clampByte(a[2] * (1 - ratio) + b[2] * ratio),
  ];
}

function relativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: [number, number, number], b: [number, number, number]): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

const IVORY_RGB: [number, number, number] = [244, 241, 234];
const INK_RGB: [number, number, number] = [26, 25, 23];

export function computeProportions(colors: WadaColor[]): ProportionSegment[] {
  if (colors.length === 0) return [];

  if (colors.length === 1) {
    const base = colors[0];
    const softTone = mixRgb(base.rgb, IVORY_RGB, 0.45);
    const deepTone = mixRgb(base.rgb, INK_RGB, 0.35);
    return [
      { hex: base.hex, pct: 60, label: '60%' },
      { hex: rgbToHex(...softTone), pct: 30, label: '30%' },
      { hex: rgbToHex(...deepTone), pct: 10, label: '10%' },
    ];
  }

  if (colors.length === 2) {
    return [
      { hex: colors[0].hex, pct: 65, label: '65%' },
      { hex: colors[1].hex, pct: 35, label: '35%' },
    ];
  }

  if (colors.length === 3) {
    return [
      { hex: colors[0].hex, pct: 60, label: '60%' },
      { hex: colors[1].hex, pct: 30, label: '30%' },
      { hex: colors[2].hex, pct: 10, label: '10%' },
    ];
  }

  // 4-color balanced distribution
  return [
    { hex: colors[0].hex, pct: 50, label: '50%' },
    { hex: colors[1].hex, pct: 25, label: '25%' },
    { hex: colors[2].hex, pct: 15, label: '15%' },
    { hex: colors[3].hex, pct: 10, label: '10%' },
  ];
}

export function deriveContextRoles(colors: WadaColor[]): ContextRoles {
  if (colors.length === 0) {
    return { bg: '#F4F1EA', fg: '#1A1917', accent: '#6E6A63' };
  }

  const primary = colors[0];
  const bg = primary.hex;

  // Pick highest-contrast foreground among remaining palette colors; fall back to ink/ivory if needed
  let bestFgColor: WadaColor | null = null;
  let bestContrast = 0;

  for (let i = 1; i < colors.length; i++) {
    const ratio = contrastRatio(primary.rgb, colors[i].rgb);
    if (ratio > bestContrast) {
      bestContrast = ratio;
      bestFgColor = colors[i];
    }
  }

  let fg: string;
  if (bestFgColor && bestContrast >= 3.2) {
    fg = bestFgColor.hex;
  } else {
    const inkRatio = contrastRatio(primary.rgb, INK_RGB);
    const ivoryRatio = contrastRatio(primary.rgb, IVORY_RGB);
    fg = inkRatio >= ivoryRatio ? '#1A1917' : '#F4F1EA';
  }

  // Pick accent: prefer a color distinct from bg and fg
  let accent: string;
  const remaining = colors.slice(1).filter((c) => c.hex !== fg);
  if (remaining.length > 0) {
    accent = remaining[remaining.length - 1].hex;
  } else if (colors.length > 1) {
    accent = colors[colors.length - 1].hex;
  } else {
    // Mono: subtle tonal accent shifted toward ink or ivory
    const shiftTarget = contrastRatio(primary.rgb, INK_RGB) >= contrastRatio(primary.rgb, IVORY_RGB)
      ? INK_RGB
      : IVORY_RGB;
    accent = rgbToHex(...mixRgb(primary.rgb, shiftTarget, 0.35));
  }

  return { bg, fg, accent };
}

export function formatHexList(colors: WadaColor[]): string {
  return colors.map((c) => c.hex).join(', ');
}

export function formatCssVariables(colors: WadaColor[]): string {
  const roles = deriveContextRoles(colors);
  return `:root {\n  --bg: ${roles.bg};\n  --fg: ${roles.fg};\n  --accent: ${roles.accent};\n}`;
}
