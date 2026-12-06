import { BrushShape, Point2D, ResampleMethod, SelectionState } from '../types/editor';
import { clamp, hexToRgb, rgbToHsv, hsvToRgb } from './color';

export function createCanvas(width: number, height: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width));
  c.height = Math.max(1, Math.round(height));
  return c;
}

export function cloneCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const c = createCanvas(source.width, source.height);
  const ctx = c.getContext('2d');
  if (ctx) ctx.drawImage(source, 0, 0);
  return c;
}

export function isPointInSelection(
  x: number,
  y: number,
  selection: SelectionState | null,
  docWidth: number
): boolean {
  if (!selection) return true;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const { bounds } = selection;
  if (ix < bounds.x || iy < bounds.y || ix >= bounds.x + bounds.width || iy >= bounds.y + bounds.height) {
    return false;
  }
  if (selection.type === 'box') return true;
  if (selection.type === 'sphere') {
    const rx = bounds.width / 2;
    const ry = bounds.height / 2;
    if (rx <= 0 || ry <= 0) return false;
    const cx = bounds.x + rx;
    const cy = bounds.y + ry;
    const dx = (ix + 0.5 - cx) / rx;
    const dy = (iy + 0.5 - cy) / ry;
    return dx * dx + dy * dy <= 1;
  }
  if (selection.mask) {
    const idx = iy * docWidth + ix;
    return (selection.mask[idx] ?? 0) > 127;
  }
  return true;
}

export function rasterizePolygonSelection(
  polygon: Point2D[],
  docWidth: number,
  docHeight: number
): SelectionState | null {
  if (polygon.length < 3) return null;
  const temp = createCanvas(docWidth, docHeight);
  const ctx = temp.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(polygon[0].x, polygon[0].y);
  for (let i = 1; i < polygon.length; i++) {
    ctx.lineTo(polygon[i].x, polygon[i].y);
  }
  ctx.closePath();
  ctx.fill();

  const img = ctx.getImageData(0, 0, docWidth, docHeight);
  const mask = new Uint8ClampedArray(docWidth * docHeight);
  let minX = docWidth;
  let minY = docHeight;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < docHeight; y++) {
    for (let x = 0; x < docWidth; x++) {
      const a = img.data[(y * docWidth + x) * 4 + 3];
      if (a > 64) {
        mask[y * docWidth + x] = 255;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  return {
    type: 'custom',
    polygon,
    mask,
    bounds: { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
  };
}

export function applySelectionClip(
  ctx: CanvasRenderingContext2D,
  selection: SelectionState | null
): boolean {
  if (!selection) return false;
  ctx.save();
  ctx.beginPath();
  if (selection.type === 'box') {
    ctx.rect(selection.bounds.x, selection.bounds.y, selection.bounds.width, selection.bounds.height);
    ctx.clip();
    return true;
  }
  if (selection.type === 'sphere') {
    const rx = selection.bounds.width / 2;
    const ry = selection.bounds.height / 2;
    ctx.ellipse(selection.bounds.x + rx, selection.bounds.y + ry, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
    ctx.clip();
    return true;
  }
  if (selection.type === 'custom' && selection.polygon && selection.polygon.length >= 3) {
    ctx.moveTo(selection.polygon[0].x, selection.polygon[0].y);
    for (let i = 1; i < selection.polygon.length; i++) {
      ctx.lineTo(selection.polygon[i].x, selection.polygon[i].y);
    }
    ctx.closePath();
    ctx.clip();
    return true;
  }
  ctx.restore();
  return false;
}

export type SelectionCombineMode = 'replace' | 'subtract' | 'add' | 'intersect';

/**
 * Combines an existing selection with a newly drawn selection.
 * For 'subtract', strictly removes incoming pixels from existing without ever adding unselected pixels.
 */
export function combineSelections(
  existing: SelectionState | null,
  incoming: SelectionState | null,
  mode: SelectionCombineMode,
  docWidth: number,
  docHeight: number
): SelectionState | null {
  if (mode === 'replace') return incoming;
  if (!incoming) {
    return mode === 'intersect' ? null : existing;
  }
  if (!existing) {
    return mode === 'add' ? incoming : mode === 'subtract' ? null : null;
  }

  let startX = 0;
  let startY = 0;
  let endX = docWidth - 1;
  let endY = docHeight - 1;

  if (mode === 'subtract') {
    startX = clamp(Math.floor(existing.bounds.x), 0, docWidth - 1);
    startY = clamp(Math.floor(existing.bounds.y), 0, docHeight - 1);
    endX = clamp(Math.ceil(existing.bounds.x + existing.bounds.width) - 1, 0, docWidth - 1);
    endY = clamp(Math.ceil(existing.bounds.y + existing.bounds.height) - 1, 0, docHeight - 1);
  } else if (mode === 'intersect') {
    startX = clamp(Math.floor(Math.max(existing.bounds.x, incoming.bounds.x)), 0, docWidth - 1);
    startY = clamp(Math.floor(Math.max(existing.bounds.y, incoming.bounds.y)), 0, docHeight - 1);
    endX = clamp(
      Math.ceil(Math.min(existing.bounds.x + existing.bounds.width, incoming.bounds.x + incoming.bounds.width)) - 1,
      0,
      docWidth - 1
    );
    endY = clamp(
      Math.ceil(Math.min(existing.bounds.y + existing.bounds.height, incoming.bounds.y + incoming.bounds.height)) - 1,
      0,
      docHeight - 1
    );
  } else {
    startX = clamp(Math.floor(Math.min(existing.bounds.x, incoming.bounds.x)), 0, docWidth - 1);
    startY = clamp(Math.floor(Math.min(existing.bounds.y, incoming.bounds.y)), 0, docHeight - 1);
    endX = clamp(
      Math.ceil(Math.max(existing.bounds.x + existing.bounds.width, incoming.bounds.x + incoming.bounds.width)) - 1,
      0,
      docWidth - 1
    );
    endY = clamp(
      Math.ceil(Math.max(existing.bounds.y + existing.bounds.height, incoming.bounds.y + incoming.bounds.height)) - 1,
      0,
      docHeight - 1
    );
  }

  if (endX < startX || endY < startY) return null;

  const mask = new Uint8ClampedArray(docWidth * docHeight);
  let minX = docWidth;
  let minY = docHeight;
  let maxX = -1;
  let maxY = -1;

  for (let y = startY; y <= endY; y++) {
    for (let x = startX; x <= endX; x++) {
      const inExisting = isPointInSelection(x, y, existing, docWidth);
      const inIncoming = isPointInSelection(x, y, incoming, docWidth);
      const keep =
        mode === 'subtract'
          ? inExisting && !inIncoming
          : mode === 'add'
            ? inExisting || inIncoming
            : inExisting && inIncoming;
      if (keep) {
        mask[y * docWidth + x] = 255;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  return {
    type: 'mask',
    mask,
    bounds: { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
  };
}

/**
 * Executes a 2D drawing callback onto layerCanvas while strictly respecting any SelectionState,
 * including complex pixel masks created by Magic Wand or Shift-cutouts.
 */
export function drawWithSelection(
  layerCanvas: HTMLCanvasElement,
  selection: SelectionState | null,
  docWidth: number,
  drawFn: (ctx: CanvasRenderingContext2D) => void
): void {
  const ctx = layerCanvas.getContext('2d');
  if (!ctx) return;

  if (!selection) {
    ctx.save();
    drawFn(ctx);
    ctx.restore();
    return;
  }

  if (selection.type !== 'mask') {
    ctx.save();
    applySelectionClip(ctx, selection);
    drawFn(ctx);
    ctx.restore();
    ctx.restore();
    return;
  }

  const w = layerCanvas.width;
  const h = layerCanvas.height;
  const before = ctx.getImageData(0, 0, w, h);
  ctx.save();
  drawFn(ctx);
  ctx.restore();
  const after = ctx.getImageData(0, 0, w, h);
  const merged = mergeImageDataWithSelection(before, after, selection);
  ctx.putImageData(merged, 0, 0);
}

export function extractSelectionFromCanvas(
  source: HTMLCanvasElement,
  selection: SelectionState | null,
  docWidth: number
): { canvas: HTMLCanvasElement; x: number; y: number } {
  if (!selection) {
    return { canvas: cloneCanvas(source), x: 0, y: 0 };
  }
  const b = selection.bounds;
  const bx = Math.max(0, Math.round(b.x));
  const by = Math.max(0, Math.round(b.y));
  const bw = Math.max(1, Math.min(source.width - bx, Math.round(b.width)));
  const bh = Math.max(1, Math.min(source.height - by, Math.round(b.height)));
  const out = createCanvas(bw, bh);
  const oCtx = out.getContext('2d')!;

  if (selection.type === 'mask' && selection.mask) {
    const srcImg = source.getContext('2d')!.getImageData(bx, by, bw, bh);
    const outImg = oCtx.createImageData(bw, bh);
    for (let py = 0; py < bh; py++) {
      for (let px = 0; px < bw; px++) {
        const maskIdx = (by + py) * docWidth + (bx + px);
        if ((selection.mask[maskIdx] ?? 0) > 127) {
          const i = (py * bw + px) * 4;
          outImg.data[i] = srcImg.data[i];
          outImg.data[i + 1] = srcImg.data[i + 1];
          outImg.data[i + 2] = srcImg.data[i + 2];
          outImg.data[i + 3] = srcImg.data[i + 3];
        }
      }
    }
    oCtx.putImageData(outImg, 0, 0);
    return { canvas: out, x: bx, y: by };
  }

  oCtx.save();
  oCtx.translate(-bx, -by);
  applySelectionClip(oCtx, selection);
  oCtx.drawImage(source, 0, 0);
  oCtx.restore();
  return { canvas: out, x: bx, y: by };
}

export function clearSelectionFromCanvas(
  canvas: HTMLCanvasElement,
  selection: SelectionState | null,
  docWidth: number
): void {
  const ctx = canvas.getContext('2d')!;
  if (!selection) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    return;
  }
  if (selection.type === 'mask' && selection.mask) {
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const mask = selection.mask;
    for (let i = 0; i < mask.length && i < docWidth * canvas.height; i++) {
      if (mask[i] > 127) img.data[i * 4 + 3] = 0;
    }
    ctx.putImageData(img, 0, 0);
    return;
  }
  ctx.save();
  applySelectionClip(ctx, selection);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.restore();
}

export interface BrushStampOptions {
  size: number;
  hardness: number; // 0..100
  shape: BrushShape;
  opacity: number; // 0..1
  color: string;
  pixelExact: boolean;
  erase?: boolean;
  selection: SelectionState | null;
  docWidth: number;
}

export function stampBrushPoint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  opts: BrushStampOptions
): void {
  const { size, hardness, shape, opacity, color, pixelExact, erase, selection, docWidth } = opts;
  const radius = Math.max(0.5, size / 2);

  if (pixelExact) {
    // Crisp pixel-exact rendering (no anti-aliasing)
    const { r, g, b } = hexToRgb(color);
    const ix = Math.round(x);
    const iy = Math.round(y);
    const rInt = Math.max(0, Math.floor(radius));
    const minX = Math.max(0, ix - rInt);
    const maxX = Math.min(ctx.canvas.width - 1, ix + rInt);
    const minY = Math.max(0, iy - rInt);
    const maxY = Math.min(ctx.canvas.height - 1, iy + rInt);
    const w = maxX - minX + 1;
    const h = maxY - minY + 1;
    if (w <= 0 || h <= 0) return;

    const img = ctx.getImageData(minX, minY, w, h);
    const d = img.data;

    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        if (!isPointInSelection(px, py, selection, docWidth)) continue;
        const dx = px - ix;
        const dy = py - iy;
        let hit = false;
        if (shape === 'square') {
          hit = Math.abs(dx) <= rInt && Math.abs(dy) <= rInt;
        } else if (shape === 'calligraphy') {
          hit = Math.abs(dx + dy) <= rInt * 0.65 && Math.abs(dx - dy) <= rInt * 1.4;
        } else if (shape === 'spray') {
          hit = dx * dx + dy * dy <= radius * radius && Math.random() < 0.25;
        } else {
          hit = dx * dx + dy * dy <= Math.max(0.25, radius * radius);
        }
        if (!hit) continue;

        const idx = ((py - minY) * w + (px - minX)) * 4;
        if (erase) {
          d[idx + 3] = Math.max(0, Math.round(d[idx + 3] * (1 - opacity)));
        } else {
          const sa = opacity;
          const da = d[idx + 3] / 255;
          const outA = sa + da * (1 - sa);
          if (outA > 0) {
            d[idx] = Math.round((r * sa + d[idx] * da * (1 - sa)) / outA);
            d[idx + 1] = Math.round((g * sa + d[idx + 1] * da * (1 - sa)) / outA);
            d[idx + 2] = Math.round((b * sa + d[idx + 2] * da * (1 - sa)) / outA);
            d[idx + 3] = Math.round(outA * 255);
          }
        }
      }
    }
    ctx.putImageData(img, minX, minY);
    return;
  }

  // Smooth / Blurred brush
  const isMaskSel = selection?.type === 'mask' && Boolean(selection.mask);
  const pad = hardness < 95 ? Math.ceil(radius * 0.6) + 2 : 2;
  const dirtyMinX = Math.max(0, Math.floor(x - radius - pad));
  const dirtyMinY = Math.max(0, Math.floor(y - radius - pad));
  const dirtyMaxX = Math.min(ctx.canvas.width - 1, Math.ceil(x + radius + pad));
  const dirtyMaxY = Math.min(ctx.canvas.height - 1, Math.ceil(y + radius + pad));
  const dirtyW = dirtyMaxX - dirtyMinX + 1;
  const dirtyH = dirtyMaxY - dirtyMinY + 1;
  const beforeMaskImg =
    isMaskSel && dirtyW > 0 && dirtyH > 0
      ? ctx.getImageData(dirtyMinX, dirtyMinY, dirtyW, dirtyH)
      : null;

  ctx.save();
  let clipped = false;
  if (selection && selection.type !== 'mask') {
    clipped = applySelectionClip(ctx, selection);
  }
  ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
  ctx.globalAlpha = opacity;

  const { r, g, b } = hexToRgb(color);
  const rgba = (a: number) => (erase ? `rgba(0,0,0,${a})` : `rgba(${r},${g},${b},${a})`);

  if (shape === 'spray') {
    const count = Math.max(8, Math.round(size * 1.4));
    ctx.fillStyle = rgba(0.65);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * radius;
      const px = x + Math.cos(angle) * dist;
      const py = y + Math.sin(angle) * dist;
      if (!isPointInSelection(px, py, selection, docWidth)) continue;
      ctx.fillRect(px, py, 1.5, 1.5);
    }
  } else if (shape === 'square') {
    if (hardness < 95) {
      ctx.filter = `blur(${Math.max(0.5, ((100 - hardness) / 100) * (radius * 0.45))}px)`;
    }
    ctx.fillStyle = rgba(1);
    ctx.fillRect(x - radius, y - radius, size, size);
  } else if (shape === 'calligraphy') {
    ctx.translate(x, y);
    ctx.rotate(-Math.PI / 4);
    if (hardness < 90) {
      ctx.filter = `blur(${Math.max(0.4, ((100 - hardness) / 100) * (radius * 0.3))}px)`;
    }
    ctx.fillStyle = rgba(1);
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 1.25, Math.max(1.5, radius * 0.35), 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (hardness >= 98) {
    ctx.fillStyle = rgba(1);
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const innerR = Math.max(0, radius * (hardness / 100) * 0.92);
    const grad = ctx.createRadialGradient(x, y, innerR, x, y, radius);
    grad.addColorStop(0, rgba(1));
    grad.addColorStop(1, rgba(0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  if (clipped) ctx.restore();
  ctx.restore();

  if (beforeMaskImg && selection && dirtyW > 0 && dirtyH > 0) {
    const afterImg = ctx.getImageData(dirtyMinX, dirtyMinY, dirtyW, dirtyH);
    const bData = beforeMaskImg.data;
    const aData = afterImg.data;
    for (let py = 0; py < dirtyH; py++) {
      const gy = dirtyMinY + py;
      for (let px = 0; px < dirtyW; px++) {
        const gx = dirtyMinX + px;
        if (!isPointInSelection(gx, gy, selection, docWidth)) {
          const idx = (py * dirtyW + px) * 4;
          aData[idx] = bData[idx];
          aData[idx + 1] = bData[idx + 1];
          aData[idx + 2] = bData[idx + 2];
          aData[idx + 3] = bData[idx + 3];
        }
      }
    }
    ctx.putImageData(afterImg, dirtyMinX, dirtyMinY);
  }
}

export function strokeBrushSegment(
  ctx: CanvasRenderingContext2D,
  p1: Point2D,
  p2: Point2D,
  spacingPct: number,
  opts: BrushStampOptions
): void {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy);
  const step = Math.max(1, (opts.size * clamp(spacingPct, 5, 100)) / 100);
  if (dist < 0.5) {
    stampBrushPoint(ctx, p1.x, p1.y, opts);
    return;
  }
  const steps = Math.ceil(dist / step);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    stampBrushPoint(ctx, p1.x + dx * t, p1.y + dy * t, opts);
  }
}

export function applyBlurBrushPoint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  strength: number,
  selection: SelectionState | null
): void {
  const r = Math.max(2, Math.round(size / 2));
  const minX = Math.max(0, Math.round(x - r));
  const minY = Math.max(0, Math.round(y - r));
  const maxX = Math.min(ctx.canvas.width - 1, Math.round(x + r));
  const maxY = Math.min(ctx.canvas.height - 1, Math.round(y + r));
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  if (w < 3 || h < 3) return;

  const src = ctx.getImageData(minX, minY, w, h);
  const out = new Uint8ClampedArray(src.data);
  const kernelR = clamp(Math.round(strength / 4) + 1, 1, 4);
  const docW = ctx.canvas.width;

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const gx = minX + px;
      const gy = minY + py;
      const dist = Math.hypot(gx - x, gy - y);
      if (dist > r) continue;
      if (!isPointInSelection(gx, gy, selection, docW)) continue;

      let sr = 0, sg = 0, sb = 0, sa = 0, cnt = 0;
      for (let ky = -kernelR; ky <= kernelR; ky++) {
        for (let kx = -kernelR; kx <= kernelR; kx++) {
          const nx = clamp(px + kx, 0, w - 1);
          const ny = clamp(py + ky, 0, h - 1);
          const i = (ny * w + nx) * 4;
          sr += src.data[i];
          sg += src.data[i + 1];
          sb += src.data[i + 2];
          sa += src.data[i + 3];
          cnt++;
        }
      }
      const idx = (py * w + px) * 4;
      const blend = (1 - dist / r) * clamp(strength / 14, 0.2, 0.9);
      out[idx] = Math.round(src.data[idx] * (1 - blend) + (sr / cnt) * blend);
      out[idx + 1] = Math.round(src.data[idx + 1] * (1 - blend) + (sg / cnt) * blend);
      out[idx + 2] = Math.round(src.data[idx + 2] * (1 - blend) + (sb / cnt) * blend);
      out[idx + 3] = Math.round(src.data[idx + 3] * (1 - blend) + (sa / cnt) * blend);
    }
  }
  ctx.putImageData(new ImageData(out, w, h), minX, minY);
}

export function applyRecolorBrushPoint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  targetHex: string,
  replaceHex: string,
  tolerance: number,
  opacity: number,
  selection: SelectionState | null
): void {
  const r = Math.max(2, Math.round(size / 2));
  const minX = Math.max(0, Math.round(x - r));
  const minY = Math.max(0, Math.round(y - r));
  const maxX = Math.min(ctx.canvas.width - 1, Math.round(x + r));
  const maxY = Math.min(ctx.canvas.height - 1, Math.round(y + r));
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  if (w <= 0 || h <= 0) return;

  const tgt = hexToRgb(targetHex);
  const rep = hexToRgb(replaceHex);
  const repHsv = rgbToHsv(rep.r, rep.g, rep.b);
  const tgtLum = (0.299 * tgt.r + 0.587 * tgt.g + 0.114 * tgt.b) / 255 || 0.5;
  const img = ctx.getImageData(minX, minY, w, h);
  const d = img.data;
  const docW = ctx.canvas.width;
  const maxDist = tolerance * 1.75;

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const gx = minX + px;
      const gy = minY + py;
      const distCircle = Math.hypot(gx - x, gy - y);
      if (distCircle > r) continue;
      if (!isPointInSelection(gx, gy, selection, docW)) continue;

      const i = (py * w + px) * 4;
      if (d[i + 3] === 0) continue;
      const colorDist = Math.hypot(d[i] - tgt.r, d[i + 1] - tgt.g, d[i + 2] - tgt.b);
      if (colorDist <= maxDist) {
        const pxLum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
        const ratio = clamp((pxLum / Math.max(0.08, tgtLum)) * repHsv.v, 0, 100);
        const shaded = hsvToRgb(repHsv.h, repHsv.s, ratio);
        const weight = opacity * (1 - (distCircle / r) * 0.25);
        d[i] = Math.round(d[i] * (1 - weight) + shaded.r * weight);
        d[i + 1] = Math.round(d[i + 1] * (1 - weight) + shaded.g * weight);
        d[i + 2] = Math.round(d[i + 2] * (1 - weight) + shaded.b * weight);
      }
    }
  }
  ctx.putImageData(img, minX, minY);
}

