import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Monitor,
  Moon,
  RotateCcw,
  Sun,
} from 'lucide-react';
import {
  AppearanceSettings,
  ColorBlurMode,
  FontSizeScale,
  WindowSkin,
} from '../types/editor';
import { hexToRgb, hsvToRgb, isValidHex, rgbToHex, rgbToHsv } from '../utils/color';
import { DEFAULT_APPEARANCE, derivePresetFromToggles } from '../utils/theme';

interface AppearancePopoverProps {
  open: boolean;
  onClose: () => void;
  settings: AppearanceSettings;
  onChange: (next: AppearanceSettings) => void;
}

const PRESET_COLORS = [
  '#3B82F6',
  '#6366F1',
  '#0EA5E9',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#EC4899',
  '#8B5CF6',
  '#14B8A6',
  '#64748B',
];

export const AppearancePopover: React.FC<AppearancePopoverProps> = ({
  open,
  onClose,
  settings,
  onChange,
}) => {
  const wheelRef = useRef<HTMLCanvasElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [activeSlot, setActiveSlot] = useState<'start' | 'end'>('start');
  const [draggingWheel, setDraggingWheel] = useState(false);
  const activeHex = activeSlot === 'start' ? settings.accentColor1 : settings.accentColor2;
  const [hexDraft, setHexDraft] = useState(activeHex);

  useEffect(() => {
    setHexDraft(activeHex);
  }, [activeHex]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onMouseDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        const target = e.target as HTMLElement;
        if (!target.closest('[data-appearance-trigger]')) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [open, onClose]);

  // Draw HSV Color Wheel
  useEffect(() => {
    if (!open) return;
    const canvas = wheelRef.current;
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
        const idx = (y * size + x) * 4;
        if (dist <= r - 1) {
          const angle = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
          const sat = (dist / (r - 1)) * 100;
          const rgb = hsvToRgb(angle, sat, 100);
          d[idx] = rgb.r;
          d[idx + 1] = rgb.g;
          d[idx + 2] = rgb.b;
          d[idx + 3] = 255;
        } else {
          d[idx + 3] = 0;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [open]);

  if (!open) return null;

  const updateSlotHex = (hex: string) => {
    const normalized = hex.startsWith('#') ? hex.toUpperCase() : `#${hex.toUpperCase()}`;
    if (activeSlot === 'start') {
      onChange({ ...settings, accentColor1: normalized });
    } else {
      onChange({ ...settings, accentColor2: normalized });
    }
  };

  const pickWheelAt = (clientX: number, clientY: number) => {
    const canvas = wheelRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const dx = clientX - rect.left - cx;
    const dy = clientY - rect.top - cy;
    const r = rect.width / 2 - 1;
    const dist = Math.min(r, Math.hypot(dx, dy));
    const hue = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
    const sat = (dist / r) * 100;
    const rgb = hsvToRgb(hue, sat, 100);
    updateSlotHex(rgbToHex(rgb.r, rgb.g, rgb.b));
  };

  const currentRgb = hexToRgb(activeHex);
  const currentHsv = rgbToHsv(currentRgb.r, currentRgb.g, currentRgb.b);
  const wheelSize = 148;
  const wheelRadius = wheelSize / 2 - 2;
  const markerDist = (currentHsv.s / 100) * wheelRadius;
  const markerRad = (currentHsv.h * Math.PI) / 180;
  const markerX = wheelSize / 2 + Math.cos(markerRad) * markerDist;
  const markerY = wheelSize / 2 + Math.sin(markerRad) * markerDist;

  const applyColorBlurPreset = (mode: ColorBlurMode) => {
    const enableBgBlur = mode === 'full' || mode === 'blur-only';
    const enableAccentColors = mode === 'full' || mode === 'accent-only';
    onChange({
      ...settings,
      colorBlurMode: mode,
      enableBgBlur,
      enableAccentColors,
    });
  };

  return (
    <div
      ref={popoverRef}
      className="qd-no-drag qd-panel-surface fixed right-3 top-12 z-50 w-[590px] max-w-[calc(100vw-24px)] p-4 transition-all"
      style={{
        color: 'var(--qd-text-primary)',
        borderRadius: 'var(--qd-radius-lg)',
        border: '1px solid var(--qd-border-color)',
        boxShadow: 'var(--qd-shadow-pop)',
      }}
    >
      <div className="mb-3 flex items-center justify-between pb-2.5" style={{ borderBottom: '1px solid var(--qd-border-subtle)' }}>
        <div>
          <h3 className="text-sm font-semibold">Erscheinungsbild & Studio</h3>
          <p className="text-[11px]" style={{ color: 'var(--qd-text-muted)' }}>
            Farben, Oberflächen-Modi, Fenster-Skin und Layout persistent anpassen
          </p>
        </div>
        <button
          onClick={() => onChange(DEFAULT_APPEARANCE)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors hover:opacity-90"
          style={{
            backgroundColor: 'var(--qd-bg-surface)',
            color: 'var(--qd-text-secondary)',
            borderRadius: 'var(--qd-radius-sm)',
            border: '1px solid var(--qd-border-color)',
          }}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Standard</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Linke Spalte: Farb-Studio */}
        <div
          className="flex flex-col gap-3 p-3"
          style={{
            backgroundColor: 'var(--qd-bg-surface)',
            borderRadius: 'var(--qd-radius-md)',
            border: '1px solid var(--qd-border-subtle)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Farb-Studio</span>
            <div
              className="flex gap-1 p-0.5"
              style={{
                backgroundColor: 'var(--qd-bg-panel)',
                borderRadius: 'var(--qd-radius-sm)',
              }}
            >
              {(['solid', 'gradient'] as const).map((style) => (
                <button
                  key={style}
                  onClick={() => onChange({ ...settings, accentStyle: style })}
                  className="px-2 py-1 text-[11px] font-medium transition-colors"
                  style={{
                    borderRadius: 'calc(var(--qd-radius-sm) - 2px)',
                    backgroundColor:
                      settings.accentStyle === style ? 'var(--qd-accent-primary)' : 'transparent',
                    color:
                      settings.accentStyle === style
                        ? 'var(--qd-accent-text)'
                        : 'var(--qd-text-secondary)',
                  }}
                >
                  {style === 'solid' ? 'Einzelfarbe' : 'Farbverlauf'}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive HSV Color Wheel */}
          <div className="flex items-center justify-center py-1">
            <div className="relative" style={{ width: wheelSize, height: wheelSize }}>
              <canvas
                ref={wheelRef}
                width={wheelSize}
                height={wheelSize}
                className="cursor-crosshair rounded-full"
                onMouseDown={(e) => {
                  setDraggingWheel(true);
                  pickWheelAt(e.clientX, e.clientY);
                }}
                onMouseMove={(e) => {
                  if (draggingWheel) pickWheelAt(e.clientX, e.clientY);
                }}
                onMouseUp={() => setDraggingWheel(false)}
                onMouseLeave={() => setDraggingWheel(false)}
              />
              <div
                className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
                style={{
                  left: markerX,
                  top: markerY,
                  backgroundColor: activeHex,
                  boxShadow: '0 0 0 1px rgba(0,0,0,0.45)',
                }}
              />
            </div>
          </div>

          {/* Start / End Gradient Controls */}
          {settings.accentStyle === 'gradient' && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setActiveSlot('start')}
                className="flex flex-1 items-center gap-1.5 px-2 py-1 text-[11px] font-medium"
                style={{
                  backgroundColor:
                    activeSlot === 'start' ? 'var(--qd-bg-surface-active)' : 'var(--qd-bg-panel)',
                  borderRadius: 'var(--qd-radius-sm)',
                  border:
                    activeSlot === 'start'
                      ? '1px solid var(--qd-accent-primary)'
                      : '1px solid var(--qd-border-subtle)',
                }}
              >
                <span
                  className="h-3 w-3 rounded-sm"
                  style={{ backgroundColor: settings.accentColor1 }}
                />
                <span>Start</span>
              </button>
              <button
                title="Farben tauschen"
                onClick={() =>
                  onChange({
                    ...settings,
                    accentColor1: settings.accentColor2,
                    accentColor2: settings.accentColor1,
                  })
                }
                className="p-1.5 transition-colors hover:opacity-80"
                style={{
                  backgroundColor: 'var(--qd-bg-panel)',
                  borderRadius: 'var(--qd-radius-sm)',
                }}
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setActiveSlot('end')}
                className="flex flex-1 items-center gap-1.5 px-2 py-1 text-[11px] font-medium"
                style={{
                  backgroundColor:
                    activeSlot === 'end' ? 'var(--qd-bg-surface-active)' : 'var(--qd-bg-panel)',
                  borderRadius: 'var(--qd-radius-sm)',
                  border:
                    activeSlot === 'end'
                      ? '1px solid var(--qd-accent-primary)'
                      : '1px solid var(--qd-border-subtle)',
                }}
              >
                <span
                  className="h-3 w-3 rounded-sm"
                  style={{ backgroundColor: settings.accentColor2 }}
                />
                <span>Ende</span>
              </button>
            </div>
          )}

          {/* Brightness & Angle Sliders */}
          <div className="space-y-2 text-[11px]">
            <div>
              <div className="mb-1 flex justify-between" style={{ color: 'var(--qd-text-secondary)' }}>
                <span>Helligkeit</span>
                <span className="tabular-nums">{settings.accentBrightness}%</span>
              </div>
              <input
                type="range"
                min={45}
                max={125}
                value={settings.accentBrightness}
                onChange={(e) =>
                  onChange({ ...settings, accentBrightness: Number(e.target.value) })
                }
                className="w-full accent-[var(--qd-accent-primary)]"
              />
            </div>

            {settings.accentStyle === 'gradient' && (
              <div>
                <div className="mb-1 flex justify-between" style={{ color: 'var(--qd-text-secondary)' }}>
                  <span>Verlaufswinkel</span>
                  <span className="tabular-nums">{settings.accentAngle}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={settings.accentAngle}
                  onChange={(e) =>
                    onChange({ ...settings, accentAngle: Number(e.target.value) })
                  }
                  className="w-full accent-[var(--qd-accent-primary)]"
                />
              </div>
            )}
          </div>

          {/* Hex Input & Presets */}
          <div className="flex items-center gap-2">
            <span
              className="h-6 w-6 shrink-0 rounded"
              style={{ background: 'var(--qd-accent-gradient)' }}
            />
            <input
              type="text"
              value={hexDraft}
              onChange={(e) => {
                const v = e.target.value;
                setHexDraft(v);
                if (isValidHex(v)) {
                  updateSlotHex(v);
                }
              }}
              className="w-full px-2 py-1 text-xs tabular-nums outline-none"
              style={{
                backgroundColor: 'var(--qd-bg-input)',
                borderRadius: 'var(--qd-radius-sm)',
                border: '1px solid var(--qd-border-color)',
                color: 'var(--qd-text-primary)',
              }}
              placeholder="#3B82F6"
            />
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {PRESET_COLORS.map((c) => (
              <button
                key={c}
                onClick={() => updateSlotHex(c)}
                className="h-5 w-full rounded transition-transform hover:scale-105"
                style={{
                  backgroundColor: c,
                  outline: activeHex.toUpperCase() === c ? '2px solid var(--qd-text-primary)' : 'none',
                  outlineOffset: '1px',
                }}
                title={c}
              />
            ))}
          </div>
        </div>

        {/* Rechte Spalte: Modi, Skins & Toggles */}
        <div className="flex flex-col gap-3">
          {/* Hell / Dunkel Modus */}
          <div
            className="p-2.5"
            style={{
              backgroundColor: 'var(--qd-bg-surface)',
              borderRadius: 'var(--qd-radius-md)',
              border: '1px solid var(--qd-border-subtle)',
            }}
          >
            <div className="mb-1.5 text-[11px] font-semibold" style={{ color: 'var(--qd-text-secondary)' }}>
              Basis-Modus
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => onChange({ ...settings, theme: 'light' })}
                className="flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium transition-colors"
                style={{
                  borderRadius: 'var(--qd-radius-sm)',
                  backgroundColor:
                    settings.theme === 'light' ? 'var(--qd-accent-primary)' : 'var(--qd-bg-panel)',
                  color:
                    settings.theme === 'light'
                      ? 'var(--qd-accent-text)'
                      : 'var(--qd-text-secondary)',
                }}
              >
                <Sun className="h-3.5 w-3.5" />
                <span>Hell</span>
              </button>
              <button
                onClick={() => onChange({ ...settings, theme: 'dark' })}
                className="flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium transition-colors"
                style={{
                  borderRadius: 'var(--qd-radius-sm)',
                  backgroundColor:
                    settings.theme === 'dark' ? 'var(--qd-accent-primary)' : 'var(--qd-bg-panel)',
                  color:
                    settings.theme === 'dark'
                      ? 'var(--qd-accent-text)'
                      : 'var(--qd-text-secondary)',
                }}
              >
                <Moon className="h-3.5 w-3.5" />
                <span>Dunkel</span>
              </button>
            </div>
          </div>

          {/* Farb- & Blur-Modus */}
          <div
            className="p-2.5"
            style={{
              backgroundColor: 'var(--qd-bg-surface)',
              borderRadius: 'var(--qd-radius-md)',
              border: '1px solid var(--qd-border-subtle)',
            }}
          >
            <div className="mb-1.5 text-[11px] font-semibold" style={{ color: 'var(--qd-text-secondary)' }}>
              Farb- & Blur-Modus
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'full', label: 'Voll (Standard)' },
                  { id: 'accent-only', label: 'Nur Farbakzente' },
                  { id: 'blur-only', label: 'Nur Blur' },
                  { id: 'none', label: 'Keine Farben' },
                ] as Array<{ id: ColorBlurMode; label: string }>
              ).map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => applyColorBlurPreset(preset.id)}
                  className="px-2 py-1.5 text-left text-[11px] font-medium transition-colors"
                  style={{
                    borderRadius: 'var(--qd-radius-sm)',
                    backgroundColor:
                      settings.colorBlurMode === preset.id
                        ? 'var(--qd-accent-primary)'
                        : 'var(--qd-bg-panel)',
                    color:
                      settings.colorBlurMode === preset.id
                        ? 'var(--qd-accent-text)'
                        : 'var(--qd-text-secondary)',
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="mt-2 space-y-1.5 pt-2 text-[11px]" style={{ borderTop: '1px solid var(--qd-border-subtle)' }}>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Hintergrund-Verlauf & Blur</span>
                <input
                  type="checkbox"
                  checked={settings.enableBgBlur}
                  onChange={(e) => {
                    const enableBgBlur = e.target.checked;
                    onChange({
                      ...settings,
                      enableBgBlur,
                      colorBlurMode: derivePresetFromToggles(enableBgBlur, settings.enableAccentColors),
                    });
                  }}
                  className="accent-[var(--qd-accent-primary)]"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Akzentfarben</span>
                <input
                  type="checkbox"
                  checked={settings.enableAccentColors}
                  onChange={(e) => {
                    const enableAccentColors = e.target.checked;
                    onChange({
                      ...settings,
                      enableAccentColors,
                      colorBlurMode: derivePresetFromToggles(settings.enableBgBlur, enableAccentColors),
                    });
                  }}
                  className="accent-[var(--qd-accent-primary)]"
                />
              </label>
            </div>
          </div>

          {/* Fenster-Skin */}
          <div
            className="p-2.5"
            style={{
              backgroundColor: 'var(--qd-bg-surface)',
              borderRadius: 'var(--qd-radius-md)',
              border: '1px solid var(--qd-border-subtle)',
            }}
          >
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--qd-text-secondary)' }}>
              <Monitor className="h-3.5 w-3.5" />
              <span>Fenster-Skin</span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'quick', label: 'Quick Default' },
                  { id: 'macos', label: 'macOS' },
                  { id: 'linux', label: 'Linux' },
                ] as Array<{ id: WindowSkin; label: string }>
              ).map((skin) => (
                <button
                  key={skin.id}
                  onClick={() => onChange({ ...settings, windowSkin: skin.id })}
                  className="px-1.5 py-1.5 text-[11px] font-medium transition-colors"
                  style={{
                    borderRadius: 'var(--qd-radius-sm)',
                    backgroundColor:
                      settings.windowSkin === skin.id
                        ? 'var(--qd-accent-primary)'
                        : 'var(--qd-bg-panel)',
                    color:
                      settings.windowSkin === skin.id
                        ? 'var(--qd-accent-text)'
                        : 'var(--qd-text-secondary)',
                  }}
                >
                  {skin.label}
                </button>
              ))}
            </div>
          </div>

          {/* Weitere Toggles */}
          <div
            className="space-y-2 p-2.5 text-[11px]"
            style={{
              backgroundColor: 'var(--qd-bg-surface)',
              borderRadius: 'var(--qd-radius-md)',
              border: '1px solid var(--qd-border-subtle)',
            }}
          >
            <div className="flex items-center justify-between">
              <span className="font-medium">Schriftgröße</span>
              <div className="flex gap-1">
                {(
                  [
                    { id: 'small', label: 'Klein' },
                    { id: 'normal', label: 'Normal' },
                    { id: 'large', label: 'Groß' },
                  ] as Array<{ id: FontSizeScale; label: string }>
                ).map((fs) => (
                  <button
                    key={fs.id}
                    onClick={() => onChange({ ...settings, fontSize: fs.id })}
                    className="px-2 py-0.5 text-[11px]"
                    style={{
                      borderRadius: 'var(--qd-radius-sm)',
                      backgroundColor:
                        settings.fontSize === fs.id ? 'var(--qd-accent-primary)' : 'var(--qd-bg-panel)',
                      color:
                        settings.fontSize === fs.id
                          ? 'var(--qd-accent-text)'
                          : 'var(--qd-text-secondary)',
                    }}
                  >
                    {fs.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between">
              <span>Kompakt-Modus</span>
              <input
                type="checkbox"
                checked={settings.compactMode}
                onChange={(e) => onChange({ ...settings, compactMode: e.target.checked })}
                className="accent-[var(--qd-accent-primary)]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between">
              <span>Statusleiste unten</span>
              <input
                type="checkbox"
                checked={settings.showStatusBar}
                onChange={(e) => onChange({ ...settings, showStatusBar: e.target.checked })}
                className="accent-[var(--qd-accent-primary)]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between">
              <span>Akzentlinie oben</span>
              <input
                type="checkbox"
                checked={settings.showTopAccentLine}
                onChange={(e) => onChange({ ...settings, showTopAccentLine: e.target.checked })}
                className="accent-[var(--qd-accent-primary)]"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};
