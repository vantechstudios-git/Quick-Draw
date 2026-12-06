import React from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  FlipHorizontal,
  FlipVertical,
  Italic,
  RotateCcw,
  RotateCw,
  Scissors,
  X,
} from 'lucide-react';
import {
  BrushShape,
  ResampleMethod,
  SelectSubMode,
  ShapeFillMode,
  ShapeKind,
  ToolId,
  ToolSettings,
} from '../types/editor';
import { TOOLS_CATALOG } from './ToolBar';
import { SizeComboControl } from './SizeComboControl';

const BRUSH_SIZE_PRESETS = [
  1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 35, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000,
];
const STROKE_SIZE_PRESETS = [
  1, 2, 3, 4, 5, 8, 10, 12, 16, 20, 30, 40, 60, 80, 100, 150, 200, 300, 500,
];
const TEXT_SIZE_PRESETS = [
  8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 64, 72, 96, 120, 150, 200, 300, 400, 500,
];

interface ToolOptionsBarProps {
  activeTool: ToolId;
  settings: ToolSettings;
  onChange: (next: ToolSettings) => void;
  hasSelection: boolean;
  onDeselect: () => void;
  onInvertSelection: () => void;
  onCropToSelection: () => void;
  hasPendingTransform: boolean;
  onCommitTransform: () => void;
  onCancelTransform: () => void;
  onTransformOp: (op: 'flip-h' | 'flip-v' | 'rot-90' | 'center') => void;
  hasPending3D: boolean;
  onCommit3D: () => void;
  onReset3D: () => void;
  hasClipboardImage: boolean;
  onStickClipboardToSelection: () => void;
}

const FONT_FAMILIES = [
  'Plus Jakarta Sans',
  'Arial',
  'Georgia',
  'JetBrains Mono',
  'Impact',
  'Verdana',
];