export function floodFillCanvas(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  fillHex: string,
  secondaryHex: string,
  tolerance: number,
  globalMode: boolean,
  useGradient: boolean,
  opacity: number,
  selection: SelectionState | null
): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const sx = clamp(Math.floor(startX), 0, w - 1);
  const sy = clamp(Math.floor(startY), 0, h - 1);
  if (!isPointInSelection(sx, sy, selection, w)) return;

  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const startIdx = (sy * w + sx) * 4;
  const sr = d[startIdx];
  const sg = d[startIdx + 1];
  const sb = d[startIdx + 2];
  const sa = d[startIdx + 3];

  const c1 = hexToRgb(fillHex);
  const c2 = hexToRgb(secondaryHex);
  const maxDist = tolerance * 1.75;

  const matches = (idx: number) => {
    const dr = d[idx] - sr;
    const dg = d[idx + 1] - sg;
    const db = d[idx + 2] - sb;
    const da = d[idx + 3] - sa;
    return Math.sqrt(dr * dr + dg * dg + db * db + da * da) <= maxDist;
  };

  const paintPixel = (px: number, py: number, idx: number) => {
    let fr = c1.r;
    let fg = c1.g;
    let fb = c1.b;
    if (useGradient) {
      const t = clamp((px / Math.max(1, w - 1) + py / Math.max(1, h - 1)) / 2, 0, 1);
      fr = Math.round(c1.r + (c2.r - c1.r) * t);
      fg = Math.round(c1.g + (c2.g - c1.g) * t);
      fb = Math.round(c1.b + (c2.b - c1.b) * t);
    }
    const alpha = opacity;
    const destA = d[idx + 3] / 255;
    if (alpha >= 0.999) {
      d[idx] = fr;
      d[idx + 1] = fg;
      d[idx + 2] = fb;
      d[idx + 3] = 255;
    } else {
      const outA = alpha + destA * (1 - alpha);
      if (outA > 0) {
        d[idx] = Math.round((fr * alpha + d[idx] * destA * (1 - alpha)) / outA);
        d[idx + 1] = Math.round((fg * alpha + d[idx + 1] * destA * (1 - alpha)) / outA);
        d[idx + 2] = Math.round((fb * alpha + d[idx + 2] * destA * (1 - alpha)) / outA);
        d[idx + 3] = Math.round(outA * 255);
      }
    }
  };

  if (globalMode) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!isPointInSelection(x, y, selection, w)) continue;
        const idx = (y * w + x) * 4;
        if (matches(idx)) {
          paintPixel(x, y, idx);
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return;
  }

  const visited = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  let sp = 0;
  stack[sp++] = sy * w + sx;
  visited[sy * w + sx] = 1;

  while (sp > 0) {
    const pos = stack[--sp];
    const px = pos % w;
    const py = (pos - px) / w;
    const idx = pos * 4;
    paintPixel(px, py, idx);

    const neighbors = [
      px > 0 ? pos - 1 : -1,
      px < w - 1 ? pos + 1 : -1,
      py > 0 ? pos - w : -1,
      py < h - 1 ? pos + w : -1,
    ];

    for (const n of neighbors) {
      if (n < 0 || visited[n]) continue;
      const nx = n % w;
      const ny = (n - nx) / w;
      if (!isPointInSelection(nx, ny, selection, w)) continue;
      if (matches(n * 4)) {
        visited[n] = 1;
        stack[sp++] = n;
      }
    }
  }

  ctx.putImageData(img, 0, 0);
}

