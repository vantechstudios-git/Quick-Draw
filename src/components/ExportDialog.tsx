import React, { useEffect, useState } from 'react';
import { Download, FileArchive, X } from 'lucide-react';
import { DocumentTab, ExportFormat } from '../types/editor';
import { saveBlobUnified } from '../utils/electronBridge';
import { createCanvas, encodeBMP, encodeICO } from '../utils/imageProcessing';

interface ExportDialogProps {
  open: boolean;
  doc: DocumentTab | null;
  onClose: () => void;
}

const FORMAT_INFO: Array<{
  id: ExportFormat;
  label: string;
  supportsAlpha: boolean;
  supportsQuality: boolean;
  desc: string;
}> = [
  { id: 'png', label: 'PNG', supportsAlpha: true, supportsQuality: false, desc: 'Verlustfrei mit voller Alpha-Transparenz' },
  { id: 'webp', label: 'WebP', supportsAlpha: true, supportsQuality: true, desc: 'Kleine Dateien mit Alpha & Komprimierung' },
  { id: 'jpeg', label: 'JPEG', supportsAlpha: false, supportsQuality: true, desc: 'Effiziente Foto-Komprimierung (ohne Alpha)' },
  { id: 'bmp', label: 'BMP', supportsAlpha: true, supportsQuality: false, desc: 'Unkomprimiertes 32-Bit Bitmap' },
  { id: 'ico', label: 'ICO', supportsAlpha: true, supportsQuality: false, desc: 'Windows Icon (256×256 PNG-in-ICO)' },
  { id: 'qdproj', label: 'QDPROJ', supportsAlpha: true, supportsQuality: false, desc: 'Quick Draw Projekt inkl. aller Ebenen' },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ExportDialog: React.FC<ExportDialogProps> = ({ open, doc, onClose }) => {
  const [format, setFormat] = useState<ExportFormat>('png');
  const [quality, setQuality] = useState(88);
  const [preserveAlpha, setPreserveAlpha] = useState(true);
  const [matteColor, setMatteColor] = useState('#FFFFFF');
  const [icoSize, setIcoSize] = useState(256);
  const [fileName, setFileName] = useState('quick-draw-bild');

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [estimatedBytes, setEstimatedBytes] = useState<number>(0);
  const [rawPngBytes, setRawPngBytes] = useState<number>(0);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (doc) {
      setFileName(doc.name.replace(/\.[^/.]+$/, '') || 'quick-draw');
    }
  }, [doc, open]);

  const buildCompositeCanvas = (withAlpha: boolean): HTMLCanvasElement | null => {
    if (!doc) return null;
    const comp = createCanvas(doc.width, doc.height);
    const ctx = comp.getContext('2d')!;
    if (!withAlpha) {
      ctx.fillStyle = matteColor;
      ctx.fillRect(0, 0, doc.width, doc.height);
    }
    for (const layer of doc.layers) {
      if (!layer.visible) continue;
      ctx.save();
      ctx.globalAlpha = layer.opacity / 100;
      ctx.globalCompositeOperation = layer.blendMode;
      ctx.drawImage(layer.canvas, 0, 0);
      ctx.restore();
    }
    return comp;
  };

  const buildExportBlob = async (): Promise<Blob | null> => {
    if (!doc) return null;
    const fmtMeta = FORMAT_INFO.find((f) => f.id === format)!;

    if (format === 'qdproj') {
      const payload = {
        version: 1,
        name: doc.name,
        width: doc.width,
        height: doc.height,
        activeLayerId: doc.activeLayerId,
        layers: doc.layers.map((l) => ({
          id: l.id,
          name: l.name,
          visible: l.visible,
          opacity: l.opacity,
          blendMode: l.blendMode,
          dataUrl: l.canvas.toDataURL('image/png'),
        })),
      };
      return new Blob([JSON.stringify(payload)], { type: 'application/json' });
    }

    const useAlpha = fmtMeta.supportsAlpha && preserveAlpha;
    const comp = buildCompositeCanvas(useAlpha);
    if (!comp) return null;

    if (format === 'bmp') return encodeBMP(comp);
    if (format === 'ico') return encodeICO(comp, icoSize);

    const mime =
      format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
    return new Promise((resolve) =>
      comp.toBlob((blob) => resolve(blob), mime, quality / 100)
    );
  };

  // Live Compression Preview & File Size Prognose
  useEffect(() => {
    if (!open || !doc) return;
    let cancelled = false;
    let currentObjUrl: string | null = null;

    const timer = window.setTimeout(async () => {
      const compRaw = buildCompositeCanvas(true);
      if (compRaw) {
        const pngRawBlob = await new Promise<Blob | null>((r) => compRaw.toBlob(r, 'image/png'));
        if (!cancelled && pngRawBlob) setRawPngBytes(pngRawBlob.size);
      }

      const blob = await buildExportBlob();
      if (cancelled || !blob) return;
      setEstimatedBytes(blob.size);

      if (format === 'qdproj') {
        const comp = buildCompositeCanvas(true);
        if (comp) setPreviewUrl(comp.toDataURL('image/png'));
      } else {
        currentObjUrl = URL.createObjectURL(blob);
        setPreviewUrl(currentObjUrl);
      }
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (currentObjUrl) URL.revokeObjectURL(currentObjUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, doc, format, quality, preserveAlpha, matteColor, icoSize]);

  if (!open || !doc) return null;

  const fmtMeta = FORMAT_INFO.find((f) => f.id === format)!;
  const savingsPct =
    rawPngBytes > 0 && estimatedBytes > 0
      ? Math.round(((rawPngBytes - estimatedBytes) / rawPngBytes) * 100)
      : 0;

  const handleExport = async () => {
    setExporting(true);
    try {
      const blob = await buildExportBlob();
      if (blob) {
        await saveBlobUnified(blob, `${fileName}.${format}`, format);
        onClose();
      }
    } finally {
      setExporting(false);
    }
  };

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
            <FileArchive className="h-4 w-4" style={{ color: 'var(--qd-accent-primary)' }} />
            <h3 className="text-sm font-semibold">Exportieren & Komprimierungs-Vorschau</h3>
          </div>
          <button onClick={onClose} className="rounded p-1 hover:bg-black/10 dark:hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-5">
          {/* Left 3 cols: Live Compressed Preview & Size Forecast */}
          <div className="flex flex-col gap-3 md:col-span-3">
            <div
              className="qd-checkerboard flex h-[280px] items-center justify-center overflow-hidden p-3"
              style={{
                borderRadius: 'var(--qd-radius-md)',
                border: '1px solid var(--qd-border-subtle)',
              }}
            >
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Export Vorschau"
                  className="max-h-full max-w-full object-contain shadow"
                />
              ) : (
                <span className="text-xs opacity-60">Vorschau wird berechnet…</span>
              )}
            </div>

            {/* File Size Forecast */}
            <div
              className="grid grid-cols-3 gap-2 p-3 text-xs"
              style={{
                backgroundColor: 'var(--qd-bg-surface)',
                borderRadius: 'var(--qd-radius-md)',
                border: '1px solid var(--qd-border-subtle)',
              }}
            >
              <div>
                <div className="text-[10px]" style={{ color: 'var(--qd-text-muted)' }}>
                  Prognose Dateigröße
                </div>
                <div className="mt-0.5 text-sm font-bold tabular-nums" style={{ color: 'var(--qd-accent-primary)' }}>
                  {formatBytes(estimatedBytes)}
                </div>
              </div>
              <div>
                <div className="text-[10px]" style={{ color: 'var(--qd-text-muted)' }}>
                  PNG-Basis (Lossless)
                </div>
                <div className="mt-0.5 text-sm font-semibold tabular-nums">
                  {formatBytes(rawPngBytes)}
                </div>
              </div>
              <div>
                <div className="text-[10px]" style={{ color: 'var(--qd-text-muted)' }}>
                  Differenz / Ersparnis
                </div>
                <div className="mt-0.5 text-sm font-semibold tabular-nums">
                  {savingsPct >= 0 ? `-${savingsPct}%` : `+${Math.abs(savingsPct)}%`}
                </div>
              </div>
            </div>
          </div>

          {/* Right 2 cols: Format, Quality, Alpha Settings */}
          <div className="flex flex-col justify-between gap-3 md:col-span-2">
            <div className="space-y-3">
              <label className="block space-y-1 text-xs">
                <span style={{ color: 'var(--qd-text-secondary)' }}>Dateiname</span>
                <input
                  type="text"
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--qd-bg-input)',
                    borderRadius: 'var(--qd-radius-sm)',
                    border: '1px solid var(--qd-border-color)',
                  }}
                />
              </label>

              <div className="space-y-1.5">
                <span className="text-xs" style={{ color: 'var(--qd-text-secondary)' }}>
                  Format auswählen
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {FORMAT_INFO.map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setFormat(f.id)}
                      className="py-1.5 text-xs font-semibold transition-colors"
                      style={{
                        borderRadius: 'var(--qd-radius-sm)',
                        backgroundColor:
                          format === f.id ? 'var(--qd-accent-primary)' : 'var(--qd-bg-surface)',
                        color:
                          format === f.id ? 'var(--qd-accent-text)' : 'var(--qd-text-secondary)',
                      }}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px]" style={{ color: 'var(--qd-text-muted)' }}>
                  {fmtMeta.desc}
                </p>
              </div>

              {fmtMeta.supportsQuality && (
                <label className="block space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--qd-text-secondary)' }}>Komprimierung / Qualität</span>
                    <span className="tabular-nums font-semibold">{quality}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="w-full accent-[var(--qd-accent-primary)]"
                  />
                </label>
              )}

              {format === 'ico' && (
                <label className="block space-y-1 text-xs">
                  <span style={{ color: 'var(--qd-text-secondary)' }}>Icon-Größe</span>
                  <select
                    value={icoSize}
                    onChange={(e) => setIcoSize(Number(e.target.value))}
                    className="w-full px-2 py-1.5 text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--qd-bg-input)',
                      borderRadius: 'var(--qd-radius-sm)',
                      border: '1px solid var(--qd-border-color)',
                    }}
                  >
                    <option value={16}>16 × 16 px</option>
                    <option value={32}>32 × 32 px</option>
                    <option value={48}>48 × 48 px</option>
                    <option value={64}>64 × 64 px</option>
                    <option value={128}>128 × 128 px</option>
                    <option value={256}>256 × 256 px</option>
                  </select>
                </label>
              )}

              {fmtMeta.supportsAlpha && format !== 'qdproj' && (
                <label className="flex cursor-pointer items-center justify-between text-xs">
                  <span>Alpha-Kanal (Transparenz)</span>
                  <input
                    type="checkbox"
                    checked={preserveAlpha}
                    onChange={(e) => setPreserveAlpha(e.target.checked)}
                    className="accent-[var(--qd-accent-primary)]"
                  />
                </label>
              )}

              {(!fmtMeta.supportsAlpha || !preserveAlpha) && format !== 'qdproj' && (
                <div className="flex items-center justify-between text-xs">
                  <span style={{ color: 'var(--qd-text-secondary)' }}>Hintergrundfarbe</span>
                  <input
                    type="color"
                    value={matteColor}
                    onChange={(e) => setMatteColor(e.target.value)}
                    className="h-7 w-14 cursor-pointer rounded border-0 bg-transparent"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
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
                onClick={handleExport}
                disabled={exporting}
                className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold disabled:opacity-50"
                style={{
                  background: 'var(--qd-accent-gradient)',
                  color: 'var(--qd-accent-text)',
                  borderRadius: 'var(--qd-radius-sm)',
                }}
              >
                <Download className="h-3.5 w-3.5" />
                <span>{exporting ? 'Speichere…' : 'Speichern / Export'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
