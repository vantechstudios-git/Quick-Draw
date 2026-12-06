import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Layers,
  Merge,
  Plus,
  Redo2,
  Trash2,
  Undo2,
} from 'lucide-react';
import { BlendMode, HistorySnapshot, LayerItem } from '../types/editor';
import { hexToRgb, hsvToRgb, isValidHex, rgbToHex, rgbToHsv } from '../utils/color';

const QUICK_PALETTE = [
  '#000000', '#3F3F46', '#71717A', '#A1A1AA', '#FFFFFF',
  '#EF4444', '#F97316', '#F59E0B', '#EAB308', '#84CC16',
  '#22C55E', '#10B981', '#14B8A6', '#06B6D4', '#0EA5E9',
  '#3B82F6', '#6366F1', '#8B5CF6', '#A855F7', '#EC4899',
];

interface RightDockProps {
  showColors: boolean;
  showLayers: boolean;
  showHistory: boolean;
  primaryColor: string;
  secondaryColor: string;
  activeColorSlot: 'primary' | 'secondary';
  onSelectColorSlot: (slot: 'primary' | 'secondary') => void;
  onChangeActiveColor: (hex: string) => void;
  onSwapColors: () => void;
  onResetColors: () => void;
  layers: LayerItem[];
  activeLayerId: string;
  onSelectLayer: (id: string) => void;
  onAddLayer: () => void;
  onDuplicateLayer: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onMergeDown: (id: string) => void;
  onMoveLayer: (id: string, dir: 'up' | 'down') => void;
  onToggleLayerVis: (id: string) => void;
  onLayerOpacityChange: (id: string, opacity: number) => void;
  onLayerBlendChange: (id: string, blend: BlendMode) => void;
  onRenameLayer: (id: string, name: string) => void;
  history: HistorySnapshot[];
  historyIndex: number;
  onJumpHistory: (idx: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  compact: boolean;
  renderVersion: number;
}

export const RightDock: React.FC<RightDockProps> = ({
  showColors,
  showLayers,
  showHistory,
  primaryColor,
  secondaryColor,
  activeColorSlot,
  onSelectColorSlot,
  onChangeActiveColor,
  onSwapColors,
  onResetColors,
  layers,
  activeLayerId,
  onSelectLayer,
  onAddLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onMergeDown,
  onMoveLayer,
  onToggleLayerVis,
  onLayerOpacityChange,
  onLayerBlendChange,
  onRenameLayer,
  history,
  historyIndex,
  onJumpHistory,
  onUndo,
  onRedo,
  compact,
  renderVersion,
}) => {
  const wheelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [draggingWheel, setDraggingWheel] = useState(false);
  const activeHex = activeColorSlot === 'primary' ? primaryColor : secondaryColor;
  const [hexInput, setHexInput] = useState(activeHex);
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [layerDraftName, setLayerDraftName] = useState('');

  const activeRgb = hexToRgb(activeHex);
  const activeHsv = rgbToHsv(activeRgb.r, activeRgb.g, activeRgb.b);

  useEffect(() => {
    setHexInput(activeHex);
  }, [activeHex]);

  // Draw HSV Color Wheel
  useEffect(() => {
    if (!showColors) return;
    const canvas = wheelCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = canvas.width;
    const r = size / 2;
    const img = ctx.createImageData(size, size);
    const d = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - r;
        const dy = y - r;
        const dist = Math.hypot(dx, dy);
        const i = (y * size + x) * 4;
        if (dist <= r - 1) {
          const angle = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
          const sat = (dist / (r - 1)) * 100;
          const rgb = hsvToRgb(angle, sat, Math.max(15, activeHsv.v));
          d[i] = rgb.r;
          d[i + 1] = rgb.g;
          d[i + 2] = rgb.b;
          d[i + 3] = 255;
        } else {
          d[i + 3] = 0;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [showColors, activeHsv.v]);

  if (!showColors && !showLayers && !showHistory) return null;

  const wheelSize = compact ? 132 : 148;
  const wheelR = wheelSize / 2 - 2;
  const markerDist = (activeHsv.s / 100) * wheelR;
  const markerRad = (activeHsv.h * Math.PI) / 180;
  const markerX = wheelSize / 2 + Math.cos(markerRad) * markerDist;
  const markerY = wheelSize / 2 + Math.sin(markerRad) * markerDist;

  const pickWheel = (clientX: number, clientY: number) => {
    const canvas = wheelCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dx = clientX - rect.left - rect.width / 2;
    const dy = clientY - rect.top - rect.height / 2;
    const r = rect.width / 2 - 1;
    const dist = Math.min(r, Math.hypot(dx, dy));
    const h = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
    const s = (dist / r) * 100;
    const rgb = hsvToRgb(h, s, Math.max(10, activeHsv.v));
    onChangeActiveColor(rgbToHex(rgb.r, rgb.g, rgb.b));
  };

  const activeLayer = layers.find((l) => l.id === activeLayerId);

  return (
    <aside
      className={`qd-sidebar-surface flex shrink-0 flex-col gap-2 overflow-y-auto p-2 ${
        compact ? 'w-[252px]' : 'w-[276px]'
      }`}
      style={{
        borderLeft: '1px solid var(--qd-border-subtle)',
      }}
    >
      {/* FARBEN PANEL */}
      {showColors && (
        <section
          className="qd-panel-surface p-2.5"
          style={{
            borderRadius: 'var(--qd-radius-md)',
            border: '1px solid var(--qd-border-subtle)',
          }}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold">Farben</span>
            <button
              onClick={onResetColors}
              className="text-[10px] hover:underline"
              style={{ color: 'var(--qd-text-muted)' }}
            >
              Schwarz / Weiß
            </button>
          </div>

          <div className="flex items-center gap-3">
            {/* Dual Color Slots (Primary / Secondary) */}
            <div className="flex flex-col items-center gap-2">
              <div className="relative h-12 w-12">
                {/* Secondary Slot */}
                <button
                  onClick={() => onSelectColorSlot('secondary')}
                  title={`Sekundärfarbe: ${secondaryColor}`}
                  className="absolute bottom-0 right-0 h-8 w-8 shadow-sm transition-transform hover:scale-105"
                  style={{
                    backgroundColor: secondaryColor,
                    borderRadius: 'var(--qd-radius-sm)',
                    border:
                      activeColorSlot === 'secondary'
                        ? '2px solid var(--qd-accent-primary)'
                        : '2px solid var(--qd-bg-panel)',
                    zIndex: activeColorSlot === 'secondary' ? 2 : 1,
                  }}
                />
                {/* Primary Slot */}
                <button
                  onClick={() => onSelectColorSlot('primary')}
                  title={`Primärfarbe: ${primaryColor}`}
                  className="absolute left-0 top-0 h-8 w-8 shadow-md transition-transform hover:scale-105"
                  style={{
                    backgroundColor: primaryColor,
                    borderRadius: 'var(--qd-radius-sm)',
                    border:
                      activeColorSlot === 'primary'
                        ? '2px solid var(--qd-accent-primary)'
                        : '2px solid var(--qd-bg-panel)',
                    zIndex: activeColorSlot === 'primary' ? 2 : 1,
                  }}
                />
              </div>

              <button
                onClick={onSwapColors}
                title="Primär- & Sekundärfarbe tauschen (X)"
                className="flex items-center gap-1 px-1.5 py-0.5 text-[10px]"
                style={{
                  backgroundColor: 'var(--qd-bg-surface)',
                  borderRadius: 'var(--qd-radius-sm)',
                  color: 'var(--qd-text-secondary)',
                }}
              >
                <ArrowLeftRight className="h-3 w-3" />
                <span>Tausch</span>
              </button>
            </div>

            {/* Interactive HSV Wheel */}
            <div className="relative mx-auto" style={{ width: wheelSize, height: wheelSize }}>
              <canvas
                ref={wheelCanvasRef}
                width={wheelSize}
                height={wheelSize}
                className="cursor-crosshair rounded-full"
                onMouseDown={(e) => {
                  setDraggingWheel(true);
                  pickWheel(e.clientX, e.clientY);
                }}
                onMouseMove={(e) => {
                  if (draggingWheel) pickWheel(e.clientX, e.clientY);
                }}
                onMouseUp={() => setDraggingWheel(false)}
                onMouseLeave={() => setDraggingWheel(false)}
              />
              <div
                className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
                style={{
                  left: markerX,
                  top: markerY,
                  backgroundColor: activeHex,
                  boxShadow: '0 0 0 1px rgba(0,0,0,0.5)',
                }}
              />
            </div>
          </div>

          {/* Value / Brightness & Hex */}
          <div className="mt-2.5 space-y-1.5">
            <div className="flex items-center gap-2 text-[11px]">
              <span className="w-12" style={{ color: 'var(--qd-text-muted)' }}>
                Hell (V)
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={activeHsv.v}
                onChange={(e) => {
                  const rgb = hsvToRgb(activeHsv.h, activeHsv.s, Number(e.target.value));
                  onChangeActiveColor(rgbToHex(rgb.r, rgb.g, rgb.b));
                }}
                className="flex-1 accent-[var(--qd-accent-primary)]"
              />
              <span className="w-8 text-right tabular-nums">{activeHsv.v}%</span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px]" style={{ color: 'var(--qd-text-muted)' }}>
                Hex
              </span>
              <input
                type="text"
                value={hexInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setHexInput(val);
                  if (isValidHex(val)) {
                    const normalized = val.startsWith('#') ? val.toUpperCase() : `#${val.toUpperCase()}`;
                    onChangeActiveColor(normalized);
                  }
                }}
                className="w-full px-2 py-1 text-xs tabular-nums outline-none"
                style={{
                  backgroundColor: 'var(--qd-bg-input)',
                  borderRadius: 'var(--qd-radius-sm)',
                  border: '1px solid var(--qd-border-subtle)',
                }}
              />
            </div>
          </div>

          {/* Swatch Grid */}
          <div className="mt-2.5 grid grid-cols-10 gap-1">
            {QUICK_PALETTE.map((c) => (
              <button
                key={c}
                onClick={() => onChangeActiveColor(c)}
                className="h-4 w-full rounded-sm transition-transform hover:scale-110"
                style={{
                  backgroundColor: c,
                  outline: activeHex.toUpperCase() === c ? '2px solid var(--qd-accent-primary)' : 'none',
                }}
                title={c}
              />
            ))}
          </div>
        </section>
      )}

      {/* EBENEN (LAYERS) PANEL */}
      {showLayers && (
        <section
          className="qd-panel-surface flex flex-col p-2.5"
          style={{
            borderRadius: 'var(--qd-radius-md)',
            border: '1px solid var(--qd-border-subtle)',
          }}
        >
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Layers className="h-3.5 w-3.5" style={{ color: 'var(--qd-accent-primary)' }} />
              <span>Ebenen</span>
            </div>
            <span className="tabular-nums text-[10px]" style={{ color: 'var(--qd-text-muted)' }}>
              {layers.length}
            </span>
          </div>

          {/* Active Layer Opacity & Blend Mode */}
          {activeLayer && (
            <div
              className="mb-2 space-y-1.5 p-2"
              style={{
                backgroundColor: 'var(--qd-bg-surface)',
                borderRadius: 'var(--qd-radius-sm)',
              }}
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span style={{ color: 'var(--qd-text-secondary)' }}>Mischung</span>
                <select
                  value={activeLayer.blendMode}
                  onChange={(e) => onLayerBlendChange(activeLayer.id, e.target.value as BlendMode)}
                  className="px-1.5 py-0.5 text-[11px] outline-none"
                  style={{
                    backgroundColor: 'var(--qd-bg-input)',
                    color: 'var(--qd-text-primary)',
                    borderRadius: 'var(--qd-radius-sm)',
                  }}
                >
                  <option value="source-over">Normal</option>
                  <option value="multiply">Multiplizieren</option>
                  <option value="screen">Negativ Mult.</option>
                  <option value="overlay">Ineinanderkopieren</option>
                  <option value="darken">Abdunkeln</option>
                  <option value="lighten">Aufhellen</option>
                  <option value="difference">Differenz</option>
                </select>
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <span style={{ color: 'var(--qd-text-secondary)' }}>Deckkraft</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={activeLayer.opacity}
                  onChange={(e) => onLayerOpacityChange(activeLayer.id, Number(e.target.value))}
                  className="flex-1 accent-[var(--qd-accent-primary)]"
                />
                <span className="w-8 text-right tabular-nums">{activeLayer.opacity}%</span>
              </div>
            </div>
          )}

          {/* Layer Stack (Top layer shown first) */}
          <div className="max-h-48 space-y-1 overflow-y-auto pr-0.5">
            {[...layers].reverse().map((layer) => {
              const isSelected = layer.id === activeLayerId;
              const isEditing = editingLayerId === layer.id;
              return (
                <div
                  key={`${layer.id}-${renderVersion}`}
                  onClick={() => onSelectLayer(layer.id)}
                  onDoubleClick={() => {
                    setEditingLayerId(layer.id);
                    setLayerDraftName(layer.name);
                  }}
                  className="flex cursor-pointer items-center justify-between gap-2 px-2 py-1.5 transition-colors"
                  style={{
                    borderRadius: 'var(--qd-radius-sm)',
                    backgroundColor: isSelected ? 'var(--qd-accent-soft)' : 'var(--qd-bg-surface)',
                    border: isSelected
                      ? '1px solid var(--qd-accent-primary)'
                      : '1px solid transparent',
                  }}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <div
                      className="qd-checkerboard h-7 w-9 shrink-0 overflow-hidden rounded-sm"
                      style={{ border: '1px solid var(--qd-border-subtle)' }}
                    >
                      <LayerThumb canvas={layer.canvas} version={renderVersion} />
                    </div>
                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <input
                          autoFocus
                          value={layerDraftName}
                          onChange={(e) => setLayerDraftName(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              onRenameLayer(layer.id, layerDraftName || layer.name);
                              setEditingLayerId(null);
                            }
                            if (e.key === 'Escape') setEditingLayerId(null);
                          }}
                          onBlur={() => {
                            onRenameLayer(layer.id, layerDraftName || layer.name);
                            setEditingLayerId(null);
                          }}
                          className="w-full rounded px-1 py-0.5 text-xs outline-none"
                          style={{ backgroundColor: 'var(--qd-bg-input)' }}
                        />
                      ) : (
                        <>
                          <div className="truncate text-xs font-medium">{layer.name}</div>
                          <div className="tabular-nums text-[10px]" style={{ color: 'var(--qd-text-muted)' }}>
                            {layer.opacity}%
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleLayerVis(layer.id);
                    }}
                    title={layer.visible ? 'Ebene ausblenden' : 'Ebene einblenden'}
                    className="rounded p-1 hover:bg-black/10 dark:hover:bg-white/10"
                  >
                    {layer.visible ? (
                      <Eye className="h-3.5 w-3.5" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 opacity-40" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Layer Controls Bar */}
          <div className="mt-2 flex items-center justify-between gap-1 pt-2" style={{ borderTop: '1px solid var(--qd-border-subtle)' }}>
            <button
              onClick={onAddLayer}
              title="Neue Ebene hinzufügen"
              className="flex h-7 flex-1 items-center justify-center hover:opacity-85"
              style={{ backgroundColor: 'var(--qd-bg-surface)', borderRadius: 'var(--qd-radius-sm)' }}
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => onDuplicateLayer(activeLayerId)}
              title="Ebene duplizieren"
              className="flex h-7 flex-1 items-center justify-center hover:opacity-85"
              style={{ backgroundColor: 'var(--qd-bg-surface)', borderRadius: 'var(--qd-radius-sm)' }}
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => onMoveLayer(activeLayerId, 'up')}
              title="Ebene nach oben"
              className="flex h-7 flex-1 items-center justify-center hover:opacity-85"
              style={{ backgroundColor: 'var(--qd-bg-surface)', borderRadius: 'var(--qd-radius-sm)' }}
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => onMoveLayer(activeLayerId, 'down')}
              title="Ebene nach unten"
              className="flex h-7 flex-1 items-center justify-center hover:opacity-85"
              style={{ backgroundColor: 'var(--qd-bg-surface)', borderRadius: 'var(--qd-radius-sm)' }}
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => onMergeDown(activeLayerId)}
              title="Nach unten zusammenführen"
              className="flex h-7 flex-1 items-center justify-center hover:opacity-85"
              style={{ backgroundColor: 'var(--qd-bg-surface)', borderRadius: 'var(--qd-radius-sm)' }}
            >
              <Merge className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => onDeleteLayer(activeLayerId)}
              disabled={layers.length <= 1}
              title="Ebene löschen"
              className="flex h-7 flex-1 items-center justify-center text-red-400 disabled:opacity-30 hover:opacity-85"
              style={{ backgroundColor: 'var(--qd-bg-surface)', borderRadius: 'var(--qd-radius-sm)' }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      )}

      {/* VERLAUF (HISTORY) PANEL */}
      {showHistory && (
        <section
          className="qd-panel-surface flex min-h-[120px] flex-1 flex-col p-2.5"
          style={{
            borderRadius: 'var(--qd-radius-md)',
            border: '1px solid var(--qd-border-subtle)',
          }}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold">Verlauf</span>
            <div className="flex items-center gap-1">
              <button
                onClick={onUndo}
                disabled={historyIndex <= 0}
                title="Rückgängig"
                className="rounded p-1 disabled:opacity-30 hover:bg-black/10 dark:hover:bg-white/10"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={onRedo}
                disabled={historyIndex >= history.length - 1}
                title="Wiederholen"
                className="rounded p-1 disabled:opacity-30 hover:bg-black/10 dark:hover:bg-white/10"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-0.5 overflow-y-auto pr-0.5">
            {history.map((snap, idx) => {
              const isCurrent = idx === historyIndex;
              const isFuture = idx > historyIndex;
              return (
                <button
                  key={snap.id}
                  onClick={() => onJumpHistory(idx)}
                  className="flex w-full items-center justify-between px-2 py-1 text-left text-[11px] transition-colors"
                  style={{
                    borderRadius: 'var(--qd-radius-sm)',
                    backgroundColor: isCurrent ? 'var(--qd-accent-primary)' : 'transparent',
                    color: isCurrent
                      ? 'var(--qd-accent-text)'
                      : isFuture
                        ? 'var(--qd-text-muted)'
                        : 'var(--qd-text-secondary)',
                    opacity: isFuture ? 0.55 : 1,
                  }}
                >
                  <span className="truncate font-medium">{snap.label}</span>
                  <span className="tabular-nums text-[10px] opacity-75">#{idx + 1}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </aside>
  );
};

const LayerThumb: React.FC<{ canvas: HTMLCanvasElement; version: number }> = ({
  canvas,
  version,
}) => {
  const thumbRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const t = thumbRef.current;
    if (!t) return;
    const ctx = t.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, t.width, t.height);
    ctx.drawImage(canvas, 0, 0, t.width, t.height);
  }, [canvas, version]);

  return <canvas ref={thumbRef} width={36} height={28} className="h-full w-full object-contain" />;
};
