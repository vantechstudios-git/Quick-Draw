import React, { useEffect, useRef, useState } from 'react';
import { Check, Grid2X2, RotateCcw, X } from 'lucide-react';
import { SelectionState } from '../types/editor';
import {
  applySeamlessTexture,
  createCanvas,
  extractSelectionFromCanvas,
  mergeImageDataWithSelection,
  SeamlessMethod,
  SeamlessOptions,
} from '../utils/imageProcessing';

interface SeamlessEditorDialogProps {
  open: boolean;
  sourceCanvas: HTMLCanvasElement | null;
  selection: SelectionState | null;
  docWidth: number;
  onClose: () => void;
  onApplyImageData: (label: string, result: ImageData) => void;
}

const DEFAULT_SEAMLESS: SeamlessOptions = {
  method: 'quilted',
  delightStrength: 75,
  overlapPct: 26,
  featherPx: 2,
  offsetX: 0,
  offsetY: 0,
};

const METHOD_META: Array<{ id: SeamlessMethod; label: string; desc: string }> = [
  {
    id: 'quilted',
    label: 'Quilted Seam Cut',
    desc: 'Sucht den pfadärmsten Schnitt um Steine/Struktur – volle Pixelschärfe ohne Blur-Balken',
  },
  {
    id: 'multiband',
    label: 'Multi-Band Pyramide',
    desc: 'Trennt Licht (weich) & Mikro-Detail (scharf) über Frequenz-Pyramide',
  },
  {
    id: 'mirror',
    label: 'Spiegel-Kachelung',
    desc: 'Garantiert nahtlose 4-Wege-Symmetrie für Muster',
  },
  {
    id: 'offset-only',
    label: 'Nur Versatz + De-Light',
    desc: 'Verschiebt die Textur zyklisch mit Beleuchtungs-Ausgleich',
  },
];

