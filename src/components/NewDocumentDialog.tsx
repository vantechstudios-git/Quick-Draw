import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Clipboard, ImagePlus, Sparkles, X } from 'lucide-react';
import {
  blobToCanvas,
  dataTransferToImageBlob,
  readExternalClipboardImage,
} from '../utils/electronBridge';

interface NewDocumentDialogProps {
  open: boolean;
  defaultName: string;
  internalClipboard: HTMLCanvasElement | null;
  preferInternalClipboard: boolean;
  onClose: () => void;
  onCreate: (options: {
    name: string;
    width: number;
    height: number;
    bg: 'white' | 'transparent' | 'dark';
    pasteCanvas?: HTMLCanvasElement | null;
  }) => void;
}

const PRESETS: Array<{ label: string; width: number; height: number; bg: 'white' | 'transparent' | 'dark' }> = [
  { label: 'Paint Standard', width: 960, height: 640, bg: 'white' },
  { label: 'Full HD 16:9', width: 1920, height: 1080, bg: 'white' },
  { label: 'Quadrat 1:1', width: 1024, height: 1024, bg: 'transparent' },
  { label: 'App-Icon', width: 512, height: 512, bg: 'transparent' },
  { label: 'Hochformat 9:16', width: 1080, height: 1920, bg: 'white' },
];

