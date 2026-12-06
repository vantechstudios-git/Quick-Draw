import React, { useEffect, useRef, useState } from 'react';
import { Check, Eye, RotateCcw, Sparkles, X } from 'lucide-react';
import { SelectionState } from '../types/editor';
import {
  AnimeStylizeOptions,
  AnimeStylizePreset,
  applyAnimeStylizer,
  mergeImageDataWithSelection,
  mergePreviewImageDataWithSelection,
} from '../utils/imageProcessing';

interface AnimeStylizerDialogProps {
  open: boolean;
  sourceCanvas: HTMLCanvasElement | null;
  selection: SelectionState | null;
  docWidth: number;
  docHeight: number;
  onClose: () => void;
  onApplyImageData: (label: string, result: ImageData) => void;
}

const PRESET_CONFIGS: Record<
  AnimeStylizePreset,
  { label: string; desc: string; opts: AnimeStylizeOptions }
> = {
  'anime-cel': {
    label: 'Anime Cel-Clean',
    desc: 'Glatte Flächen, saubere Cel-Schattierung & feine Tinte',
    opts: {
      preset: 'anime-cel',
      smoothing: 68,
      kuwaharaRadius: 2,
      celBands: 6,
      vibrance: 32,
      warmCoolGrading: 55,
      inkStrength: 68,
      inkCleanliness: 52,
      inkColor: '#1d1626',
    },
  },
  'painterly-ghibli': {
    label: 'Ghibli Painterly',
    desc: 'Malerische Kuwahara-Pinselstriche & weiche Farbstimmung',
    opts: {
      preset: 'painterly-ghibli',
      smoothing: 55,
      kuwaharaRadius: 4,
      celBands: 0,
      vibrance: 38,
      warmCoolGrading: 70,
      inkStrength: 18,
      inkCleanliness: 65,
      inkColor: '#2d231c',
    },
  },
  'game-pbr': {
    label: 'Stylized Game-Textur',
    desc: 'Entfernt Foto-Rauschen für saubere stilisierte 3D-Texturen',
    opts: {
      preset: 'game-pbr',
      smoothing: 78,
      kuwaharaRadius: 3,
      celBands: 8,
      vibrance: 24,
      warmCoolGrading: 35,
      inkStrength: 0,
      inkCleanliness: 60,
      inkColor: '#1a1a1a',
    },
  },
  'comic-ink': {
    label: 'Comic / Crisp Ink',
    desc: 'Starke Konturen & markante Tonwert-Abstufung',
    opts: {
      preset: 'comic-ink',
      smoothing: 72,
      kuwaharaRadius: 2,
      celBands: 4,
      vibrance: 42,
      warmCoolGrading: 30,
      inkStrength: 92,
      inkCleanliness: 44,
      inkColor: '#111116',
    },
  },
};