export function magicWandSelect(
  canvas: HTMLCanvasElement,
  startX: number,
  startY: number,
  tolerance: number,
  contiguous: boolean
): SelectionState | null {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const sx = clamp(Math.floor(startX), 0, w - 1);
  const sy = clamp(Math.floor(startY), 0, h - 1);

  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const startIdx = (sy * w + sx) * 4;
  const sr = d[startIdx];
  const sg = d[startIdx + 1];
  const sb = d[startIdx + 2];
  const sa = d[startIdx + 3];

  // Perceptual YCbCr color coordinates for seed pixel
  const sY = 0.299 * sr + 0.587 * sg + 0.114 * sb;
  const sCb = -0.168736 * sr - 0.331264 * sg + 0.5 * sb;
  const sCr = 0.5 * sr - 0.418688 * sg - 0.081312 * sb;
  const sChroma = Math.hypot(sCb, sCr);

  // Calibrated tolerance curve: crisp hue-faithful matching in 0..128, wide reach above 128
  const maxDist =
    tolerance <= 0
      ? 0.5
      : tolerance <= 128
        ? tolerance * 0.95
        : 128 * 0.95 + (tolerance - 128) * 2.15;

  const isSeedTransparent = sa < 12;

  const matches = (idx: number) => {
    const r = d[idx];
    const g = d[idx + 1];
    const b = d[idx + 2];
    const a = d[idx + 3];

    if (tolerance <= 0) {
      return r === sr && g === sg && b === sb && a === sa;
    }

    if (isSeedTransparent) {
      // Transparent background selection: only match alpha (ignore hidden RGB bytes under alpha=0)
      return a < 12 + tolerance * 0.45 && Math.abs(a - sa) <= Math.max(4, tolerance * 0.65);
    }

    // Never bleed from opaque colors into empty transparent background unless tolerance is near max
    if (a < 12 && tolerance < 245) return false;

    const dA = Math.abs(a - sa);
    if (dA > maxDist * 1.15 && tolerance < 245) return false;

    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    const cb = -0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 0.5 * r - 0.418688 * g - 0.081312 * b;

    const dY = Math.abs(y - sY);
    const dChroma = Math.hypot(cb - sCb, cr - sCr);

    // Weight chroma/hue differences much more strongly than brightness shading so the wand sticks to color!
    const chromaWeight = sChroma > 18 ? 2.35 : 2.15;
    const lumWeight = 0.72;
    const perceptualDist = Math.hypot(dY * lumWeight, dChroma * chromaWeight, dA * 1.15);
    return perceptualDist <= maxDist;
  };

  const mask = new Uint8ClampedArray(w * h);
  let minX = w, minY = h, maxX = -1, maxY = -1;

  if (!contiguous) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const pos = y * w + x;
        if (matches(pos * 4)) {
          mask[pos] = 255;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
  } else {
    const visited = new Uint8Array(w * h);
    const stack = new Int32Array(w * h);
    let sp = 0;
    const startPos = sy * w + sx;
    stack[sp++] = startPos;
    visited[startPos] = 1;

    while (sp > 0) {
      const pos = stack[--sp];
      const px = pos % w;
      const py = (pos - px) / w;
      mask[pos] = 255;
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;

      const neighbors = [
        px > 0 ? pos - 1 : -1,
        px < w - 1 ? pos + 1 : -1,
        py > 0 ? pos - w : -1,
        py < h - 1 ? pos + w : -1,
      ];
      for (const n of neighbors) {
        if (n < 0 || visited[n]) continue;
        if (matches(n * 4)) {
          visited[n] = 1;
          stack[sp++] = n;
        }
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  return {
    type: 'mask',
    mask,
    bounds: { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
  };
}

// =========================================================================
// 3D PERSPECTIVE HOMOGRAPHY WARP (Photoshop-style 3D Verformen & 3D Ankleben)
// =========================================================================

function solveLinear8(A: number[][], b: number[]): number[] {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(M[row][col]) > Math.abs(M[maxRow][col])) maxRow = row;
    }
    [M[col], M[maxRow]] = [M[maxRow], M[col]];
    const pivot = M[col][col];
    if (Math.abs(pivot) < 1e-10) continue;
    for (let j = col; j <= n; j++) M[col][j] /= pivot;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = M[row][col];
      for (let j = col; j <= n; j++) M[row][j] -= factor * M[col][j];
    }
  }
  return M.map((row) => row[n]);
}

/**
 * Computes 3x3 homography mapping destination (x,y) -> source (u,v)
 */
export function computeHomographyDstToSrc(
  dstPts: [Point2D, Point2D, Point2D, Point2D],
  srcRect: { x: number; y: number; width: number; height: number }
): number[] {
  const srcPts: Point2D[] = [
    { x: srcRect.x, y: srcRect.y },
    { x: srcRect.x + srcRect.width, y: srcRect.y },
    { x: srcRect.x + srcRect.width, y: srcRect.y + srcRect.height },
    { x: srcRect.x, y: srcRect.y + srcRect.height },
  ];
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = dstPts[i];
    const { x: u, y: v } = srcPts[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const h = solveLinear8(A, b);
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

export function warpCanvasPerspective(
  srcCanvas: HTMLCanvasElement,
  dstWidth: number,
  dstHeight: number,
  dstQuad: [Point2D, Point2D, Point2D, Point2D],
  srcRect?: { x: number; y: number; width: number; height: number },
  selectionMask?: SelectionState | null
): HTMLCanvasElement {
  const rect = srcRect || { x: 0, y: 0, width: srcCanvas.width, height: srcCanvas.height };
  const out = createCanvas(dstWidth, dstHeight);
  const sCtx = srcCanvas.getContext('2d');
  const dCtx = out.getContext('2d');
  if (!sCtx || !dCtx) return out;

  const sImg = sCtx.getImageData(0, 0, srcCanvas.width, srcCanvas.height);
  const sData = sImg.data;
  const sw = srcCanvas.width;
  const sh = srcCanvas.height;

  const dImg = dCtx.createImageData(dstWidth, dstHeight);
  const dData = dImg.data;

  const H = computeHomographyDstToSrc(dstQuad, rect);

  const minX = clamp(Math.floor(Math.min(...dstQuad.map((p) => p.x))), 0, dstWidth - 1);
  const maxX = clamp(Math.ceil(Math.max(...dstQuad.map((p) => p.x))), 0, dstWidth - 1);
  const minY = clamp(Math.floor(Math.min(...dstQuad.map((p) => p.y))), 0, dstHeight - 1);
  const maxY = clamp(Math.ceil(Math.max(...dstQuad.map((p) => p.y))), 0, dstHeight - 1);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (selectionMask && !isPointInSelection(x, y, selectionMask, dstWidth)) continue;
      const denom = H[6] * x + H[7] * y + H[8];
      if (Math.abs(denom) < 1e-6) continue;
      const u = (H[0] * x + H[1] * y + H[2]) / denom;
      const v = (H[3] * x + H[4] * y + H[5]) / denom;

      if (u < rect.x || u > rect.x + rect.width - 1 || v < rect.y || v > rect.y + rect.height - 1) {
        continue;
      }

      // Bilinear interpolation
      const x0 = Math.floor(u);
      const y0 = Math.floor(v);
      const x1 = Math.min(sw - 1, x0 + 1);
      const y1 = Math.min(sh - 1, y0 + 1);
      const fx = u - x0;
      const fy = v - y0;

      const i00 = (y0 * sw + x0) * 4;
      const i10 = (y0 * sw + x1) * 4;
      const i01 = (y1 * sw + x0) * 4;
      const i11 = (y1 * sw + x1) * 4;

      const dIdx = (y * dstWidth + x) * 4;
      for (let c = 0; c < 4; c++) {
        const top = sData[i00 + c] * (1 - fx) + sData[i10 + c] * fx;
        const bot = sData[i01 + c] * (1 - fx) + sData[i11 + c] * fx;
        dData[dIdx + c] = Math.round(top * (1 - fy) + bot * fy);
      }
    }
  }

  dCtx.putImageData(dImg, 0, 0);
  return out;
}

// =========================================================================
// ADJUSTMENTS & FILTERS
// =========================================================================

export function applyBrightnessContrast(
  img: ImageData,
  brightness: number, // -100..100
  contrast: number // -100..100
): ImageData {
  const out = new ImageData(new Uint8ClampedArray(img.data), img.width, img.height);
  const d = out.data;
  const factor = (259 * (contrast + 255)) / (255 * (259 - contrast));
  const bOff = (brightness / 100) * 128;

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    d[i] = clamp(Math.round(factor * (d[i] + bOff - 128) + 128), 0, 255);
    d[i + 1] = clamp(Math.round(factor * (d[i + 1] + bOff - 128) + 128), 0, 255);
    d[i + 2] = clamp(Math.round(factor * (d[i + 2] + bOff - 128) + 128), 0, 255);
  }
  return out;
}

export function applyHueSaturation(
  img: ImageData,
  hueShift: number, // -180..180
  satShift: number, // -100..100
  lightShift: number // -100..100
): ImageData {
  const out = new ImageData(new Uint8ClampedArray(img.data), img.width, img.height);
  const d = out.data;

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const hsv = rgbToHsv(d[i], d[i + 1], d[i + 2]);
    const h = (hsv.h + hueShift + 360) % 360;
    const s = clamp(hsv.s * (1 + satShift / 100), 0, 100);
    const v = clamp(hsv.v + lightShift, 0, 100);
    const rgb = hsvToRgb(h, s, v);
    d[i] = rgb.r;
    d[i + 1] = rgb.g;
    d[i + 2] = rgb.b;
  }
  return out;
}

export function applyColorBalance(
  img: ImageData,
  redShift: number, // -100..100
  greenShift: number, // -100..100
  blueShift: number, // -100..100
  tempShift: number // -100..100
): ImageData {
  const out = new ImageData(new Uint8ClampedArray(img.data), img.width, img.height);
  const d = out.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    d[i] = clamp(d[i] + redShift + tempShift * 0.6, 0, 255);
    d[i + 1] = clamp(d[i + 1] + greenShift, 0, 255);
    d[i + 2] = clamp(d[i + 2] + blueShift - tempShift * 0.6, 0, 255);
  }
  return out;
}

export function applyGrayscale(img: ImageData): ImageData {
  const out = new ImageData(new Uint8ClampedArray(img.data), img.width, img.height);
  const d = out.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
    d[i] = d[i + 1] = d[i + 2] = lum;
  }
  return out;
}

export function applyInvert(img: ImageData): ImageData {
  const out = new ImageData(new Uint8ClampedArray(img.data), img.width, img.height);
  const d = out.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = 255 - d[i];
    d[i + 1] = 255 - d[i + 1];
    d[i + 2] = 255 - d[i + 2];
  }
  return out;
}

export function applySepia(img: ImageData): ImageData {
  const out = new ImageData(new Uint8ClampedArray(img.data), img.width, img.height);
  const d = out.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    d[i] = clamp(Math.round(r * 0.393 + g * 0.769 + b * 0.189), 0, 255);
    d[i + 1] = clamp(Math.round(r * 0.349 + g * 0.686 + b * 0.168), 0, 255);
    d[i + 2] = clamp(Math.round(r * 0.272 + g * 0.534 + b * 0.131), 0, 255);
  }
  return out;
}

export function applyGaussianBlur(img: ImageData, radius: number): ImageData {
  const r = clamp(Math.round(radius), 0, 30);
  if (r === 0) return new ImageData(new Uint8ClampedArray(img.data), img.width, img.height);
  const w = img.width;
  const h = img.height;
  const src = img.data;
  const tmp = new Uint8ClampedArray(src.length);
  const out = new Uint8ClampedArray(src.length);
  const size = r * 2 + 1;

  // Horizontal pass (sliding window)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let k = -r; k <= r; k++) {
        const nx = clamp(x + k, 0, w - 1);
        const idx = (y * w + nx) * 4;
        sr += src[idx];
        sg += src[idx + 1];
        sb += src[idx + 2];
        sa += src[idx + 3];
      }
      const o = (y * w + x) * 4;
      tmp[o] = sr / size;
      tmp[o + 1] = sg / size;
      tmp[o + 2] = sb / size;
      tmp[o + 3] = sa / size;
    }
  }

  // Vertical pass
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let k = -r; k <= r; k++) {
        const ny = clamp(y + k, 0, h - 1);
        const idx = (ny * w + x) * 4;
        sr += tmp[idx];
        sg += tmp[idx + 1];
        sb += tmp[idx + 2];
        sa += tmp[idx + 3];
      }
      const o = (y * w + x) * 4;
      out[o] = sr / size;
      out[o + 1] = sg / size;
      out[o + 2] = sb / size;
      out[o + 3] = sa / size;
    }
  }

  return new ImageData(out, w, h);
}

