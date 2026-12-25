import type { WadaColor, WadaDecision } from '../types';
import { computeProportions } from './palette';

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

export async function exportPaletteCardPng(
  decision: WadaDecision,
  colors: WadaColor[],
  query?: string
): Promise<void> {
  const width = 1080;
  const height = 1350;
  const pad = 88;
  const contentW = width - pad * 2;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background (#F4F1EA)
  ctx.fillStyle = '#F4F1EA';
  ctx.fillRect(0, 0, width, height);

  // Header: WADA  /  No. XXX
  const refText =
    decision.mode === 'combo'
      ? `No. ${String(decision.id).padStart(3, '0')}`
      : `No. ${String(decision.id).padStart(3, '0')} · MONO`;

  ctx.fillStyle = '#1A1917';
  ctx.font = '500 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText('WADA', pad, pad);

  ctx.fillStyle = '#6E6A63';
  ctx.font = '400 24px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  const refMetrics = ctx.measureText(refText);
  ctx.fillText(refText, width - pad - refMetrics.width, pad + 2);

  // Query title (if present)
  let y = pad + 84;
  const cleanQuery = query?.trim();
  if (cleanQuery) {
    ctx.fillStyle = '#1A1917';
    ctx.font = '400 42px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const qLines = wrapLines(ctx, cleanQuery, contentW, 2);
    for (const line of qLines) {
      ctx.fillText(line, pad, y);
      y += 54;
    }
    y += 28;
  }

  // Color swatches
  const count = colors.length;
  const gap = 36;
  const availableH = 660;
  const swatchH =
    count === 1 ? 420 : Math.min(200, Math.floor((availableH - gap * (count - 1)) / count) - 44);

  for (const color of colors) {
    ctx.fillStyle = color.hex;
    ctx.fillRect(pad, y, contentW, swatchH);
    y += swatchH + 14;

    ctx.fillStyle = '#1A1917';
    ctx.font = '400 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(color.name, pad, y);

    ctx.fillStyle = '#6E6A63';
    ctx.font = '400 22px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    const hexW = ctx.measureText(color.hex).width;
    ctx.fillText(color.hex, width - pad - hexW, y + 2);

    y += 42;
  }

  // Proportion bar (60/30/10)
  const proportions = computeProportions(colors);
  if (proportions.length > 0) {
    const barY = Math.max(y + 12, height - pad - 170);
    const barH = 14;
    let barX = pad;
    for (const seg of proportions) {
      const segW = (contentW * seg.pct) / 100;
      ctx.fillStyle = seg.hex;
      ctx.fillRect(barX, barY, segW, barH);
      barX += segW;
    }

    // Reason text beneath proportion bar
    if (decision.reason) {
      ctx.fillStyle = '#6E6A63';
      ctx.font = '400 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      const rLines = wrapLines(ctx, decision.reason, contentW, 3);
      let ry = barY + 40;
      for (const line of rLines) {
        ctx.fillText(line, pad, ry);
        ry += 38;
      }
    }
  }

  const filename = `wada-${decision.mode}-${decision.id}.png`;

  const blob: Blob | null = await new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );

  if (blob && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const file = new File([blob], filename, { type: 'image/png' });
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: `Wada ${refText}`,
        });
        return;
      } catch {
        // User cancelled or share unsupported; fall back to download
      }
    }
  }

  const url = blob ? URL.createObjectURL(blob) : canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (blob) {
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
}