export const ToolOptionsBar: React.FC<ToolOptionsBarProps> = ({
  activeTool,
  settings,
  onChange,
  hasSelection,
  onDeselect,
  onInvertSelection,
  onCropToSelection,
  hasPendingTransform,
  onCommitTransform,
  onCancelTransform,
  onTransformOp,
  hasPending3D,
  onCommit3D,
  onReset3D,
  hasClipboardImage,
  onStickClipboardToSelection,
}) => {
  const toolMeta = TOOLS_CATALOG.find((t) => t.id === activeTool);

  const chipStyle = (active: boolean) => ({
    borderRadius: 'var(--qd-radius-sm)',
    backgroundColor: active ? 'var(--qd-accent-primary)' : 'var(--qd-bg-surface)',
    color: active ? 'var(--qd-accent-text)' : 'var(--qd-text-secondary)',
    border: '1px solid var(--qd-border-subtle)',
  });

  return (
    <div
      className="qd-panel-surface relative z-30 flex min-h-[38px] shrink-0 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1 text-xs"
      style={{
        borderBottom: '1px solid var(--qd-border-subtle)',
      }}
    >
      {/* Active Tool Name */}
      <div className="flex items-center gap-1.5 pr-2" style={{ borderRight: '1px solid var(--qd-border-subtle)' }}>
        <span className="font-semibold" style={{ color: 'var(--qd-accent-primary)' }}>
          {toolMeta?.name}
        </span>
      </div>

      {/* SELECT OPTIONS */}
      {activeTool === 'select' && (
        <>
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'box', label: 'Box Select' },
                { id: 'sphere', label: 'Sphere / Kreis' },
                { id: 'custom', label: 'Custom (Zeichnen)' },
              ] as Array<{ id: SelectSubMode; label: string }>
            ).map((m) => (
              <button
                key={m.id}
                onClick={() => onChange({ ...settings, selectMode: m.id })}
                className="px-2 py-1 text-[11px] font-medium transition-colors"
                style={chipStyle(settings.selectMode === m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>

          {hasSelection && (
            <div className="flex items-center gap-1 pl-2" style={{ borderLeft: '1px solid var(--qd-border-subtle)' }}>
              <button
                onClick={onInvertSelection}
                className="px-2 py-1 text-[11px]"
                style={chipStyle(false)}
              >
                Umkehren
              </button>
              <button
                onClick={onCropToSelection}
                className="flex items-center gap-1 px-2 py-1 text-[11px]"
                style={chipStyle(false)}
              >
                <Scissors className="h-3 w-3" /> Zuschneiden
              </button>
              <button
                onClick={onDeselect}
                className="px-2 py-1 text-[11px]"
                style={chipStyle(false)}
              >
                Aufheben
              </button>
              <span className="ml-1.5 text-[10px]" style={{ color: 'var(--qd-text-muted)' }}>
                Shift+Ziehen: Ausschneiden · Strg: Hinzufügen
              </span>
            </div>
          )}
        </>
      )}

      {/* MOVE / EDIT / SCALE OPTIONS */}
      {activeTool === 'move' && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button onClick={() => onTransformOp('center')} className="px-2 py-1 text-[11px]" style={chipStyle(false)}>
            Zentrieren
          </button>
          <button onClick={() => onTransformOp('flip-h')} className="flex items-center gap-1 px-2 py-1 text-[11px]" style={chipStyle(false)}>
            <FlipHorizontal className="h-3 w-3" /> Spiegeln H
          </button>
          <button onClick={() => onTransformOp('flip-v')} className="flex items-center gap-1 px-2 py-1 text-[11px]" style={chipStyle(false)}>
            <FlipVertical className="h-3 w-3" /> Spiegeln V
          </button>
          <button onClick={() => onTransformOp('rot-90')} className="flex items-center gap-1 px-2 py-1 text-[11px]" style={chipStyle(false)}>
            <RotateCw className="h-3 w-3" /> +90°
          </button>
          <select
            value={settings.resizeQuality}
            onChange={(e) => onChange({ ...settings, resizeQuality: e.target.value as ResampleMethod })}
            title="Skalierungs-Qualität (Anti-Blur)"
            className="px-2 py-1 text-[11px] outline-none"
            style={{
              backgroundColor: 'var(--qd-bg-surface)',
              color: 'var(--qd-text-primary)',
              borderRadius: 'var(--qd-radius-sm)',
              border: '1px solid var(--qd-border-subtle)',
            }}
          >
            <option value="lanczos-cas">Skalierung: Scharf (Lanczos+CAS)</option>
            <option value="lanczos3">Skalierung: Lanczos-3</option>
            <option value="bicubic">Skalierung: Bikubisch</option>
            <option value="nearest">Skalierung: Pixelgenau</option>
          </select>
          {hasPendingTransform && (
            <div className="ml-2 flex items-center gap-1">
              <button
                onClick={onCommitTransform}
                className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold"
                style={{
                  borderRadius: 'var(--qd-radius-sm)',
                  background: 'var(--qd-accent-gradient)',
                  color: 'var(--qd-accent-text)',
                }}
              >
                <Check className="h-3 w-3" /> Übernehmen
              </button>
              <button
                onClick={onCancelTransform}
                className="flex items-center gap-1 px-2 py-1 text-[11px]"
                style={chipStyle(false)}
              >
                <X className="h-3 w-3" /> Verwerfen
              </button>
            </div>
          )}
        </div>
      )}

      {/* DRAW & ERASER OPTIONS */}
      {(activeTool === 'draw' || activeTool === 'eraser') && (
        <div className="flex flex-wrap items-center gap-3">
          <SizeComboControl
            label="Größe"
            value={settings.brushSize}
            min={1}
            max={5000}
            sliderMax={300}
            presets={BRUSH_SIZE_PRESETS}
            onChange={(val) => onChange({ ...settings, brushSize: val })}
          />

          <label className="flex items-center gap-1.5 text-[11px]">
            <span style={{ color: 'var(--qd-text-secondary)' }}>Härte:</span>
            <input
              type="range"
              min={0}
              max={100}
              value={settings.brushHardness}
              onChange={(e) => onChange({ ...settings, brushHardness: Number(e.target.value) })}
              className="w-16 accent-[var(--qd-accent-primary)]"
            />
            <span className="w-8 tabular-nums">{settings.brushHardness}%</span>
          </label>

          <label className="flex items-center gap-1.5 text-[11px]">
            <span style={{ color: 'var(--qd-text-secondary)' }}>Abstand:</span>
            <input
              type="range"
              min={5}
              max={100}
              value={settings.brushSpacing}
              onChange={(e) => onChange({ ...settings, brushSpacing: Number(e.target.value) })}
              className="w-14 accent-[var(--qd-accent-primary)]"
            />
            <span className="w-8 tabular-nums">{settings.brushSpacing}%</span>
          </label>

          <label className="flex items-center gap-1.5 text-[11px]">
            <span style={{ color: 'var(--qd-text-secondary)' }}>Fülleffekt:</span>
            <input
              type="range"
              min={5}
              max={100}
              value={settings.brushOpacity}
              onChange={(e) => onChange({ ...settings, brushOpacity: Number(e.target.value) })}
              className="w-14 accent-[var(--qd-accent-primary)]"
            />
            <span className="w-8 tabular-nums">{settings.brushOpacity}%</span>
          </label>

          <select
            value={settings.brushShape}
            onChange={(e) => onChange({ ...settings, brushShape: e.target.value as BrushShape })}
            className="px-2 py-1 text-[11px] outline-none"
            style={{
              backgroundColor: 'var(--qd-bg-surface)',
              color: 'var(--qd-text-primary)',
              borderRadius: 'var(--qd-radius-sm)',
              border: '1px solid var(--qd-border-subtle)',
            }}
          >
            <option value="round">Rund</option>
            <option value="square">Quadratisch</option>
            <option value="calligraphy">Kalligrafie</option>
            <option value="spray">Sprühnebel</option>
          </select>

          <div className="flex items-center gap-1">
            <button
              onClick={() => onChange({ ...settings, brushMode: 'blurred' })}
              className="px-2 py-1 text-[11px] font-medium"
              style={chipStyle(settings.brushMode === 'blurred')}
              title="Weiche, geglättete Kanten"
            >
              Geblurrt
            </button>
            <button
              onClick={() => onChange({ ...settings, brushMode: 'pixel' })}
              className="px-2 py-1 text-[11px] font-medium"
              style={chipStyle(settings.brushMode === 'pixel')}
              title="Hartes Pixel-genaues Zeichnen ohne Anti-Aliasing"
            >
              Pixelgenau
            </button>
          </div>
        </div>
      )}

      {/* FILL OPTIONS */}
      {activeTool === 'fill' && (
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-[11px]">
            <span style={{ color: 'var(--qd-text-secondary)' }}>Toleranz:</span>
            <input
              type="range"
              min={0}
              max={255}
              value={settings.fillTolerance}
              onChange={(e) => onChange({ ...settings, fillTolerance: Number(e.target.value) })}
              className="w-24 accent-[var(--qd-accent-primary)]"
            />
            <span className="w-8 tabular-nums">{settings.fillTolerance}</span>
          </label>

          <div className="flex items-center gap-1">
            <button
              onClick={() => onChange({ ...settings, fillScope: 'contiguous' })}
              className="px-2 py-1 text-[11px] font-medium"
              style={chipStyle(settings.fillScope === 'contiguous')}
            >
              Im Toleranzbereich
            </button>
            <button
              onClick={() => onChange({ ...settings, fillScope: 'global' })}
              className="px-2 py-1 text-[11px] font-medium"
              style={chipStyle(settings.fillScope === 'global')}
              title="Oder Shift beim Klicken gedrückt halten"
            >
              Überall im Bild (Shift)
            </button>
          </div>

          <label className="flex cursor-pointer items-center gap-1.5 text-[11px]">
            <input
              type="checkbox"
              checked={settings.fillGradient}
              onChange={(e) => onChange({ ...settings, fillGradient: e.target.checked })}
              className="accent-[var(--qd-accent-primary)]"
            />
            <span>Mit Farbverlauf füllen</span>
          </label>

          <label className="flex items-center gap-1.5 text-[11px]">
            <span style={{ color: 'var(--qd-text-secondary)' }}>Deckkraft:</span>
            <input
              type="range"
              min={5}
              max={100}
              value={settings.brushOpacity}
              onChange={(e) => onChange({ ...settings, brushOpacity: Number(e.target.value) })}
              className="w-16 accent-[var(--qd-accent-primary)]"
            />
            <span className="w-8 tabular-nums">{settings.brushOpacity}%</span>
          </label>
        </div>
      )}

      {/* MAGIC WAND OPTIONS */}
      {activeTool === 'wand' && (
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-[11px]">
            <span style={{ color: 'var(--qd-text-secondary)' }}>Farbtoleranz:</span>
            <input
              type="range"
              min={0}
              max={255}
              value={settings.wandTolerance}
              onChange={(e) => onChange({ ...settings, wandTolerance: Number(e.target.value) })}
              className="w-24 accent-[var(--qd-accent-primary)]"
            />
            <span className="w-8 tabular-nums">{settings.wandTolerance}</span>
          </label>

          <div className="flex items-center gap-1">
            <button
              onClick={() => onChange({ ...settings, wandContiguous: true })}
              className="px-2 py-1 text-[11px] font-medium"
              style={chipStyle(settings.wandContiguous)}
            >
              Zusammenhängend
            </button>
            <button
              onClick={() => onChange({ ...settings, wandContiguous: false })}
              className="px-2 py-1 text-[11px] font-medium"
              style={chipStyle(!settings.wandContiguous)}
            >
              Global (Shift)
            </button>
          </div>

          <div className="flex items-center gap-1 pl-2" style={{ borderLeft: '1px solid var(--qd-border-subtle)' }}>
            <button
              onClick={() => onChange({ ...settings, wandSampleAll: false })}
              className="px-2 py-1 text-[11px] font-medium"
              style={chipStyle(!settings.wandSampleAll)}
              title="Nur Farben auf der aktiven Ebene messen"
            >
              Ebene
            </button>
            <button
              onClick={() => onChange({ ...settings, wandSampleAll: true })}
              className="px-2 py-1 text-[11px] font-medium"
              style={chipStyle(settings.wandSampleAll)}
              title="Sichtbare Farben über alle Ebenen hinweg messen"
            >
              Alle Ebenen
            </button>
          </div>

          {hasSelection && (
            <span className="text-[10px]" style={{ color: 'var(--qd-text-muted)' }}>
              Alt+Klick: Ausschneiden · Strg: Hinzufügen
            </span>
          )}
        </div>
      )}

      {/* COLOR PICKER */}
      {activeTool === 'picker' && (
        <span className="text-[11px]" style={{ color: 'var(--qd-text-secondary)' }}>
          Klick: Primärfarbe aufnehmen · Alt+Klick: Sekundärfarbe aufnehmen
        </span>
      )}

      {/* RECOLOR */}
      {activeTool === 'recolor' && (
        <div className="flex flex-wrap items-center gap-3">
          <SizeComboControl
            label="Pinselgröße"
            value={settings.brushSize}
            min={1}
            max={5000}
            sliderMax={300}
            presets={BRUSH_SIZE_PRESETS}
            onChange={(val) => onChange({ ...settings, brushSize: val })}
          />
          <label className="flex items-center gap-1.5 text-[11px]">
            <span style={{ color: 'var(--qd-text-secondary)' }}>Toleranz:</span>
            <input
              type="range"
              min={1}
              max={200}
              value={settings.recolorTolerance}
              onChange={(e) => onChange({ ...settings, recolorTolerance: Number(e.target.value) })}
              className="w-20 accent-[var(--qd-accent-primary)]"
            />
            <span className="w-8 tabular-nums">{settings.recolorTolerance}</span>
          </label>
          <span className="text-[11px]" style={{ color: 'var(--qd-text-muted)' }}>
            Ersetzt Sekundärfarbe durch Primärfarbe (Helligkeit bleibt erhalten)
          </span>
        </div>
      )}

      {/* TEXT TOOL */}
      {activeTool === 'text' && (
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={settings.textFont}
            onChange={(e) => onChange({ ...settings, textFont: e.target.value })}
            className="px-2 py-1 text-[11px] outline-none"
            style={{
              backgroundColor: 'var(--qd-bg-surface)',
              color: 'var(--qd-text-primary)',
              borderRadius: 'var(--qd-radius-sm)',
              border: '1px solid var(--qd-border-subtle)',
            }}
          >
            {FONT_FAMILIES.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>

          <SizeComboControl
            label="Größe"
            value={settings.textSize}
            min={6}
            max={2000}
            presets={TEXT_SIZE_PRESETS}
            showSlider={false}
            onChange={(val) => onChange({ ...settings, textSize: val })}
          />

          <button
            onClick={() => onChange({ ...settings, textBold: !settings.textBold })}
            className="p-1"
            style={chipStyle(settings.textBold)}
            title="Fett"
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => onChange({ ...settings, textItalic: !settings.textItalic })}
            className="p-1"
            style={chipStyle(settings.textItalic)}
            title="Kursiv"
          >
            <Italic className="h-3.5 w-3.5" />
          </button>

          <div className="flex gap-0.5">
            {(
              [
                { id: 'left', icon: AlignLeft },
                { id: 'center', icon: AlignCenter },
                { id: 'right', icon: AlignRight },
              ] as const
            ).map((al) => {
              const Icon = al.icon;
              return (
                <button
                  key={al.id}
                  onClick={() => onChange({ ...settings, textAlign: al.id })}
                  className="p-1"
                  style={chipStyle(settings.textAlign === al.id)}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* LINE DRAW */}
      {activeTool === 'line' && (
        <div className="flex flex-wrap items-center gap-3">
          <SizeComboControl
            label="Strichstärke"
            value={settings.lineWidth}
            min={1}
            max={2000}
            sliderMax={200}
            presets={STROKE_SIZE_PRESETS}
            onChange={(val) => onChange({ ...settings, lineWidth: val })}
          />
          <label className="flex cursor-pointer items-center gap-1.5 text-[11px]">
            <input
              type="checkbox"
              checked={settings.lineArrow}
              onChange={(e) => onChange({ ...settings, lineArrow: e.target.checked })}
              className="accent-[var(--qd-accent-primary)]"
            />
            <span>Pfeilspitze</span>
          </label>
          <label className="flex cursor-pointer items-center gap-1.5 text-[11px]">
            <input
              type="checkbox"
              checked={settings.lineCurved}
              onChange={(e) => onChange({ ...settings, lineCurved: e.target.checked })}
              className="accent-[var(--qd-accent-primary)]"
            />
            <span>Gebogene Kurve</span>
          </label>
        </div>
      )}

      {/* SHAPES */}
      {activeTool === 'shapes' && (
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={settings.shapeKind}
            onChange={(e) => onChange({ ...settings, shapeKind: e.target.value as ShapeKind })}
            className="px-2 py-1 text-[11px] outline-none"
            style={{
              backgroundColor: 'var(--qd-bg-surface)',
              color: 'var(--qd-text-primary)',
              borderRadius: 'var(--qd-radius-sm)',
              border: '1px solid var(--qd-border-subtle)',
            }}
          >
            <option value="rect">Rechteck</option>
            <option value="rounded">Abgerundetes Rechteck</option>
            <option value="ellipse">Ellipse / Kreis</option>
            <option value="triangle">Dreieck</option>
            <option value="star">Stern</option>
            <option value="arrow">Pfeil</option>
          </select>

          <select
            value={settings.shapeFillMode}
            onChange={(e) => onChange({ ...settings, shapeFillMode: e.target.value as ShapeFillMode })}
            className="px-2 py-1 text-[11px] outline-none"
            style={{
              backgroundColor: 'var(--qd-bg-surface)',
              color: 'var(--qd-text-primary)',
              borderRadius: 'var(--qd-radius-sm)',
              border: '1px solid var(--qd-border-subtle)',
            }}
          >
            <option value="both">Füllung & Kontur</option>
            <option value="fill">Nur Füllung (Primär)</option>
            <option value="stroke">Nur Kontur (Sekundär)</option>
          </select>

          <SizeComboControl
            label="Kontur"
            value={settings.shapeStrokeWidth}
            min={1}
            max={2000}
            sliderMax={200}
            presets={STROKE_SIZE_PRESETS}
            onChange={(val) => onChange({ ...settings, shapeStrokeWidth: val })}
          />
        </div>
      )}

      {/* 3D PERSPECTIVE WARP */}
      {activeTool === 'perspective3d' && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px]" style={{ color: 'var(--qd-text-secondary)' }}>
            4 Eckpunkte ziehen zum perspektivischen 3D-Verformen
          </span>
          {hasPending3D && (
            <>
              <button
                onClick={onCommit3D}
                className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold"
                style={{
                  borderRadius: 'var(--qd-radius-sm)',
                  background: 'var(--qd-accent-gradient)',
                  color: 'var(--qd-accent-text)',
                }}
              >
                <Check className="h-3 w-3" /> 3D Anwenden
              </button>
              <button
                onClick={onReset3D}
                className="flex items-center gap-1 px-2 py-1 text-[11px]"
                style={chipStyle(false)}
              >
                <RotateCcw className="h-3 w-3" /> Zurücksetzen
              </button>
            </>
          )}
        </div>
      )}

      {/* 3D STICK TO SELECTION */}
      {activeTool === 'stick3d' && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px]" style={{ color: 'var(--qd-text-secondary)' }}>
            {hasSelection
              ? 'Eckpunkte auf Ziel-Fläche anpassen & ankleben:'
              : 'Zuerst eine Auswahl zeichnen oder direkt Eckpunkte positionieren'}
          </span>
          {hasClipboardImage && (
            <button
              onClick={onStickClipboardToSelection}
              className="px-2.5 py-1 text-[11px] font-semibold"
              style={{
                borderRadius: 'var(--qd-radius-sm)',
                background: 'var(--qd-accent-gradient)',
                color: 'var(--qd-accent-text)',
              }}
            >
              Zwischenablage 3D einpassen
            </button>
          )}
          {hasPending3D && (
            <>
              <button
                onClick={onCommit3D}
                className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold"
                style={{
                  borderRadius: 'var(--qd-radius-sm)',
                  background: 'var(--qd-accent-gradient)',
                  color: 'var(--qd-accent-text)',
                }}
              >
                <Check className="h-3 w-3" /> Ankleben anwenden
              </button>
              <button onClick={onReset3D} className="px-2 py-1 text-[11px]" style={chipStyle(false)}>
                Abbrechen
              </button>
            </>
          )}
        </div>
      )}

      {/* BLUR BRUSH */}
      {activeTool === 'blur' && (
        <div className="flex flex-wrap items-center gap-3">
          <SizeComboControl
            label="Pinselgröße"
            value={settings.brushSize}
            min={1}
            max={5000}
            sliderMax={300}
            presets={BRUSH_SIZE_PRESETS}
            onChange={(val) => onChange({ ...settings, brushSize: val })}
          />
          <label className="flex items-center gap-1.5 text-[11px]">
            <span style={{ color: 'var(--qd-text-secondary)' }}>Stärke:</span>
            <input
              type="range"
              min={1}
              max={15}
              value={settings.blurStrength}
              onChange={(e) => onChange({ ...settings, blurStrength: Number(e.target.value) })}
              className="w-20 accent-[var(--qd-accent-primary)]"
            />
            <span className="w-6 tabular-nums">{settings.blurStrength}</span>
          </label>
        </div>
      )}
    </div>
  );
};