export function applySharpen(img: ImageData, amount: number): ImageData {
  const blurred = applyGaussianBlur(img, 1);
  const factor = clamp(amount / 25, 0, 4);
  const s = img.data;
  const b = blurred.data;
  const out = new Uint8ClampedArray(s.length);
  for (let i = 0; i < s.length; i += 4) {
    out[i] = clamp(Math.round(s[i] + (s[i] - b[i]) * factor), 0, 255);
    out[i + 1] = clamp(Math.round(s[i + 1] + (s[i + 1] - b[i + 1]) * factor), 0, 255);
    out[i + 2] = clamp(Math.round(s[i + 2] + (s[i + 2] - b[i + 2]) * factor), 0, 255);
    out[i + 3] = s[i + 3];
  }
  return new ImageData(out, img.width, img.height);
}

export function applyMotionBlur(img: ImageData, distance: number, angleDeg: number): ImageData {
  const dist = clamp(Math.round(distance), 1, 35);
  const w = img.width;
  const h = img.height;
  const s = img.data;
  const out = new Uint8ClampedArray(s.length);
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0, cnt = 0;
      for (let k = -dist; k <= dist; k++) {
        const nx = clamp(Math.round(x + dx * k), 0, w - 1);
        const ny = clamp(Math.round(y + dy * k), 0, h - 1);
        const idx = (ny * w + nx) * 4;
        sr += s[idx];
        sg += s[idx + 1];
        sb += s[idx + 2];
        sa += s[idx + 3];
        cnt++;
      }
      const o = (y * w + x) * 4;
      out[o] = sr / cnt;
      out[o + 1] = sg / cnt;
      out[o + 2] = sb / cnt;
      out[o + 3] = sa / cnt;
    }
  }
  return new ImageData(out, w, h);
}

export function applyCartoonFilter(
  img: ImageData,
  colorLevels: number,
  edgeThreshold: number
): ImageData {
  const levels = clamp(Math.round(colorLevels), 2, 16);
  const smoothed = applyGaussianBlur(img, 1);
  const w = img.width;
  const h = img.height;
  const d = smoothed.data;
  const out = new Uint8ClampedArray(d.length);

  const lum = (x: number, y: number) => {
    const cx = clamp(x, 0, w - 1);
    const cy = clamp(y, 0, h - 1);
    const i = (cy * w + cx) * 4;
    return 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  };

  const step = 255 / (levels - 1);
  const thresh = clamp(255 - edgeThreshold * 2, 15, 240);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (img.data[i + 3] === 0) {
        out[i + 3] = 0;
        continue;
      }
      const gx = -lum(x - 1, y - 1) - 2 * lum(x - 1, y) - lum(x - 1, y + 1) +
        lum(x + 1, y - 1) + 2 * lum(x + 1, y) + lum(x + 1, y + 1);
      const gy = -lum(x - 1, y - 1) - 2 * lum(x, y - 1) - lum(x + 1, y - 1) +
        lum(x - 1, y + 1) + 2 * lum(x, y + 1) + lum(x + 1, y + 1);
      const mag = Math.hypot(gx, gy);

      if (mag > thresh) {
        out[i] = 20;
        out[i + 1] = 22;
        out[i + 2] = 26;
      } else {
        out[i] = Math.round(Math.round(d[i] / step) * step);
        out[i + 1] = Math.round(Math.round(d[i + 1] / step) * step);
        out[i + 2] = Math.round(Math.round(d[i + 2] / step) * step);
      }
      out[i + 3] = img.data[i + 3];
    }
  }
  return new ImageData(out, w, h);
}

export function applyPencilSketch(img: ImageData, intensity: number): ImageData {
  const gray = applyGrayscale(img);
  const inv = applyInvert(gray);
  const blur = applyGaussianBlur(inv, clamp(Math.round(intensity / 10) + 1, 2, 12));
  const g = gray.data;
  const b = blur.data;
  const out = new Uint8ClampedArray(g.length);

  for (let i = 0; i < g.length; i += 4) {
    if (img.data[i + 3] === 0) {
      out[i + 3] = 0;
      continue;
    }
    const base = g[i];
    const blend = b[i];
    const dodged = blend >= 255 ? 255 : clamp(Math.round((base * 255) / (255 - blend)), 0, 255);
    const val = clamp(Math.round(dodged * 0.92), 0, 255);
    out[i] = val;
    out[i + 1] = val;
    out[i + 2] = val;
    out[i + 3] = img.data[i + 3];
  }
  return new ImageData(out, img.width, img.height);
}

export function applyOutlineEffect(
  img: ImageData,
  thickness: number,
  colorHex: string,
  softness: number,
  position: 'outer' | 'inner'
): ImageData {
  const w = img.width;
  const h = img.height;
  const r = clamp(Math.round(thickness), 1, 30);
  const rgb = hexToRgb(colorHex);
  const src = img.data;
  const out = new Uint8ClampedArray(src);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const alpha = src[idx + 3];

      if (position === 'outer' && alpha < 128) {
        let minDist = Infinity;
        for (let ky = -r; ky <= r; ky++) {
          for (let kx = -r; kx <= r; kx++) {
            const nx = x + kx;
            const ny = y + ky;
            if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
            if (src[(ny * w + nx) * 4 + 3] >= 128) {
              const d = Math.hypot(kx, ky);
              if (d < minDist) minDist = d;
            }
          }
        }
        if (minDist <= r) {
          const edgeAlpha = softness > 0 && minDist > r - softness
            ? clamp(1 - (minDist - (r - softness)) / Math.max(0.5, softness), 0, 1)
            : 1;
          out[idx] = rgb.r;
          out[idx + 1] = rgb.g;
          out[idx + 2] = rgb.b;
          out[idx + 3] = Math.round(255 * edgeAlpha);
        }
      } else if (position === 'inner' && alpha >= 128) {
        let minDist = Infinity;
        for (let ky = -r; ky <= r; ky++) {
          for (let kx = -r; kx <= r; kx++) {
            const nx = x + kx;
            const ny = y + ky;
            if (nx < 0 || nx >= w || ny < 0 || ny >= h || src[(ny * w + nx) * 4 + 3] < 128) {
              const d = Math.hypot(kx, ky);
              if (d < minDist) minDist = d;
            }
          }
        }
        if (minDist <= r) {
          const blend = softness > 0 && minDist > r - softness
            ? clamp(1 - (minDist - (r - softness)) / Math.max(0.5, softness), 0, 1)
            : 1;
          out[idx] = Math.round(src[idx] * (1 - blend) + rgb.r * blend);
          out[idx + 1] = Math.round(src[idx + 1] * (1 - blend) + rgb.g * blend);
          out[idx + 2] = Math.round(src[idx + 2] * (1 - blend) + rgb.b * blend);
        }
      }
    }
  }
  return new ImageData(out, w, h);
}

export function applyDropShadow(
  img: ImageData,
  offsetX: number,
  offsetY: number,
  blurRadius: number,
  opacityPct: number,
  shadowHex: string
): ImageData {
  const w = img.width;
  const h = img.height;
  const rgb = hexToRgb(shadowHex);
  const opacity = clamp(opacityPct / 100, 0, 1);

  const shadowCanvas = createCanvas(w, h);
  const shCtx = shadowCanvas.getContext('2d')!;
  const shadowMask = new ImageData(w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    shadowMask.data[i] = rgb.r;
    shadowMask.data[i + 1] = rgb.g;
    shadowMask.data[i + 2] = rgb.b;
    shadowMask.data[i + 3] = Math.round(img.data[i + 3] * opacity);
  }
  shCtx.putImageData(shadowMask, 0, 0);

  const resultCanvas = createCanvas(w, h);
  const rCtx = resultCanvas.getContext('2d')!;
  rCtx.save();
  if (blurRadius > 0) {
    rCtx.filter = `blur(${blurRadius}px)`;
  }
  rCtx.drawImage(shadowCanvas, offsetX, offsetY);
  rCtx.restore();

  const origCanvas = createCanvas(w, h);
  origCanvas.getContext('2d')!.putImageData(img, 0, 0);
  rCtx.drawImage(origCanvas, 0, 0);

  return rCtx.getImageData(0, 0, w, h);
}

export function applyPixelate(img: ImageData, blockSize: number): ImageData {
  const bs = clamp(Math.round(blockSize), 2, 64);
  const w = img.width;
  const h = img.height;
  const s = img.data;
  const out = new Uint8ClampedArray(s.length);

  for (let by = 0; by < h; by += bs) {
    for (let bx = 0; bx < w; bx += bs) {
      let sr = 0, sg = 0, sb = 0, sa = 0, cnt = 0;
      for (let y = by; y < Math.min(h, by + bs); y++) {
        for (let x = bx; x < Math.min(w, bx + bs); x++) {
          const i = (y * w + x) * 4;
          sr += s[i];
          sg += s[i + 1];
          sb += s[i + 2];
          sa += s[i + 3];
          cnt++;
        }
      }
      const r = Math.round(sr / cnt);
      const g = Math.round(sg / cnt);
      const b = Math.round(sb / cnt);
      const a = Math.round(sa / cnt);
      for (let y = by; y < Math.min(h, by + bs); y++) {
        for (let x = bx; x < Math.min(w, bx + bs); x++) {
          const i = (y * w + x) * 4;
          out[i] = r;
          out[i + 1] = g;
          out[i + 2] = b;
          out[i + 3] = a;
        }
      }
    }
  }
  return new ImageData(out, w, h);
}

export function applyVignette(img: ImageData, strengthPct: number): ImageData {
  const w = img.width;
  const h = img.height;
  const out = new ImageData(new Uint8ClampedArray(img.data), w, h);
  const d = out.data;
  const cx = w / 2;
  const cy = h / 2;
  const maxD = Math.hypot(cx, cy);
  const strength = clamp(strengthPct / 100, 0, 1);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dist = Math.hypot(x - cx, y - cy) / maxD;
      const factor = 1 - Math.pow(dist, 2.1) * strength;
      const i = (y * w + x) * 4;
      d[i] = clamp(Math.round(d[i] * factor), 0, 255);
      d[i + 1] = clamp(Math.round(d[i + 1] * factor), 0, 255);
      d[i + 2] = clamp(Math.round(d[i + 2] * factor), 0, 255);
    }
  }
  return out;
}

// =========================================================================
// BINARY ENCODERS FOR BMP & ICO EXPORT
// =========================================================================

export function encodeBMP(canvas: HTMLCanvasElement): Blob {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.getImageData(0, 0, w, h).data;
  const rowSize = w * 4;
  const pixelArraySize = rowSize * h;
  const fileSize = 54 + pixelArraySize;
  const buffer = new ArrayBuffer(fileSize);
  const view = new DataView(buffer);

  // BITMAPFILEHEADER
  view.setUint8(0, 0x42); // 'B'
  view.setUint8(1, 0x4d); // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint32(6, 0, true);
  view.setUint32(10, 54, true);

  // BITMAPINFOHEADER (32-bit BGRA)
  view.setUint32(14, 40, true);
  view.setInt32(18, w, true);
  view.setInt32(22, -h, true); // top-down
  view.setUint16(26, 1, true);
  view.setUint16(28, 32, true);
  view.setUint32(30, 0, true);
  view.setUint32(34, pixelArraySize, true);

  let offset = 54;
  for (let i = 0; i < img.length; i += 4) {
    view.setUint8(offset++, img[i + 2]); // B
    view.setUint8(offset++, img[i + 1]); // G
    view.setUint8(offset++, img[i]);     // R
    view.setUint8(offset++, img[i + 3]); // A
  }
  return new Blob([buffer], { type: 'image/bmp' });
}

export async function encodeICO(canvas: HTMLCanvasElement, size = 256): Promise<Blob> {
  const icoSize = clamp(size, 16, 256);
  const scaled = createCanvas(icoSize, icoSize);
  const sCtx = scaled.getContext('2d')!;
  sCtx.drawImage(canvas, 0, 0, icoSize, icoSize);

  const pngBlob = await new Promise<Blob>((resolve) =>
    scaled.toBlob((b) => resolve(b || new Blob()), 'image/png')
  );
  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());

  const headerSize = 6 + 16;
  const totalSize = headerSize + pngBytes.length;
  const buffer = new ArrayBuffer(totalSize);
  const view = new DataView(buffer);

  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type = 1 (ICO)
  view.setUint16(4, 1, true); // count = 1

  view.setUint8(6, icoSize === 256 ? 0 : icoSize);
  view.setUint8(7, icoSize === 256 ? 0 : icoSize);
  view.setUint8(8, 0);
  view.setUint8(9, 0);
  view.setUint16(10, 1, true);
  view.setUint16(12, 32, true);
  view.setUint32(14, pngBytes.length, true);
  view.setUint32(18, headerSize, true);

  new Uint8Array(buffer, headerSize).set(pngBytes);
  return new Blob([buffer], { type: 'image/x-icon' });
}