export const AnimeStylizerDialog: React.FC<AnimeStylizerDialogProps> = ({
  open,
  sourceCanvas,
  selection,
  docWidth,
  docHeight,
  onClose,
  onApplyImageData,
}) => {
  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const [opts, setOpts] = useState<AnimeStylizeOptions>(PRESET_CONFIGS['anime-cel'].opts);
  const [showOriginal, setShowOriginal] = useState(false);

  useEffect(() => {
    if (!open || !sourceCanvas) return;
    const prev = previewRef.current;
    if (!prev) return;

    const maxPreview = 380;
    const scale = Math.min(1, maxPreview / Math.max(sourceCanvas.width, sourceCanvas.height));
    const pw = Math.max(1, Math.round(sourceCanvas.width * scale));
    const ph = Math.max(1, Math.round(sourceCanvas.height * scale));
    prev.width = pw;
    prev.height = ph;

    const temp = document.createElement('canvas');
    temp.width = pw;
    temp.height = ph;
    const tCtx = temp.getContext('2d')!;
    tCtx.drawImage(sourceCanvas, 0, 0, pw, ph);
    const srcImg = tCtx.getImageData(0, 0, pw, ph);

    if (showOriginal) {
      prev.getContext('2d')!.putImageData(srcImg, 0, 0);
      return;
    }

    const stylized = applyAnimeStylizer(srcImg, opts);
    const masked = mergePreviewImageDataWithSelection(
      srcImg,
      stylized,
      selection,
      docWidth,
      docHeight
    );
    prev.getContext('2d')!.putImageData(masked, 0, 0);
  }, [open, sourceCanvas, selection, docWidth, docHeight, opts, showOriginal]);

  if (!open) return null;

  const handleApply = () => {
    if (!sourceCanvas) return;
    const ctx = sourceCanvas.getContext('2d')!;
    const fullImg = ctx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);
    const res = applyAnimeStylizer(fullImg, opts);
    const finalImg = mergeImageDataWithSelection(fullImg, res, selection);
    const label = `Textur-Stylizer (${PRESET_CONFIGS[opts.preset].label})`;
    onApplyImageData(label, finalImg);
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
        className="qd-panel-surface w-full max-w-3xl overflow-hidden"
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
            <Sparkles className="h-4 w-4" style={{ color: 'var(--qd-accent-primary)' }} />
            <h3 className="text-sm font-semibold">Anime & Textur-Cartoon Studio</h3>
            {selection && (
              <span
                className="px-2 py-0.5 text-[10px] font-medium"
                style={{
                  backgroundColor: 'var(--qd-accent-soft)',
                  color: 'var(--qd-accent-primary)',
                  borderRadius: 'var(--qd-radius-sm)',
                }}
              >
                Nur Auswahl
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

        {/* Preset Style Cards */}
        <div className="grid grid-cols-2 gap-2 px-4 pt-3 sm:grid-cols-4">
          {(Object.keys(PRESET_CONFIGS) as AnimeStylizePreset[]).map((pid) => {
            const p = PRESET_CONFIGS[pid];
            const active = opts.preset === pid;
            return (
              <button
                key={pid}
                onClick={() => setOpts(p.opts)}
                className="flex flex-col items-start p-2 text-left transition-colors"
                style={{
                  borderRadius: 'var(--qd-radius-sm)',
                  backgroundColor: active ? 'var(--qd-accent-soft)' : 'var(--qd-bg-surface)',
                  border: active
                    ? '1px solid var(--qd-accent-primary)'
                    : '1px solid var(--qd-border-subtle)',
                }}
              >
                <span
                  className="text-xs font-semibold"
                  style={{ color: active ? 'var(--qd-accent-primary)' : 'var(--qd-text-primary)' }}
                >
                  {p.label}
                </span>
                <span className="mt-0.5 line-clamp-2 text-[10px] leading-tight" style={{ color: 'var(--qd-text-muted)' }}>
                  {p.desc}
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2">
          {/* Live Preview + Hold-to-Compare */}
          <div className="flex flex-col gap-2">
            <div
              className="qd-checkerboard flex min-h-[260px] flex-1 items-center justify-center overflow-hidden p-2"
              style={{
                borderRadius: 'var(--qd-radius-md)',
                border: '1px solid var(--qd-border-subtle)',
              }}
            >
              <canvas
                ref={previewRef}
                className="max-h-[280px] max-w-full object-contain shadow"
              />
            </div>
            <button
              type="button"
              onMouseDown={() => setShowOriginal(true)}
              onMouseUp={() => setShowOriginal(false)}
              onMouseLeave={() => setShowOriginal(false)}
              className="flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium"
              style={{
                backgroundColor: 'var(--qd-bg-surface)',
                borderRadius: 'var(--qd-radius-sm)',
                color: 'var(--qd-text-secondary)',
                border: '1px solid var(--qd-border-subtle)',
              }}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{showOriginal ? 'Original aktiv' : 'Gedrückt halten: Original vergleichen'}</span>
            </button>
          </div>

          {/* Detailed Controls */}
          <div className="space-y-2.5">
            {renderSlider(
              'Flächen-Glättung (Bilateral Noise-Removal)',
              opts.smoothing,
              0,
              100,
              (v) => setOpts({ ...opts, smoothing: v }),
              '%'
            )}
            {renderSlider(
              'Painterly Pinsel-Cluster (Kuwahara)',
              opts.kuwaharaRadius,
              0,
              5,
              (v) => setOpts({ ...opts, kuwaharaRadius: v }),
              'px'
            )}
            {renderSlider(
              'Cel-Shading Farbstufen (0 = Weich)',
              opts.celBands,
              0,
              14,
              (v) => setOpts({ ...opts, celBands: v === 1 ? 2 : v })
            )}
            {renderSlider(
              'Anime Farb-Pop (Vibrance)',
              opts.vibrance,
              -30,
              80,
              (v) => setOpts({ ...opts, vibrance: v }),
              '%'
            )}
            {renderSlider(
              'Warm/Kalt Anime-Tonung',
              opts.warmCoolGrading,
              0,
              100,
              (v) => setOpts({ ...opts, warmCoolGrading: v }),
              '%'
            )}
            {renderSlider(
              'Saubere Linien / Tinte (XDoG)',
              opts.inkStrength,
              0,
              100,
              (v) => setOpts({ ...opts, inkStrength: v }),
              '%'
            )}
            {opts.inkStrength > 0 && (
              <>
                {renderSlider(
                  'Kanten-Sauberkeit (Rausch-Filter)',
                  opts.inkCleanliness,
                  10,
                  100,
                  (v) => setOpts({ ...opts, inkCleanliness: v }),
                  '%'
                )}
                <div className="flex items-center justify-between text-xs">
                  <span style={{ color: 'var(--qd-text-secondary)' }}>Linienfarbe</span>
                  <input
                    type="color"
                    value={opts.inkColor}
                    onChange={(e) => setOpts({ ...opts, inkColor: e.target.value })}
                    className="h-7 w-14 cursor-pointer rounded border-0 bg-transparent"
                  />
                </div>
              </>
            )}
          </div>
        </div>

        <div
          className="flex items-center justify-between px-4 py-3"
          style={{ borderTop: '1px solid var(--qd-border-subtle)' }}
        >
          <button
            onClick={() => setOpts(PRESET_CONFIGS[opts.preset].opts)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
            style={{
              backgroundColor: 'var(--qd-bg-surface)',
              borderRadius: 'var(--qd-radius-sm)',
              color: 'var(--qd-text-secondary)',
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Preset zurücksetzen</span>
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
              <span>Anwenden</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