export const SeamlessEditorDialog: React.FC<SeamlessEditorDialogProps> = ({
  open,
  sourceCanvas,
  selection,
  docWidth,
  onClose,
  onApplyImageData,
}) => {
  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const [opts, setOpts] = useState<SeamlessOptions>(DEFAULT_SEAMLESS);
  const [tileView, setTileView] = useState<'2x2' | '3x3' | '1x1'>('2x2');
  const [showSeamGuides, setShowSeamGuides] = useState(true);

  useEffect(() => {
    if (!open || !sourceCanvas) return;
    const prev = previewRef.current;
    if (!prev) return;

    const workingSrc = selection
      ? extractSelectionFromCanvas(sourceCanvas, selection, docWidth).canvas
      : sourceCanvas;

    const maxTileBase = 240;
    const scale = Math.min(1, maxTileBase / Math.max(workingSrc.width, workingSrc.height));
    const tw = Math.max(16, Math.round(workingSrc.width * scale));
    const th = Math.max(16, Math.round(workingSrc.height * scale));

    const temp = createCanvas(tw, th);
    temp.getContext('2d')!.drawImage(workingSrc, 0, 0, tw, th);
    const srcImg = temp.getContext('2d')!.getImageData(0, 0, tw, th);
    const seamlessImg = applySeamlessTexture(srcImg, opts);

    const tileCanvas = createCanvas(tw, th);
    tileCanvas.getContext('2d')!.putImageData(seamlessImg, 0, 0);

    const reps = tileView === '3x3' ? 3 : tileView === '2x2' ? 2 : 1;
    prev.width = tw * reps;
    prev.height = th * reps;
    const pCtx = prev.getContext('2d')!;
    pCtx.clearRect(0, 0, prev.width, prev.height);

    for (let gy = 0; gy < reps; gy++) {
      for (let gx = 0; gx < reps; gx++) {
        pCtx.drawImage(tileCanvas, gx * tw, gy * th);
      }
    }

    if (showSeamGuides && reps > 1) {
      pCtx.save();
      pCtx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      pCtx.lineWidth = 1;
      pCtx.setLineDash([4, 4]);
      for (let gx = 1; gx < reps; gx++) {
        pCtx.beginPath();
        pCtx.moveTo(gx * tw + 0.5, 0);
        pCtx.lineTo(gx * tw + 0.5, prev.height);
        pCtx.stroke();
      }
      for (let gy = 1; gy < reps; gy++) {
        pCtx.beginPath();
        pCtx.moveTo(0, gy * th + 0.5);
        pCtx.lineTo(prev.width, gy * th + 0.5);
        pCtx.stroke();
      }
      pCtx.restore();
    }
  }, [open, sourceCanvas, selection, docWidth, opts, tileView, showSeamGuides]);

  if (!open) return null;

  const handleApply = () => {
    if (!sourceCanvas) return;
    const ctx = sourceCanvas.getContext('2d')!;
    const fullImg = ctx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);

    if (selection) {
      const { canvas: sub, x: bx, y: by } = extractSelectionFromCanvas(
        sourceCanvas,
        selection,
        docWidth
      );
      const subImg = sub.getContext('2d')!.getImageData(0, 0, sub.width, sub.height);
      const seamlessSub = applySeamlessTexture(subImg, opts);
      const tempCanvas = createCanvas(sourceCanvas.width, sourceCanvas.height);
      const tCtx = tempCanvas.getContext('2d')!;
      tCtx.putImageData(fullImg, 0, 0);
      const patchCanvas = createCanvas(sub.width, sub.height);
      patchCanvas.getContext('2d')!.putImageData(seamlessSub, 0, 0);
      tCtx.drawImage(patchCanvas, bx, by);
      const merged = mergeImageDataWithSelection(
        fullImg,
        tCtx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height),
        selection
      );
      onApplyImageData('True Seamless (Auswahl)', merged);
    } else {
      const res = applySeamlessTexture(fullImg, opts);
      onApplyImageData(`True Seamless (${opts.method})`, res);
    }
    onClose();
  };

  const renderSlider = (
    label: string,
    value: number,
    min: number,
    max: number,
    onChange: (v: number) => void,
    unit = ''
  ) => (
    <label className="block space-y-1 text-xs">
      <div className="flex justify-between">
        <span style={{ color: 'var(--qd-text-secondary)' }}>{label}</span>
        <span className="tabular-nums font-medium">
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[var(--qd-accent-primary)]"
      />
    </label>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]">
      <div
        className="qd-panel-surface w-full max-w-4xl overflow-hidden"
        style={{
          color: 'var(--qd-text-primary)',
          borderRadius: 'var(--qd-radius-lg)',
          border: '1px solid var(--qd-border-color)',
          boxShadow: 'var(--qd-shadow-pop)',
        }}
      >
        <div
          className="flex items-center justify-between px-4 py-3"
          style={{ borderBottom: '1px solid var(--qd-border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <Grid2X2 className="h-4 w-4" style={{ color: 'var(--qd-accent-primary)' }} />
            <h3 className="text-sm font-semibold">True Seamless Texture Editor</h3>
            {selection && (
              <span
                className="px-2 py-0.5 text-[10px] font-medium"
                style={{
                  backgroundColor: 'var(--qd-accent-soft)',
                  color: 'var(--qd-accent-primary)',
                  borderRadius: 'var(--qd-radius-sm)',
                }}
              >
                Auswahl-Bereich
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded p-1 hover:bg-black/10 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-5">
          {/* Left 3 cols: Multi-Tile Live Inspection */}
          <div className="flex flex-col gap-2.5 md:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1">
                {(['2x2', '3x3', '1x1'] as const).map((tv) => (
                  <button
                    key={tv}
                    onClick={() => setTileView(tv)}
                    className="px-2.5 py-1 text-[11px] font-medium"
                    style={{
                      borderRadius: 'var(--qd-radius-sm)',
                      backgroundColor:
                        tileView === tv ? 'var(--qd-accent-primary)' : 'var(--qd-bg-surface)',
                      color:
                        tileView === tv ? 'var(--qd-accent-text)' : 'var(--qd-text-secondary)',
                    }}
                  >
                    {tv === '1x1' ? 'Einzeln (1×1)' : `${tv} Kachel-Vorschau`}
                  </button>
                ))}
              </div>
              <label className="flex cursor-pointer items-center gap-1.5 text-[11px]">
                <input
                  type="checkbox"
                  checked={showSeamGuides}
                  onChange={(e) => setShowSeamGuides(e.target.checked)}
                  className="accent-[var(--qd-accent-primary)]"
                />
                <span>Kachelgrenzen zeigen</span>
              </label>
            </div>

            <div
              className="qd-checkerboard flex h-[340px] items-center justify-center overflow-hidden p-2"
              style={{
                borderRadius: 'var(--qd-radius-md)',
                border: '1px solid var(--qd-border-subtle)',
              }}
            >
              <canvas
                ref={previewRef}
                className="max-h-full max-w-full object-contain shadow"
              />
            </div>
          </div>

          {/* Right 2 cols: Method & Synthesis Parameters */}
          <div className="flex flex-col justify-between gap-3 md:col-span-2">
            <div className="space-y-3">
              <div className="space-y-1.5">
                <span className="text-xs font-semibold" style={{ color: 'var(--qd-text-secondary)' }}>
                  Synthese-Verfahren
                </span>
                <div className="grid grid-cols-1 gap-1.5">
                  {METHOD_META.map((m) => {
                    const active = opts.method === m.id;
                    return (
                      <button
                        key={m.id}
                        onClick={() => setOpts({ ...opts, method: m.id })}
                        className="p-2 text-left transition-colors"
                        style={{
                          borderRadius: 'var(--qd-radius-sm)',
                          backgroundColor: active
                            ? 'var(--qd-accent-soft)'
                            : 'var(--qd-bg-surface)',
                          border: active
                            ? '1px solid var(--qd-accent-primary)'
                            : '1px solid var(--qd-border-subtle)',
                        }}
                      >
                        <div
                          className="text-xs font-semibold"
                          style={{
                            color: active ? 'var(--qd-accent-primary)' : 'var(--qd-text-primary)',
                          }}
                        >
                          {m.label}
                        </div>
                        <div className="text-[10px] leading-tight" style={{ color: 'var(--qd-text-muted)' }}>
                          {m.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {opts.method !== 'mirror' &&
                renderSlider(
                  'Beleuchtungs-Ausgleich (De-Lighting)',
                  opts.delightStrength,
                  0,
                  100,
                  (v) => setOpts({ ...opts, delightStrength: v }),
                  '%'
                )}

              {(opts.method === 'quilted' || opts.method === 'multiband') && (
                <>
                  {renderSlider(
                    'Synthese-Überlappung',
                    opts.overlapPct,
                    10,
                    44,
                    (v) => setOpts({ ...opts, overlapPct: v }),
                    '%'
                  )}
                  {renderSlider(
                    'Mikro-Nahtglättung (0 = Pixel-Schnitt)',
                    opts.featherPx,
                    0,
                    12,
                    (v) => setOpts({ ...opts, featherPx: v }),
                    'px'
                  )}
                </>
              )}

              <div
                className="space-y-2 p-2.5"
                style={{
                  backgroundColor: 'var(--qd-bg-surface)',
                  borderRadius: 'var(--qd-radius-sm)',
                  border: '1px solid var(--qd-border-subtle)',
                }}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold">Zyklischer Versatz (Offset)</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setOpts({ ...opts, offsetX: 50, offsetY: 50 })}
                      className="rounded px-1.5 py-0.5 text-[10px]"
                      style={{ backgroundColor: 'var(--qd-bg-panel)' }}
                    >
                      50% / 50%
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpts({ ...opts, offsetX: 0, offsetY: 0 })}
                      className="rounded px-1.5 py-0.5 text-[10px]"
                      style={{ backgroundColor: 'var(--qd-bg-panel)' }}
                    >
                      0%
                    </button>
                  </div>
                </div>
                {renderSlider(
                  'Versatz X',
                  opts.offsetX,
                  0,
                  100,
                  (v) => setOpts({ ...opts, offsetX: v }),
                  '%'
                )}
                {renderSlider(
                  'Versatz Y',
                  opts.offsetY,
                  0,
                  100,
                  (v) => setOpts({ ...opts, offsetY: v }),
                  '%'
                )}
              </div>
            </div>
          </div>
        </div>

        <div
          className="flex items-center justify-between px-4 py-3"
          style={{ borderTop: '1px solid var(--qd-border-subtle)' }}
        >
          <button
            onClick={() => setOpts(DEFAULT_SEAMLESS)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
            style={{
              backgroundColor: 'var(--qd-bg-surface)',
              borderRadius: 'var(--qd-radius-sm)',
              color: 'var(--qd-text-secondary)',
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Zurücksetzen</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium"
              style={{
                backgroundColor: 'var(--qd-bg-surface)',
                borderRadius: 'var(--qd-radius-sm)',
                color: 'var(--qd-text-secondary)',
              }}
            >
              Abbrechen
            </button>
            <button
              onClick={handleApply}
              className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold"
              style={{
                background: 'var(--qd-accent-gradient)',
                color: 'var(--qd-accent-text)',
                borderRadius: 'var(--qd-radius-sm)',
              }}
            >
              <Check className="h-3.5 w-3.5" />
              <span>Nahtlos anwenden</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