// =========================================================================
// HIGH-QUALITY RESAMPLING ENGINE (Lanczos-3 + CAS, Bicubic, Nearest)
// =========================================================================

function lanczosKernel(x: number, a = 3): number {
  const ax = Math.abs(x);
  if (ax < 1e-6) return 1;
  if (ax >= a) return 0;
  const px = Math.PI * ax;
  return (Math.sin(px) / px) * (Math.sin(px / a) / (px / a));
}

function mitchellKernel(x: number): number {
  const ax = Math.abs(x);
  if (ax >= 2) return 0;
  const B = 1 / 3;
  const C = 1 / 3;
  const ax2 = ax * ax;
  const ax3 = ax2 * ax;
  if (ax < 1) {
    return (
      ((12 - 9 * B - 6 * C) * ax3 +
        (-18 + 12 * B + 6 * C) * ax2 +
        (6 - 2 * B)) /
      6
    );
  }
  return (
    ((-B - 6 * C) * ax3 +
      (6 * B + 30 * C) * ax2 +
      (-12 * B - 48 * C) * ax +
      (8 * B + 24 * C)) /
    6
  );
}

function applyContrastAdaptiveSharpen(img: ImageData, strengthPct: number): ImageData {
  const strength = clamp(strengthPct / 100, 0, 1);
  if (strength <= 0.01) return img;
  const w = img.width;
  const h = img.height;
  const s = img.data;
  const out = new Uint8ClampedArray(s);
  const peak = 0.25 * strength + 0.08 * strength; // adaptive negative lobe weight

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = (y * w + x) * 4;
      if (s[idx + 3] === 0) continue;

      const idxT = ((y - 1) * w + x) * 4;
      const idxB = ((y + 1) * w + x) * 4;
      const idxL = (y * w + (x - 1)) * 4;
      const idxR = (y * w + (x + 1)) * 4;

      for (let c = 0; c < 3; c++) {
        const center = s[idx + c] / 255;
        const nT = s[idxT + c] / 255;
        const nB = s[idxB + c] / 255;
        const nL = s[idxL + c] / 255;
        const nR = s[idxR + c] / 255;

        const minN = Math.min(center, nT, nB, nL, nR);
        const maxN = Math.max(center, nT, nB, nL, nR);
        const range = Math.max(0.001, maxN - minN);
        // Contrast-adaptive weight: suppresses sharpening on already hard-clipped or flat noise
        const amp = clamp(Math.min(minN, 1 - maxN) / range, 0, 1);
        const wEdge = -peak * Math.sqrt(amp);

        const sharp =
          (center + wEdge * (nT + nB + nL + nR)) / (1 + 4 * wEdge);
        out[idx + c] = clamp(Math.round(sharp * 255), 0, 255);
      }
    }
  }
  return new ImageData(out, w, h);
}

export function resampleCanvas(
  source: HTMLCanvasElement,
  dstW: number,
  dstH: number,
  method: ResampleMethod = 'lanczos-cas',
  casStrength = 60
): HTMLCanvasElement {
  const tw = Math.max(1, Math.round(dstW));
  const th = Math.max(1, Math.round(dstH));
  if (tw === source.width && th === source.height) {
    return cloneCanvas(source);
  }

  const out = createCanvas(tw, th);
  const oCtx = out.getContext('2d')!;

  if (method === 'nearest') {
    oCtx.imageSmoothingEnabled = false;
    oCtx.drawImage(source, 0, 0, tw, th);
    return out;
  }

  const sw = source.width;
  const sh = source.height;
  const sData = source.getContext('2d')!.getImageData(0, 0, sw, sh).data;

  const isBicubic = method === 'bicubic';
  const baseRadius = isBicubic ? 2 : 3;
  const kernelFn = isBicubic ? mitchellKernel : (x: number) => lanczosKernel(x, 3);

  // Horizontal pass (premultiplied alpha in Float32Array)
  const scaleX = sw / tw;
  const supportX = scaleX > 1 ? baseRadius * scaleX : baseRadius;
  const filterScaleX = scaleX > 1 ? 1 / scaleX : 1;
  const tmp = new Float32Array(tw * sh * 4);

  for (let dx = 0; dx < tw; dx++) {
    const center = (dx + 0.5) * scaleX - 0.5;
    const left = Math.max(0, Math.floor(center - supportX));
    const right = Math.min(sw - 1, Math.ceil(center + supportX));
    const weights: number[] = [];
    let weightSum = 0;

    for (let sx = left; sx <= right; sx++) {
      const wVal = kernelFn((sx - center) * filterScaleX);
      weights.push(wVal);
      weightSum += wVal;
    }
    if (Math.abs(weightSum) < 1e-6) weightSum = 1;

    for (let y = 0; y < sh; y++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let k = 0; k < weights.length; k++) {
        const sx = left + k;
        const w = weights[k] / weightSum;
        const idx = (y * sw + sx) * 4;
        const alpha = sData[idx + 3] / 255;
        r += sData[idx] * alpha * w;
        g += sData[idx + 1] * alpha * w;
        b += sData[idx + 2] * alpha * w;
        a += sData[idx + 3] * w;
      }
      const oIdx = (y * tw + dx) * 4;
      tmp[oIdx] = r;
      tmp[oIdx + 1] = g;
      tmp[oIdx + 2] = b;
      tmp[oIdx + 3] = a;
    }
  }

  // Vertical pass + un-premultiply alpha
  const scaleY = sh / th;
  const supportY = scaleY > 1 ? baseRadius * scaleY : baseRadius;
  const filterScaleY = scaleY > 1 ? 1 / scaleY : 1;
  const outImg = oCtx.createImageData(tw, th);
  const dData = outImg.data;

  for (let dy = 0; dy < th; dy++) {
    const center = (dy + 0.5) * scaleY - 0.5;
    const top = Math.max(0, Math.floor(center - supportY));
    const bottom = Math.min(sh - 1, Math.ceil(center + supportY));
    const weights: number[] = [];
    let weightSum = 0;

    for (let sy = top; sy <= bottom; sy++) {
      const wVal = kernelFn((sy - center) * filterScaleY);
      weights.push(wVal);
      weightSum += wVal;
    }
    if (Math.abs(weightSum) < 1e-6) weightSum = 1;

    for (let x = 0; x < tw; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let k = 0; k < weights.length; k++) {
        const sy = top + k;
        const w = weights[k] / weightSum;
        const idx = (sy * tw + x) * 4;
        r += tmp[idx] * w;
        g += tmp[idx + 1] * w;
        b += tmp[idx + 2] * w;
        a += tmp[idx + 3] * w;
      }
      const oIdx = (dy * tw + x) * 4;
      const outA = clamp(a, 0, 255);
      dData[oIdx + 3] = Math.round(outA);
      if (outA > 0.5) {
        const norm = 255 / outA;
        dData[oIdx] = clamp(Math.round(r * norm), 0, 255);
        dData[oIdx + 1] = clamp(Math.round(g * norm), 0, 255);
        dData[oIdx + 2] = clamp(Math.round(b * norm), 0, 255);
      }
    }
  }

  const finalImg =
    method === 'lanczos-cas'
      ? applyContrastAdaptiveSharpen(outImg, casStrength)
      : outImg;
  oCtx.putImageData(finalImg, 0, 0);
  return out;
}

// =========================================================================
// SELECTION MASKING & SELECTION-ONLY TRANSFORM HELPERS
// =========================================================================

export function mergeImageDataWithSelection(
  original: ImageData,
  filtered: ImageData,
  selection: SelectionState | null
): ImageData {
  if (!selection) return filtered;
  const w = original.width;
  const h = original.height;
  const out = new ImageData(new Uint8ClampedArray(original.data), w, h);
  const dst = out.data;
  const src = filtered.data;

  const minX = clamp(Math.floor(selection.bounds.x), 0, w - 1);
  const minY = clamp(Math.floor(selection.bounds.y), 0, h - 1);
  const maxX = clamp(Math.ceil(selection.bounds.x + selection.bounds.width), 0, w);
  const maxY = clamp(Math.ceil(selection.bounds.y + selection.bounds.height), 0, h);

  for (let y = minY; y < maxY; y++) {
    for (let x = minX; x < maxX; x++) {
      if (isPointInSelection(x, y, selection, w)) {
        const i = (y * w + x) * 4;
        dst[i] = src[i];
        dst[i + 1] = src[i + 1];
        dst[i + 2] = src[i + 2];
        dst[i + 3] = src[i + 3];
      }
    }
  }
  return out;
}

export function mergePreviewImageDataWithSelection(
  original: ImageData,
  filtered: ImageData,
  selection: SelectionState | null,
  docWidth: number,
  docHeight: number
): ImageData {
  if (!selection) return filtered;
  const pw = original.width;
  const ph = original.height;
  const out = new ImageData(new Uint8ClampedArray(original.data), pw, ph);
  const dst = out.data;
  const src = filtered.data;
  const sx = docWidth / Math.max(1, pw);
  const sy = docHeight / Math.max(1, ph);

  for (let py = 0; py < ph; py++) {
    const docY = Math.min(docHeight - 1, Math.floor(py * sy));
    for (let px = 0; px < pw; px++) {
      const docX = Math.min(docWidth - 1, Math.floor(px * sx));
      if (isPointInSelection(docX, docY, selection, docWidth)) {
        const i = (py * pw + px) * 4;
        dst[i] = src[i];
        dst[i + 1] = src[i + 1];
        dst[i + 2] = src[i + 2];
        dst[i + 3] = src[i + 3];
      }
    }
  }
  return out;
}