export const NewDocumentDialog: React.FC<NewDocumentDialogProps> = ({
  open,
  defaultName,
  internalClipboard,
  preferInternalClipboard,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState(defaultName);
  const [width, setWidth] = useState(960);
  const [height, setHeight] = useState(640);
  const [bg, setBg] = useState<'white' | 'transparent' | 'dark'>('white');
  const [keepAspect, setKeepAspect] = useState(false);
  const [detectedClipboard, setDetectedClipboard] = useState<{
    canvas: HTMLCanvasElement;
    previewUrl: string;
    sourceLabel: string;
  } | null>(null);
  const [pasteDirectly, setPasteDirectly] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(defaultName);
    setPasteDirectly(false);

    let cancelled = false;
    const detect = async () => {
      // If user recently copied inside Quick Draw and didn't leave the window, check internal first or external
      const ext = await readExternalClipboardImage();
      if (cancelled) return;

      if (ext && !preferInternalClipboard) {
        setWidth(ext.canvas.width);
        setHeight(ext.canvas.height);
        setDetectedClipboard({
          canvas: ext.canvas,
          previewUrl: ext.canvas.toDataURL('image/png'),
          sourceLabel: ext.name,
        });
        return;
      }

      if (internalClipboard) {
        setWidth(internalClipboard.width);
        setHeight(internalClipboard.height);
        setDetectedClipboard({
          canvas: internalClipboard,
          previewUrl: internalClipboard.toDataURL('image/png'),
          sourceLabel: 'Auswahl-Zwischenablage',
        });
        return;
      }

      if (ext) {
        setWidth(ext.canvas.width);
        setHeight(ext.canvas.height);
        setDetectedClipboard({
          canvas: ext.canvas,
          previewUrl: ext.canvas.toDataURL('image/png'),
          sourceLabel: ext.name,
        });
        return;
      }

      setDetectedClipboard(null);
      setWidth(960);
      setHeight(640);
    };

    detect();
    return () => {
      cancelled = true;
    };
  }, [open, defaultName, internalClipboard, preferInternalClipboard]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onPaste = async (e: ClipboardEvent) => {
      const blob = dataTransferToImageBlob(e.clipboardData);
      if (!blob) return;
      e.preventDefault();
      try {
        const canvas = await blobToCanvas(blob);
        setWidth(canvas.width);
        setHeight(canvas.height);
        setDetectedClipboard({
          canvas,
          previewUrl: canvas.toDataURL('image/png'),
          sourceLabel: 'Zwischenablage',
        });
      } catch {
        // ignore decode error
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('paste', onPaste);
    };
  }, [open, onClose]);

  if (!open) return null;

  const aspectRatio = width / Math.max(1, height);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreate({
      name: name.trim() || defaultName,
      width: Math.max(1, Math.min(8192, Math.round(width))),
      height: Math.max(1, Math.min(8192, Math.round(height))),
      bg,
      pasteCanvas: pasteDirectly && detectedClipboard ? detectedClipboard.canvas : null,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]">
      <form
        onSubmit={handleSubmit}
        className="qd-panel-surface w-full max-w-lg overflow-hidden"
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
            <ImagePlus className="h-4 w-4" style={{ color: 'var(--qd-accent-primary)' }} />
            <h3 className="text-sm font-semibold">Neues Bild erstellen</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 hover:bg-black/10 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-4">
          {/* Clipboard Auto-Detection Banner */}
          {detectedClipboard ? (
            <div
              className="flex items-center gap-3 p-2.5"
              style={{
                backgroundColor: 'var(--qd-accent-soft)',
                borderRadius: 'var(--qd-radius-md)',
                border: '1px solid var(--qd-accent-primary)',
              }}
            >
              <div className="qd-checkerboard h-12 w-14 shrink-0 overflow-hidden rounded">
                <img
                  src={detectedClipboard.previewUrl}
                  alt="Zwischenablage"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0 flex-1 text-xs">
                <div className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--qd-accent-primary)' }}>
                  <Clipboard className="h-3.5 w-3.5 shrink-0" />
                  <span>Zwischenablage erkannt · Maße angepasst</span>
                </div>
                <div className="mt-0.5 truncate tabular-nums text-[11px]" style={{ color: 'var(--qd-text-secondary)' }}>
                  {detectedClipboard.canvas.width} × {detectedClipboard.canvas.height} px · {detectedClipboard.sourceLabel}
                </div>
                <label className="mt-1.5 flex cursor-pointer items-center gap-1.5 text-[11px]">
                  <input
                    type="checkbox"
                    checked={pasteDirectly}
                    onChange={(e) => setPasteDirectly(e.target.checked)}
                    className="accent-[var(--qd-accent-primary)]"
                  />
                  <span>Bild aus Zwischenablage direkt einfügen</span>
                </label>
              </div>
              <button
                type="button"
                onClick={() => {
                  setWidth(detectedClipboard.canvas.width);
                  setHeight(detectedClipboard.canvas.height);
                }}
                className="shrink-0 px-2 py-1 text-[11px] font-medium"
                style={{
                  backgroundColor: 'var(--qd-bg-panel)',
                  borderRadius: 'var(--qd-radius-sm)',
                  color: 'var(--qd-text-primary)',
                }}
              >
                Maße setzen
              </button>
            </div>
          ) : (
            <div
              className="flex items-center gap-2 px-3 py-2 text-[11px]"
              style={{
                backgroundColor: 'var(--qd-bg-surface)',
                borderRadius: 'var(--qd-radius-sm)',
                color: 'var(--qd-text-muted)',
              }}
            >
              <Clipboard className="h-3.5 w-3.5 shrink-0" />
              <span>Tipp: Falls ein kopiertes Bild nicht automatisch erkannt wird, hier kurz Strg+V drücken.</span>
            </div>
          )}

          {/* Document Name */}
          <label className="block space-y-1 text-xs">
            <span style={{ color: 'var(--qd-text-secondary)' }}>Projektname</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs outline-none"
              style={{
                backgroundColor: 'var(--qd-bg-input)',
                borderRadius: 'var(--qd-radius-sm)',
                border: '1px solid var(--qd-border-color)',
              }}
            />
          </label>

          {/* Dimensions */}
          <div className="space-y-2">
            <div className="flex items-end gap-2">
              <label className="flex-1 space-y-1 text-xs">
                <span style={{ color: 'var(--qd-text-secondary)' }}>Breite (px)</span>
                <input
                  type="number"
                  min={1}
                  max={8192}
                  value={width}
                  onChange={(e) => {
                    const nw = Math.max(1, Number(e.target.value));
                    setWidth(nw);
                    if (keepAspect) setHeight(Math.max(1, Math.round(nw / aspectRatio)));
                  }}
                  className="w-full px-2.5 py-1.5 text-xs tabular-nums outline-none"
                  style={{
                    backgroundColor: 'var(--qd-bg-input)',
                    borderRadius: 'var(--qd-radius-sm)',
                    border: '1px solid var(--qd-border-color)',
                  }}
                />
              </label>

              <button
                type="button"
                title="Breite und Höhe tauschen"
                onClick={() => {
                  setWidth(height);
                  setHeight(width);
                }}
                className="mb-0.5 flex h-8 w-8 shrink-0 items-center justify-center transition-colors hover:opacity-80"
                style={{
                  backgroundColor: 'var(--qd-bg-surface)',
                  borderRadius: 'var(--qd-radius-sm)',
                  border: '1px solid var(--qd-border-subtle)',
                }}
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
              </button>

              <label className="flex-1 space-y-1 text-xs">
                <span style={{ color: 'var(--qd-text-secondary)' }}>Höhe (px)</span>
                <input
                  type="number"
                  min={1}
                  max={8192}
                  value={height}
                  onChange={(e) => {
                    const nh = Math.max(1, Number(e.target.value));
                    setHeight(nh);
                    if (keepAspect) setWidth(Math.max(1, Math.round(nh * aspectRatio)));
                  }}
                  className="w-full px-2.5 py-1.5 text-xs tabular-nums outline-none"
                  style={{
                    backgroundColor: 'var(--qd-bg-input)',
                    borderRadius: 'var(--qd-radius-sm)',
                    border: '1px solid var(--qd-border-color)',
                  }}
                />
              </label>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={keepAspect}
                onChange={(e) => setKeepAspect(e.target.checked)}
                className="accent-[var(--qd-accent-primary)]"
              />
              <span>Seitenverhältnis sperren</span>
            </label>
          </div>

          {/* Background */}
          <div className="space-y-1.5 text-xs">
            <span style={{ color: 'var(--qd-text-secondary)' }}>Hintergrund</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'white', label: 'Weiß' },
                  { id: 'transparent', label: 'Transparent (Alpha)' },
                  { id: 'dark', label: 'Dunkel' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setBg(opt.id)}
                  className="py-1.5 text-xs font-medium"
                  style={{
                    borderRadius: 'var(--qd-radius-sm)',
                    backgroundColor:
                      bg === opt.id ? 'var(--qd-accent-primary)' : 'var(--qd-bg-surface)',
                    color: bg === opt.id ? 'var(--qd-accent-text)' : 'var(--qd-text-secondary)',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Quick Presets */}
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center gap-1" style={{ color: 'var(--qd-text-muted)' }}>
              <Sparkles className="h-3 w-3" />
              <span>Vorlagen</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setWidth(p.width);
                    setHeight(p.height);
                    setBg(p.bg);
                  }}
                  className="px-2 py-1 text-[11px]"
                  style={{
                    backgroundColor: 'var(--qd-bg-surface)',
                    borderRadius: 'var(--qd-radius-sm)',
                    border: '1px solid var(--qd-border-subtle)',
                    color: 'var(--qd-text-secondary)',
                  }}
                >
                  {p.label} ({p.width}×{p.height})
                </button>
              ))}
            </div>
          </div>
        </div>

        <div
          className="flex items-center justify-end gap-2 px-4 py-3"
          style={{ borderTop: '1px solid var(--qd-border-subtle)' }}
        >
          <button
            type="button"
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
            type="submit"
            className="px-4 py-1.5 text-xs font-semibold"
            style={{
              background: 'var(--qd-accent-gradient)',
              color: 'var(--qd-accent-text)',
              borderRadius: 'var(--qd-radius-sm)',
            }}
          >
            Erstellen ({width}×{height})
          </button>
        </div>
      </form>
    </div>
  );
};