export function transformSelectionRegionOnLayer(
  layerCanvas: HTMLCanvasElement,
  selection: SelectionState,
  docWidth: number,
  docHeight: number,
  op: 'flip-h' | 'flip-v' | 'rot-90' | 'rot-270' | 'rot-180'
): SelectionState {
  const { canvas: extracted, x: bx, y: by } = extractSelectionFromCanvas(
    layerCanvas,
    selection,
    docWidth
  );
  clearSelectionFromCanvas(layerCanvas, selection, docWidth);

  const bw = extracted.width;
  const bh = extracted.height;
  const isQuarter = op === 'rot-90' || op === 'rot-270';
  const nw = isQuarter ? bh : bw;
  const nh = isQuarter ? bw : bh;

  const transformed = createCanvas(nw, nh);
  const tCtx = transformed.getContext('2d')!;
  tCtx.save();
  if (op === 'flip-h') {
    tCtx.translate(nw, 0);
    tCtx.scale(-1, 1);
  } else if (op === 'flip-v') {
    tCtx.translate(0, nh);
    tCtx.scale(1, -1);
  } else if (op === 'rot-90') {
    tCtx.translate(nw, 0);
    tCtx.rotate(Math.PI / 2);
  } else if (op === 'rot-270') {
    tCtx.translate(0, nh);
    tCtx.rotate(-Math.PI / 2);
  } else {
    tCtx.translate(nw, nh);
    tCtx.rotate(Math.PI);
  }
  tCtx.drawImage(extracted, 0, 0);
  tCtx.restore();

  const cx = bx + bw / 2;
  const cy = by + bh / 2;
  const nx = Math.round(cx - nw / 2);
  const ny = Math.round(cy - nh / 2);

  layerCanvas.getContext('2d')!.drawImage(transformed, nx, ny);

  if (selection.type === 'box' || selection.type === 'sphere') {
    const clampedX = clamp(nx, 0, docWidth - 1);
    const clampedY = clamp(ny, 0, docHeight - 1);
    const clampedW = clamp(nx + nw - clampedX, 1, docWidth - clampedX);
    const clampedH = clamp(ny + nh - clampedY, 1, docHeight - clampedY);
    return {
      type: selection.type,
      bounds: { x: clampedX, y: clampedY, width: clampedW, height: clampedH },
    };
  }

  if (selection.type === 'custom' && selection.polygon) {
    const transformPt = (p: Point2D): Point2D => {
      const lx = p.x - bx;
      const ly = p.y - by;
      let tx = lx;
      let ty = ly;
      if (op === 'flip-h') tx = bw - lx;
      else if (op === 'flip-v') ty = bh - ly;
      else if (op === 'rot-90') {
        tx = bh - ly;
        ty = lx;
      } else if (op === 'rot-270') {
        tx = ly;
        ty = bw - lx;
      } else {
        tx = bw - lx;
        ty = bh - ly;
      }
      return { x: nx + tx, y: ny + ty };
    };
    const nextPoly = selection.polygon.map(transformPt);
    const raster = rasterizePolygonSelection(nextPoly, docWidth, docHeight);
    if (raster) return raster;
  }

  // Fallback for mask selection: transform mask buffer directly
  if (selection.mask) {
    const nextMask = new Uint8ClampedArray(docWidth * docHeight);
    let minX = docWidth;
    let minY = docHeight;
    let maxX = -1;
    let maxY = -1;
    for (let ly = 0; ly < bh; ly++) {
      for (let lx = 0; lx < bw; lx++) {
        const oldIdx = (by + ly) * docWidth + (bx + lx);
        if ((selection.mask[oldIdx] ?? 0) <= 127) continue;
        let tx = lx;
        let ty = ly;
        if (op === 'flip-h') tx = bw - 1 - lx;
        else if (op === 'flip-v') ty = bh - 1 - ly;
        else if (op === 'rot-90') {
          tx = bh - 1 - ly;
          ty = lx;
        } else if (op === 'rot-270') {
          tx = ly;
          ty = bw - 1 - lx;
        } else {
          tx = bw - 1 - lx;
          ty = bh - 1 - ly;
        }
        const gx = nx + tx;
        const gy = ny + ty;
        if (gx >= 0 && gy >= 0 && gx < docWidth && gy < docHeight) {
          nextMask[gy * docWidth + gx] = 255;
          if (gx < minX) minX = gx;
          if (gy < minY) minY = gy;
          if (gx > maxX) maxX = gx;
          if (gy > maxY) maxY = gy;
        }
      }
    }
    if (maxX >= minX && maxY >= minY) {
      return {
        type: 'mask',
        mask: nextMask,
        bounds: { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
      };
    }
  }

  return {
    type: 'box',
    bounds: {
      x: clamp(nx, 0, docWidth - 1),
      y: clamp(ny, 0, docHeight - 1),
      width: Math.max(1, Math.min(nw, docWidth)),
      height: Math.max(1, Math.min(nh, docHeight)),
    },
  };
}

// =========================================================================
// ANIME & CLEAN TEXTURE STYLIZER (Bilateral + O(1) Kuwahara + XDoG Ink)
// =========================================================================

export type AnimeStylizePreset =
  | 'anime-cel'
  | 'painterly-ghibli'
  | 'game-pbr'
  | 'comic-ink';

export interface AnimeStylizeOptions {
  preset: AnimeStylizePreset;
  smoothing: number; // 0..100
  kuwaharaRadius: number; // 0..5
  celBands: number; // 0 (smooth) or 2..14
  vibrance: number; // -30..80
  warmCoolGrading: number; // 0..100
  inkStrength: number; // 0..100
  inkCleanliness: number; // 10..100
  inkColor: string;
}

function fastBilateralPass(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  radius: number,
  sigmaColor: number
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(src.length);
  const rangeLut = new Float32Array(768);
  const denom = 2 * sigmaColor * sigmaColor;
  for (let d = 0; d < 768; d++) {
    rangeLut[d] = Math.exp(-(d * d) / denom);
  }
  const spatialSigma = Math.max(1, radius * 0.85);
  const sDenom = 2 * spatialSigma * spatialSigma;
  const kSize = radius * 2 + 1;
  const spatialLut = new Float32Array(kSize * kSize);
  for (let ky = -radius; ky <= radius; ky++) {
    for (let kx = -radius; kx <= radius; kx++) {
      spatialLut[(ky + radius) * kSize + (kx + radius)] = Math.exp(
        -(kx * kx + ky * ky) / sDenom
      );
    }
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const cIdx = (y * w + x) * 4;
      const ca = src[cIdx + 3];
      if (ca === 0) {
        out[cIdx + 3] = 0;
        continue;
      }
      const cr = src[cIdx];
      const cg = src[cIdx + 1];
      const cb = src[cIdx + 2];
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let wSum = 0;

      for (let ky = -radius; ky <= radius; ky++) {
        const ny = y + ky < 0 ? 0 : y + ky >= h ? h - 1 : y + ky;
        const sRow = (ky + radius) * kSize;
        for (let kx = -radius; kx <= radius; kx++) {
          const nx = x + kx < 0 ? 0 : x + kx >= w ? w - 1 : x + kx;
          const nIdx = (ny * w + nx) * 4;
          const nr = src[nIdx];
          const ng = src[nIdx + 1];
          const nb = src[nIdx + 2];
          const diff =
            (cr > nr ? cr - nr : nr - cr) +
            (cg > ng ? cg - ng : ng - cg) +
            (cb > nb ? cb - nb : nb - cb);
          const weight = spatialLut[sRow + kx + radius] * rangeLut[diff];
          sr += nr * weight;
          sg += ng * weight;
          sb += nb * weight;
          wSum += weight;
        }
      }
      const inv = wSum > 1e-6 ? 1 / wSum : 1;
      out[cIdx] = clamp(Math.round(sr * inv), 0, 255);
      out[cIdx + 1] = clamp(Math.round(sg * inv), 0, 255);
      out[cIdx + 2] = clamp(Math.round(sb * inv), 0, 255);
      out[cIdx + 3] = ca;
    }
  }
  return out;
}

function fastIntegralKuwahara(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  radius: number
): Uint8ClampedArray<ArrayBuffer> {
  const r = clamp(Math.round(radius), 1, 6);
  const stride = w + 1;
  const size = stride * (h + 1);
  const satR = new Float64Array(size);
  const satG = new Float64Array(size);
  const satB = new Float64Array(size);
  const satL = new Float64Array(size);
  const satL2 = new Float64Array(size);

  for (let y = 0; y < h; y++) {
    let rowR = 0, rowG = 0, rowB = 0, rowL = 0, rowL2 = 0;
    const prevRow = y * stride;
    const curRow = (y + 1) * stride;
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const cr = src[idx];
      const cg = src[idx + 1];
      const cb = src[idx + 2];
      const l = 0.299 * cr + 0.587 * cg + 0.114 * cb;
      rowR += cr;
      rowG += cg;
      rowB += cb;
      rowL += l;
      rowL2 += l * l;
      const pos = curRow + x + 1;
      const up = prevRow + x + 1;
      satR[pos] = satR[up] + rowR;
      satG[pos] = satG[up] + rowG;
      satB[pos] = satB[up] + rowB;
      satL[pos] = satL[up] + rowL;
      satL2[pos] = satL2[up] + rowL2;
    }
  }

  const query = (sat: Float64Array, x0: number, y0: number, x1: number, y1: number) =>
    sat[(y1 + 1) * stride + (x1 + 1)] -
    sat[y0 * stride + (x1 + 1)] -
    sat[(y1 + 1) * stride + x0] +
    sat[y0 * stride + x0];

  const out = new Uint8ClampedArray(src.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (src[idx + 3] === 0) {
        out[idx + 3] = 0;
        continue;
      }

      const quads: [number, number, number, number][] = [
        [Math.max(0, x - r), Math.max(0, y - r), x, y],
        [x, Math.max(0, y - r), Math.min(w - 1, x + r), y],
        [Math.max(0, x - r), y, x, Math.min(h - 1, y + r)],
        [x, y, Math.min(w - 1, x + r), Math.min(h - 1, y + r)],
      ];

      let bestVar = Infinity;
      let bestR = src[idx];
      let bestG = src[idx + 1];
      let bestB = src[idx + 2];

      for (let q = 0; q < 4; q++) {
        const [x0, y0, x1, y1] = quads[q];
        const cnt = (x1 - x0 + 1) * (y1 - y0 + 1);
        const sumL = query(satL, x0, y0, x1, y1);
        const sumL2 = query(satL2, x0, y0, x1, y1);
        const meanL = sumL / cnt;
        const variance = sumL2 / cnt - meanL * meanL;
        if (variance < bestVar) {
          bestVar = variance;
          bestR = query(satR, x0, y0, x1, y1) / cnt;
          bestG = query(satG, x0, y0, x1, y1) / cnt;
          bestB = query(satB, x0, y0, x1, y1) / cnt;
        }
      }

      out[idx] = clamp(Math.round(bestR), 0, 255);
      out[idx + 1] = clamp(Math.round(bestG), 0, 255);
      out[idx + 2] = clamp(Math.round(bestB), 0, 255);
      out[idx + 3] = src[idx + 3];
    }
  }
  return out;
}

function boxBlurScalar(buf: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  const size = r * 2 + 1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let k = -r; k <= r; k++) {
        const nx = x + k < 0 ? 0 : x + k >= w ? w - 1 : x + k;
        s += buf[row + nx];
      }
      tmp[row + x] = s / size;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let k = -r; k <= r; k++) {
        const ny = y + k < 0 ? 0 : y + k >= h ? h - 1 : y + k;
        s += tmp[ny * w + x];
      }
      out[y * w + x] = s / size;
    }
  }
  return out;
}

export function applyAnimeStylizer(
  img: ImageData,
  opts: AnimeStylizeOptions
): ImageData {
  const w = img.width;
  const h = img.height;
  let work = new Uint8ClampedArray(img.data);

  // 1. Edge-Preserving Bilateral Smoothing (removes realistic surface grain)
  if (opts.smoothing > 0) {
    const passes = opts.smoothing >= 70 ? 2 : 1;
    const radius = opts.smoothing >= 45 ? 3 : 2;
    const sigmaC = 22 + (opts.smoothing / 100) * 52;
    for (let p = 0; p < passes; p++) {
      work = fastBilateralPass(work, w, h, radius, sigmaC);
    }
  }

  // 2. O(1) Integral Kuwahara Painterly Brush Region Filter
  if (opts.kuwaharaRadius >= 1) {
    const kOut = fastIntegralKuwahara(work, w, h, opts.kuwaharaRadius);
    // Blend slightly with bilateral output in anime-cel so fine silhouettes stay razor sharp
    const kMix = opts.preset === 'painterly-ghibli' ? 1.0 : 0.85;
    if (kMix < 1) {
      for (let i = 0; i < work.length; i += 4) {
        work[i] = Math.round(work[i] * (1 - kMix) + kOut[i] * kMix);
        work[i + 1] = Math.round(work[i + 1] * (1 - kMix) + kOut[i + 1] * kMix);
        work[i + 2] = Math.round(work[i + 2] * (1 - kMix) + kOut[i + 2] * kMix);
      }
    } else {
      work = kOut;
    }
  }

  // 3. Clean HSV Cel-Shading + Anime Vibrance + Warm/Cool Grading
  const bands = opts.celBands;
  const vibFactor = 1 + opts.vibrance / 100;
  const wcStrength = clamp(opts.warmCoolGrading / 100, 0, 1);

  for (let i = 0; i < work.length; i += 4) {
    if (work[i + 3] === 0) continue;
    const hsv = rgbToHsv(work[i], work[i + 1], work[i + 2]);
    let val = hsv.v;
    if (bands >= 2) {
      const step = 100 / bands;
      const snapped = Math.round(val / step) * step;
      // Soft-stepped cel bands (82% quantized + 18% smooth) avoids harsh banding artifacts
      val = clamp(val * 0.18 + snapped * 0.82, 0, 100);
    }
    // Slight vibrance curve (boosts muted tones more than already neon ones)
    const satBoost = hsv.s < 75 ? vibFactor : 1 + (vibFactor - 1) * 0.45;
    const sat = clamp(hsv.s * satBoost, 0, 100);
    const rgb = hsvToRgb(hsv.h, sat, val);

    let r = rgb.r;
    let g = rgb.g;
    let b = rgb.b;

    if (wcStrength > 0.01) {
      const lumNorm = val / 100;
      if (lumNorm < 0.45) {
        // Cool violet/blue shadow tint (classic anime shadow feel)
        const t = (0.45 - lumNorm) * wcStrength * 0.35;
        r = r * (1 - t * 0.4);
        g = g * (1 - t * 0.15);
        b = clamp(b + 28 * t, 0, 255);
      } else if (lumNorm > 0.65) {
        // Warm golden highlight lift
        const t = (lumNorm - 0.65) * wcStrength * 0.38;
        r = clamp(r + 26 * t, 0, 255);
        g = clamp(g + 16 * t, 0, 255);
      }
    }

    work[i] = clamp(Math.round(r), 0, 255);
    work[i + 1] = clamp(Math.round(g), 0, 255);
    work[i + 2] = clamp(Math.round(b), 0, 255);
  }

  // 4. Clean XDoG Anime Ink Lines (computed from smoothed luminance to ignore noise!)
  if (opts.inkStrength > 0) {
    const lumBuf = new Float32Array(w * h);
    for (let p = 0; p < w * h; p++) {
      const i = p * 4;
      lumBuf[p] = 0.299 * work[i] + 0.587 * work[i + 1] + 0.114 * work[i + 2];
    }
    const g1 = boxBlurScalar(lumBuf, w, h, 1);
    const g2 = boxBlurScalar(lumBuf, w, h, opts.preset === 'comic-ink' ? 3 : 2);
    const inkRgb = hexToRgb(opts.inkColor);
    const inkMax = clamp(opts.inkStrength / 100, 0, 1);
    const noiseGate = 2.5 + (opts.inkCleanliness / 100) * 14;

    for (let p = 0; p < w * h; p++) {
      const i = p * 4;
      if (work[i + 3] === 0) continue;
      // Extended Difference of Gaussians response (negative at dark structural contours)
      const dog = g1[p] - 0.98 * g2[p];
      if (dog < -noiseGate) {
        const edgeMag = clamp((-dog - noiseGate) / (noiseGate * 0.85), 0, 1);
        const alpha = edgeMag * inkMax;
        work[i] = Math.round(work[i] * (1 - alpha) + inkRgb.r * alpha);
        work[i + 1] = Math.round(work[i + 1] * (1 - alpha) + inkRgb.g * alpha);
        work[i + 2] = Math.round(work[i + 2] * (1 - alpha) + inkRgb.b * alpha);
      }
    }
  }

  return new ImageData(work, w, h);
}

// =========================================================================
// TRUE SEAMLESS TEXTURE EDITOR
// (Periodic Illumination Equalizer + Efros-Freeman DP Cut + Multi-Band Blend)
// =========================================================================

export type SeamlessMethod = 'quilted' | 'multiband' | 'mirror' | 'offset-only';

export interface SeamlessOptions {
  method: SeamlessMethod;
  delightStrength: number; // 0..100
  overlapPct: number; // 10..45
  featherPx: number; // 0..12
  offsetX: number; // 0..100 (%)
  offsetY: number; // 0..100 (%)
}

function toroidalShift(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  dx: number,
  dy: number
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(src.length);
  const sxOff = ((dx % w) + w) % w;
  const syOff = ((dy % h) + h) % h;
  for (let y = 0; y < h; y++) {
    const ny = (y + syOff) % h;
    for (let x = 0; x < w; x++) {
      const nx = (x + sxOff) % w;
      const si = (y * w + x) * 4;
      const di = (ny * w + nx) * 4;
      out[di] = src[si];
      out[di + 1] = src[si + 1];
      out[di + 2] = src[si + 2];
      out[di + 3] = src[si + 3];
    }
  }
  return out;
}

/** Periodic wrap-around low-frequency illumination equalization (preserves 100% sharp detail!) */
function equalizePeriodicIllumination(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  strengthPct: number
): Uint8ClampedArray<ArrayBuffer> {
  const strength = clamp(strengthPct / 100, 0, 1);
  if (strength <= 0.01 || w < 8 || h < 8) {
    const copy = new Uint8ClampedArray(src.length);
    copy.set(src);
    return copy;
  }

  const rx = clamp(Math.round(w * 0.16), 4, Math.floor(w / 2) - 1);
  const ry = clamp(Math.round(h * 0.16), 4, Math.floor(h / 2) - 1);
  const tmp = new Float32Array(w * h * 3);
  const low = new Float32Array(w * h * 3);

  const wxSize = rx * 2 + 1;
  for (let y = 0; y < h; y++) {
    let sr = 0, sg = 0, sb = 0;
    for (let k = -rx; k <= rx; k++) {
      const nx = ((k % w) + w) % w;
      const i = (y * w + nx) * 4;
      sr += src[i];
      sg += src[i + 1];
      sb += src[i + 2];
    }
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 3;
      tmp[o] = sr / wxSize;
      tmp[o + 1] = sg / wxSize;
      tmp[o + 2] = sb / wxSize;
      const xOut = ((x - rx) % w + w) % w;
      const xIn = (x + rx + 1) % w;
      const iOut = (y * w + xOut) * 4;
      const iIn = (y * w + xIn) * 4;
      sr += src[iIn] - src[iOut];
      sg += src[iIn + 1] - src[iOut + 1];
      sb += src[iIn + 2] - src[iOut + 2];
    }
  }

  const wySize = ry * 2 + 1;
  let globalR = 0, globalG = 0, globalB = 0;
  for (let x = 0; x < w; x++) {
    let sr = 0, sg = 0, sb = 0;
    for (let k = -ry; k <= ry; k++) {
      const ny = ((k % h) + h) % h;
      const i = (ny * w + x) * 3;
      sr += tmp[i];
      sg += tmp[i + 1];
      sb += tmp[i + 2];
    }
    for (let y = 0; y < h; y++) {
      const o = (y * w + x) * 3;
      const lr = sr / wySize;
      const lg = sg / wySize;
      const lb = sb / wySize;
      low[o] = lr;
      low[o + 1] = lg;
      low[o + 2] = lb;
      globalR += lr;
      globalG += lg;
      globalB += lb;
      const yOut = ((y - ry) % h + h) % h;
      const yIn = (y + ry + 1) % h;
      const iOut = (yOut * w + x) * 3;
      const iIn = (yIn * w + x) * 3;
      sr += tmp[iIn] - tmp[iOut];
      sg += tmp[iIn + 1] - tmp[iOut + 1];
      sb += tmp[iIn + 2] - tmp[iOut + 2];
    }
  }

  const invPixels = 1 / (w * h);
  globalR *= invPixels;
  globalG *= invPixels;
  globalB *= invPixels;

  const out = new Uint8ClampedArray(src.length);
  for (let p = 0; p < w * h; p++) {
    const i4 = p * 4;
    const i3 = p * 3;
    out[i4] = clamp(Math.round(src[i4] + (globalR - low[i3]) * strength), 0, 255);
    out[i4 + 1] = clamp(Math.round(src[i4 + 1] + (globalG - low[i3 + 1]) * strength), 0, 255);
    out[i4 + 2] = clamp(Math.round(src[i4 + 2] + (globalB - low[i3 + 2]) * strength), 0, 255);
    out[i4 + 3] = src[i4 + 3];
  }
  return out;
}

function rgbDiffSq(
  a: Uint8ClampedArray,
  ai: number,
  b: Uint8ClampedArray,
  bi: number
): number {
  const dr = a[ai] - b[bi];
  const dg = a[ai + 1] - b[bi + 1];
  const db = a[ai + 2] - b[bi + 2];
  return dr * dr + dg * dg + db * db;
}

/** Efros-Freeman Minimum-Error Boundary Cut along a vertical overlap strip (height h, width bandW) */
function findMinErrorVerticalCut(
  base: Uint8ClampedArray,
  patch: Uint8ClampedArray,
  w: number,
  h: number,
  baseStartX: number,
  patchStartX: number,
  patchW: number,
  bandW: number
): Int32Array {
  const dp = new Float32Array(h * bandW);
  for (let bx = 0; bx < bandW; bx++) {
    const bi = (0 * w + (baseStartX + bx)) * 4;
    const pi = (0 * patchW + (patchStartX + bx)) * 4;
    dp[bx] = rgbDiffSq(base, bi, patch, pi);
  }
  for (let y = 1; y < h; y++) {
    const prevRow = (y - 1) * bandW;
    const curRow = y * bandW;
    for (let bx = 0; bx < bandW; bx++) {
      let best = dp[prevRow + bx];
      if (bx > 0 && dp[prevRow + bx - 1] < best) best = dp[prevRow + bx - 1];
      if (bx < bandW - 1 && dp[prevRow + bx + 1] < best) best = dp[prevRow + bx + 1];
      const bi = (y * w + (baseStartX + bx)) * 4;
      const pi = (y * patchW + (patchStartX + bx)) * 4;
      dp[curRow + bx] = best + rgbDiffSq(base, bi, patch, pi);
    }
  }
  const cut = new Int32Array(h);
  let minIdx = 0;
  const lastRow = (h - 1) * bandW;
  for (let bx = 1; bx < bandW; bx++) {
    if (dp[lastRow + bx] < dp[lastRow + minIdx]) minIdx = bx;
  }
  cut[h - 1] = minIdx;
  for (let y = h - 2; y >= 0; y--) {
    const c = cut[y + 1];
    const row = y * bandW;
    let bestX = c;
    let bestV = dp[row + c];
    if (c > 0 && dp[row + c - 1] < bestV) {
      bestV = dp[row + c - 1];
      bestX = c - 1;
    }
    if (c < bandW - 1 && dp[row + c + 1] < bestV) {
      bestX = c + 1;
    }
    cut[y] = bestX;
  }
  return cut;
}

/** Efros-Freeman Minimum-Error Boundary Cut along a horizontal overlap strip (width w, height bandH) */
function findMinErrorHorizontalCut(
  base: Uint8ClampedArray,
  patch: Uint8ClampedArray,
  w: number,
  baseStartY: number,
  patchStartY: number,
  bandH: number
): Int32Array {
  const dp = new Float32Array(w * bandH);
  for (let by = 0; by < bandH; by++) {
    const bi = ((baseStartY + by) * w + 0) * 4;
    const pi = ((patchStartY + by) * w + 0) * 4;
    dp[by] = rgbDiffSq(base, bi, patch, pi);
  }
  for (let x = 1; x < w; x++) {
    const prevCol = (x - 1) * bandH;
    const curCol = x * bandH;
    for (let by = 0; by < bandH; by++) {
      let best = dp[prevCol + by];
      if (by > 0 && dp[prevCol + by - 1] < best) best = dp[prevCol + by - 1];
      if (by < bandH - 1 && dp[prevCol + by + 1] < best) best = dp[prevCol + by + 1];
      const bi = ((baseStartY + by) * w + x) * 4;
      const pi = ((patchStartY + by) * w + x) * 4;
      dp[curCol + by] = best + rgbDiffSq(base, bi, patch, pi);
    }
  }
  const cut = new Int32Array(w);
  let minIdx = 0;
  const lastCol = (w - 1) * bandH;
  for (let by = 1; by < bandH; by++) {
    if (dp[lastCol + by] < dp[lastCol + minIdx]) minIdx = by;
  }
  cut[w - 1] = minIdx;
  for (let x = w - 2; x >= 0; x--) {
    const c = cut[x + 1];
    const col = x * bandH;
    let bestY = c;
    let bestV = dp[col + c];
    if (c > 0 && dp[col + c - 1] < bestV) {
      bestV = dp[col + c - 1];
      bestY = c - 1;
    }
    if (c < bandH - 1 && dp[col + c + 1] < bestV) {
      bestY = c + 1;
    }
    cut[x] = bestY;
  }
  return cut;
}

function smoothstep01(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function boxBlurRGBA(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  r: number
): Float32Array {
  const tmp = new Float32Array(w * h * 4);
  const out = new Float32Array(w * h * 4);
  const size = r * 2 + 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let k = -r; k <= r; k++) {
        const nx = clamp(x + k, 0, w - 1);
        const i = (y * w + nx) * 4;
        sr += src[i];
        sg += src[i + 1];
        sb += src[i + 2];
        sa += src[i + 3];
      }
      const o = (y * w + x) * 4;
      tmp[o] = sr / size;
      tmp[o + 1] = sg / size;
      tmp[o + 2] = sb / size;
      tmp[o + 3] = sa / size;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let k = -r; k <= r; k++) {
        const ny = clamp(y + k, 0, h - 1);
        const i = (ny * w + x) * 4;
        sr += tmp[i];
        sg += tmp[i + 1];
        sb += tmp[i + 2];
        sa += tmp[i + 3];
      }
      const o = (y * w + x) * 4;
      out[o] = sr / size;
      out[o + 1] = sg / size;
      out[o + 2] = sb / size;
      out[o + 3] = sa / size;
    }
  }
  return out;
}

export function applySeamlessTexture(
  img: ImageData,
  opts: SeamlessOptions
): ImageData {
  const w = img.width;
  const h = img.height;
  const offPxX = Math.round((opts.offsetX / 100) * w);
  const offPxY = Math.round((opts.offsetY / 100) * h);

  if (opts.method === 'mirror') {
    const out = new Uint8ClampedArray(img.data.length);
    const hw = Math.max(1, Math.floor(w / 2));
    const hh = Math.max(1, Math.floor(h / 2));
    for (let y = 0; y < h; y++) {
      const sy = y < hh ? y : Math.max(0, h - 1 - y);
      for (let x = 0; x < w; x++) {
        const sx = x < hw ? x : Math.max(0, w - 1 - x);
        const si = (sy * w + sx) * 4;
        const di = (y * w + x) * 4;
        out[di] = img.data[si];
        out[di + 1] = img.data[si + 1];
        out[di + 2] = img.data[si + 2];
        out[di + 3] = img.data[si + 3];
      }
    }
    const shifted =
      offPxX !== 0 || offPxY !== 0 ? toroidalShift(out, w, h, offPxX, offPxY) : out;
    return new ImageData(shifted, w, h);
  }

  // Step 1: Periodic Illumination Equalization (fixes uneven lighting without blurring details)
  const equalized = equalizePeriodicIllumination(img.data, w, h, opts.delightStrength);

  if (opts.method === 'offset-only') {
    const shifted = toroidalShift(equalized, w, h, offPxX, offPxY);
    return new ImageData(shifted, w, h);
  }

  // Step 2: Toroidal shift by (w/2, h/2) so outer boundaries are 100% seamless and seams sit at center
  const halfW = Math.floor(w / 2);
  const halfH = Math.floor(h / 2);
  const work = toroidalShift(equalized, w, h, halfW, halfH);

  const overlapRatio = clamp(opts.overlapPct / 100, 0.1, 0.44);

  // --- Heal Vertical Center Seam (x = halfW) ---
  if (w >= 16) {
    let pw = clamp(Math.round(w * overlapRatio), 8, Math.floor(w * 0.42));
    if (pw % 2 !== 0) pw++;
    const destLeft = halfW - pw / 2;
    const bandW = clamp(Math.round(pw * 0.28), 3, Math.min(28, Math.floor(pw / 2) - 1));

    // Search best-matching interior strip away from center seam
    let bestSrcX = Math.max(1, Math.round(w * 0.14));
    let bestScore = Infinity;
    const stride = Math.max(2, Math.floor(w / 48));
    const yStep = Math.max(1, Math.floor(h / 48));

    const tryCandidate = (candX: number) => {
      if (candX < 0 || candX + pw > w) return;
      if (candX <= halfW && candX + pw >= halfW) return;
      let score = 0;
      for (let y = 0; y < h; y += yStep) {
        for (let bx = 0; bx < bandW; bx += 2) {
          score += rgbDiffSq(
            work,
            (y * w + (destLeft + bx)) * 4,
            work,
            (y * w + (candX + bx)) * 4
          );
          const rx = pw - bandW + bx;
          score += rgbDiffSq(
            work,
            (y * w + (destLeft + rx)) * 4,
            work,
            (y * w + (candX + rx)) * 4
          );
        }
      }
      if (score < bestScore) {
        bestScore = score;
        bestSrcX = candX;
      }
    };

    for (let cx = 2; cx <= halfW - pw - 2; cx += stride) tryCandidate(cx);
    for (let cx = halfW + 2; cx <= w - pw - 2; cx += stride) tryCandidate(cx);

    const vPatch = new Uint8ClampedArray(pw * h * 4);
    for (let y = 0; y < h; y++) {
      for (let px = 0; px < pw; px++) {
        const si = (y * w + (bestSrcX + px)) * 4;
        const di = (y * pw + px) * 4;
        vPatch[di] = work[si];
        vPatch[di + 1] = work[si + 1];
        vPatch[di + 2] = work[si + 2];
        vPatch[di + 3] = work[si + 3];
      }
    }

    if (opts.method === 'quilted') {
      const cutL = findMinErrorVerticalCut(work, vPatch, w, h, destLeft, 0, pw, bandW);
      const cutR = findMinErrorVerticalCut(
        work,
        vPatch,
        w,
        h,
        destLeft + pw - bandW,
        pw - bandW,
        pw,
        bandW
      );
      const feather = Math.max(0, opts.featherPx);
      for (let y = 0; y < h; y++) {
        const lBound = cutL[y];
        const rBound = pw - bandW + cutR[y];
        for (let px = 0; px < pw; px++) {
          const distInside = Math.min(px - lBound, rBound - px);
          let alpha = 0;
          if (feather <= 0.01) {
            alpha = distInside >= 0 ? 1 : 0;
          } else {
            alpha = smoothstep01((distInside + feather) / (2 * feather));
          }
          if (alpha > 0) {
            const wi = (y * w + (destLeft + px)) * 4;
            const pi = (y * pw + px) * 4;
            work[wi] = Math.round(work[wi] * (1 - alpha) + vPatch[pi] * alpha);
            work[wi + 1] = Math.round(work[wi + 1] * (1 - alpha) + vPatch[pi + 1] * alpha);
            work[wi + 2] = Math.round(work[wi + 2] * (1 - alpha) + vPatch[pi + 2] * alpha);
            work[wi + 3] = Math.round(work[wi + 3] * (1 - alpha) + vPatch[pi + 3] * alpha);
          }
        }
      }
    } else {
      // Multi-band frequency-separated pyramid blend across vertical patch
      const baseStrip = new Uint8ClampedArray(pw * h * 4);
      for (let y = 0; y < h; y++) {
        for (let px = 0; px < pw; px++) {
          const si = (y * w + (destLeft + px)) * 4;
          const di = (y * pw + px) * 4;
          baseStrip[di] = work[si];
          baseStrip[di + 1] = work[si + 1];
          baseStrip[di + 2] = work[si + 2];
          baseStrip[di + 3] = work[si + 3];
        }
      }
      const lowBase = boxBlurRGBA(baseStrip, pw, h, Math.max(3, Math.round(bandW * 0.6)));
      const lowPatch = boxBlurRGBA(vPatch, pw, h, Math.max(3, Math.round(bandW * 0.6)));
      const cutL = findMinErrorVerticalCut(work, vPatch, w, h, destLeft, 0, pw, bandW);
      const cutR = findMinErrorVerticalCut(
        work,
        vPatch,
        w,
        h,
        destLeft + pw - bandW,
        pw - bandW,
        pw,
        bandW
      );
      const detailFeather = Math.max(1, Math.min(3, opts.featherPx));
      for (let y = 0; y < h; y++) {
        const lBound = cutL[y];
        const rBound = pw - bandW + cutR[y];
        for (let px = 0; px < pw; px++) {
          const distEdge = Math.min(px, pw - 1 - px);
          const lowAlpha = smoothstep01(distEdge / Math.max(2, bandW));
          const distCut = Math.min(px - lBound, rBound - px);
          const hiAlpha = smoothstep01((distCut + detailFeather) / (2 * detailFeather));
          const wi = (y * w + (destLeft + px)) * 4;
          const pi = (y * pw + px) * 4;
          for (let c = 0; c < 4; c++) {
            const bLow = lowBase[pi + c];
            const pLow = lowPatch[pi + c];
            const bHi = baseStrip[pi + c] - bLow;
            const pHi = vPatch[pi + c] - pLow;
            const merged =
              bLow * (1 - lowAlpha) + pLow * lowAlpha + bHi * (1 - hiAlpha) + pHi * hiAlpha;
            work[wi + c] = clamp(Math.round(merged), 0, 255);
          }
        }
      }
    }
  }

  // --- Heal Horizontal Center Seam (y = halfH) ---
  if (h >= 16) {
    let ph = clamp(Math.round(h * overlapRatio), 8, Math.floor(h * 0.42));
    if (ph % 2 !== 0) ph++;
    const destTop = halfH - ph / 2;
    const bandH = clamp(Math.round(ph * 0.28), 3, Math.min(28, Math.floor(ph / 2) - 1));

    let bestSrcY = Math.max(1, Math.round(h * 0.14));
    let bestScore = Infinity;
    const stride = Math.max(2, Math.floor(h / 48));
    const xStep = Math.max(1, Math.floor(w / 48));

    const tryCandidateY = (candY: number) => {
      if (candY < 0 || candY + ph > h) return;
      if (candY <= halfH && candY + ph >= halfH) return;
      let score = 0;
      for (let x = 0; x < w; x += xStep) {
        for (let by = 0; by < bandH; by += 2) {
          score += rgbDiffSq(
            work,
            ((destTop + by) * w + x) * 4,
            work,
            ((candY + by) * w + x) * 4
          );
          const ry = ph - bandH + by;
          score += rgbDiffSq(
            work,
            ((destTop + ry) * w + x) * 4,
            work,
            ((candY + ry) * w + x) * 4
          );
        }
      }
      if (score < bestScore) {
        bestScore = score;
        bestSrcY = candY;
      }
    };

    for (let cy = 2; cy <= halfH - ph - 2; cy += stride) tryCandidateY(cy);
    for (let cy = halfH + 2; cy <= h - ph - 2; cy += stride) tryCandidateY(cy);

    const hPatch = new Uint8ClampedArray(w * ph * 4);
    for (let py = 0; py < ph; py++) {
      for (let x = 0; x < w; x++) {
        const si = ((bestSrcY + py) * w + x) * 4;
        const di = (py * w + x) * 4;
        hPatch[di] = work[si];
        hPatch[di + 1] = work[si + 1];
        hPatch[di + 2] = work[si + 2];
        hPatch[di + 3] = work[si + 3];
      }
    }

    if (opts.method === 'quilted') {
      const cutT = findMinErrorHorizontalCut(work, hPatch, w, destTop, 0, bandH);
      const cutB = findMinErrorHorizontalCut(
        work,
        hPatch,
        w,
        destTop + ph - bandH,
        ph - bandH,
        bandH
      );
      const feather = Math.max(0, opts.featherPx);
      for (let x = 0; x < w; x++) {
        const tBound = cutT[x];
        const bBound = ph - bandH + cutB[x];
        for (let py = 0; py < ph; py++) {
          const distInside = Math.min(py - tBound, bBound - py);
          let alpha = 0;
          if (feather <= 0.01) {
            alpha = distInside >= 0 ? 1 : 0;
          } else {
            alpha = smoothstep01((distInside + feather) / (2 * feather));
          }
          if (alpha > 0) {
            const wi = ((destTop + py) * w + x) * 4;
            const pi = (py * w + x) * 4;
            work[wi] = Math.round(work[wi] * (1 - alpha) + hPatch[pi] * alpha);
            work[wi + 1] = Math.round(work[wi + 1] * (1 - alpha) + hPatch[pi + 1] * alpha);
            work[wi + 2] = Math.round(work[wi + 2] * (1 - alpha) + hPatch[pi + 2] * alpha);
            work[wi + 3] = Math.round(work[wi + 3] * (1 - alpha) + hPatch[pi + 3] * alpha);
          }
        }
      }
    } else {
      const baseStrip = new Uint8ClampedArray(w * ph * 4);
      for (let py = 0; py < ph; py++) {
        for (let x = 0; x < w; x++) {
          const si = ((destTop + py) * w + x) * 4;
          const di = (py * w + x) * 4;
          baseStrip[di] = work[si];
          baseStrip[di + 1] = work[si + 1];
          baseStrip[di + 2] = work[si + 2];
          baseStrip[di + 3] = work[si + 3];
        }
      }
      const lowBase = boxBlurRGBA(baseStrip, w, ph, Math.max(3, Math.round(bandH * 0.6)));
      const lowPatch = boxBlurRGBA(hPatch, w, ph, Math.max(3, Math.round(bandH * 0.6)));
      const cutT = findMinErrorHorizontalCut(work, hPatch, w, destTop, 0, bandH);
      const cutB = findMinErrorHorizontalCut(
        work,
        hPatch,
        w,
        destTop + ph - bandH,
        ph - bandH,
        bandH
      );
      const detailFeather = Math.max(1, Math.min(3, opts.featherPx));
      for (let x = 0; x < w; x++) {
        const tBound = cutT[x];
        const bBound = ph - bandH + cutB[x];
        for (let py = 0; py < ph; py++) {
          const distEdge = Math.min(py, ph - 1 - py);
          const lowAlpha = smoothstep01(distEdge / Math.max(2, bandH));
          const distCut = Math.min(py - tBound, bBound - py);
          const hiAlpha = smoothstep01((distCut + detailFeather) / (2 * detailFeather));
          const wi = ((destTop + py) * w + x) * 4;
          const pi = (py * w + x) * 4;
          for (let c = 0; c < 4; c++) {
            const bLow = lowBase[pi + c];
            const pLow = lowPatch[pi + c];
            const bHi = baseStrip[pi + c] - bLow;
            const pHi = hPatch[pi + c] - pLow;
            const merged =
              bLow * (1 - lowAlpha) + pLow * lowAlpha + bHi * (1 - hiAlpha) + pHi * hiAlpha;
            work[wi + c] = clamp(Math.round(merged), 0, 255);
          }
        }
      }
    }
  }

  // Step 3: Shift back to original coordinate frame (+ user toroidal offset)
  const finalResult = toroidalShift(work, w, h, -halfW + offPxX, -halfH + offPxY);
  return new ImageData(finalResult, w, h);
}

