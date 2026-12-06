import React, { useEffect, useRef, useState } from 'react';
import { Check, RotateCcw, X } from 'lucide-react';
import { FilterDialogKind, ResampleMethod, SelectionState } from '../types/editor';
import {
  applyBrightnessContrast,
  applyCartoonFilter,
  applyColorBalance,
  applyDropShadow,
  applyGaussianBlur,
  applyHueSaturation,
  applyMotionBlur,
  applyOutlineEffect,
  applyPencilSketch,
  applyPixelate,
  applySharpen,
  applyVignette,
  createCanvas,
  mergeImageDataWithSelection,
  mergePreviewImageDataWithSelection,
  resampleCanvas,
} from '../utils/imageProcessing';

interface FilterDialogProps {
  kind: FilterDialogKind | null;
  sourceCanvas: HTMLCanvasElement | null;
  selection: SelectionState | null;
  docWidth: number;
  docHeight: number;
  primaryColor: string;
  onClose: () => void;
  onApplyImageData: (label: string, result: ImageData) => void;
  onResizeDoc: (
    width: number,
    height: number,
    mode: 'scale' | 'canvas',
    method?: ResampleMethod,
    casStrength?: number
  ) => void;
}

const FILTER_TITLES: Record<FilterDialogKind, string> = {
  'brightness-contrast': 'Helligkeit & Kontrast',
  'hue-saturation': 'Farbton & Sättigung',
  'color-balance': 'Farbverwaltung & RGB-Balance',
  sharpen: 'Schärfen',
  'gaussian-blur': 'Gaußscher Weichzeichner',
  'motion-blur': 'Bewegungsunschärfe',
  cartoon: 'Cartoon-Filter',
  'anime-stylize': 'Anime & Textur-Stylizer',
  'seamless-editor': 'True Seamless Texture Editor',
  'pencil-sketch': 'Bleistiftzeichnung',
  outline: 'Konfigurierbares Outline-Tool',
  'drop-shadow': 'Schlagschatten (Drop Shadow)',
  pixelate: 'Verpixeln / Mosaik',
  vignette: 'Vignette',
  'resize-canvas': 'Bild- & Leinwandgröße ändern',
};

export const FilterDialog: React.FC<FilterDialogProps> = ({
  kind,
  sourceCanvas,
  selection,
  docWidth,
  docHeight,
  primaryColor,
  onClose,
  onApplyImageData,
  onResizeDoc,
}) => {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Adjustment / Filter states
  const [brightness, setBrightness] = useState(0);
  const [contrast, setContrast] = useState(0);
  const [hue, setHue] = useState(0);
  const [sat, setSat] = useState(0);
  const [light, setLight] = useState(0);
  const [redShift, setRedShift] = useState(0);
  const [greenShift, setGreenShift] = useState(0);
  const [blueShift, setBlueShift] = useState(0);
  const [tempShift, setTempShift] = useState(0);

  const [sharpenAmount, setSharpenAmount] = useState(40);
  const [blurRadius, setBlurRadius] = useState(5);
  const [motionDist, setMotionDist] = useState(10);
  const [motionAngle, setMotionAngle] = useState(0);
  const [cartoonLevels, setCartoonLevels] = useState(6);
  const [cartoonEdge, setCartoonEdge] = useState(75);
  const [pencilIntensity, setPencilIntensity] = useState(40);

  const [outlineThickness, setOutlineThickness] = useState(4);
  const [outlineColor, setOutlineColor] = useState(primaryColor);
  const [outlineSoftness, setOutlineSoftness] = useState(1);
  const [outlinePos, setOutlinePos] = useState<'outer' | 'inner'>('outer');

  const [shadowX, setShadowX] = useState(8);
  const [shadowY, setShadowY] = useState(8);
  const [shadowBlur, setShadowBlur] = useState(10);
  const [shadowOpacity, setShadowOpacity] = useState(65);
  const [shadowColor, setShadowColor] = useState('#000000');

  const [pixelSize, setPixelSize] = useState(10);
  const [vignetteStrength, setVignetteStrength] = useState(55);

  const [newWidth, setNewWidth] = useState(docWidth);
  const [newHeight, setNewHeight] = useState(docHeight);
  const [resizeMode, setResizeMode] = useState<'scale' | 'canvas'>('scale');
  const [keepAspect, setKeepAspect] = useState(true);
  const [resampleMethod, setResampleMethod] = useState<ResampleMethod>('lanczos-cas');
  const [casStrength, setCasStrength] = useState(65);

  const resetValues = () => {
    setBrightness(0);
    setContrast(0);
    setHue(0);
    setSat(0);
    setLight(0);
    setRedShift(0);
    setGreenShift(0);
    setBlueShift(0);
    setTempShift(0);
    setSharpenAmount(40);
    setBlurRadius(5);
    setMotionDist(10);
    setMotionAngle(0);
    setCartoonLevels(6);
    setCartoonEdge(75);
    setPencilIntensity(40);
    setOutlineThickness(4);
    setOutlineColor(primaryColor);
    setOutlineSoftness(1);
    setOutlinePos('outer');
    setShadowX(8);
    setShadowY(8);
    setShadowBlur(10);
    setShadowOpacity(65);
    setShadowColor('#000000');
    setPixelSize(10);
    setVignetteStrength(55);
    setNewWidth(docWidth);
    setNewHeight(docHeight);
  };

  useEffect(() => {
    if (kind) resetValues();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, docWidth, docHeight]);

  const computeProcessed = (srcImg: ImageData): ImageData => {
    switch (kind) {
      case 'brightness-contrast':
        return applyBrightnessContrast(srcImg, brightness, contrast);
      case 'hue-saturation':
        return applyHueSaturation(srcImg, hue, sat, light);
      case 'color-balance':
        return applyColorBalance(srcImg, redShift, greenShift, blueShift, tempShift);
      case 'sharpen':
        return applySharpen(srcImg, sharpenAmount);
      case 'gaussian-blur':
        return applyGaussianBlur(srcImg, blurRadius);
      case 'motion-blur':
        return applyMotionBlur(srcImg, motionDist, motionAngle);
      case 'cartoon':
        return applyCartoonFilter(srcImg, cartoonLevels, cartoonEdge);
      case 'pencil-sketch':
        return applyPencilSketch(srcImg, pencilIntensity);
      case 'outline':
        return applyOutlineEffect(srcImg, outlineThickness, outlineColor, outlineSoftness, outlinePos);
      case 'drop-shadow':
        return applyDropShadow(srcImg, shadowX, shadowY, shadowBlur, shadowOpacity, shadowColor);
      case 'pixelate':
        return applyPixelate(srcImg, pixelSize);
      case 'vignette':
        return applyVignette(srcImg, vignetteStrength);
      default:
        return srcImg;
    }
  };

  // Live Scaled Preview
  useEffect(() => {
    if (!kind || !sourceCanvas) return;
    const prev = previewCanvasRef.current;
    if (!prev) return;

    if (kind === 'resize-canvas') {
      const maxBox = 280;
      const targetW = Math.max(1, newWidth);
      const targetH = Math.max(1, newHeight);
      const cropW = Math.min(sourceCanvas.width, 240);
      const cropH = Math.min(sourceCanvas.height, 180);
      const sx = Math.max(0, Math.round((sourceCanvas.width - cropW) / 2));
      const sy = Math.max(0, Math.round((sourceCanvas.height - cropH) / 2));

      const sample = createCanvas(cropW, cropH);
      sample.getContext('2d')!.drawImage(sourceCanvas, sx, sy, cropW, cropH, 0, 0, cropW, cropH);

      if (resizeMode === 'canvas') {
        prev.width = cropW;
        prev.height = cropH;
        prev.getContext('2d')!.drawImage(sample, 0, 0);
        return;
      }

      const ratioX = targetW / Math.max(1, docWidth);
      const ratioY = targetH / Math.max(1, docHeight);
      const outW = Math.max(8, Math.min(maxBox, Math.round(cropW * ratioX)));
      const outH = Math.max(8, Math.min(maxBox, Math.round(cropH * ratioY)));
      const resampled = resampleCanvas(sample, outW, outH, resampleMethod, casStrength);
      prev.width = resampled.width;
      prev.height = resampled.height;
      prev.getContext('2d')!.drawImage(resampled, 0, 0);
      return;
    }

    const maxPreview = 360;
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
    const processed = computeProcessed(srcImg);
    const maskedPreview = mergePreviewImageDataWithSelection(
      srcImg,
      processed,
      selection,
      docWidth,
      docHeight
    );
    prev.getContext('2d')!.putImageData(maskedPreview, 0, 0);
  });

  if (!kind || kind === 'anime-stylize' || kind === 'seamless-editor') return null;

  const handleApply = () => {
    if (kind === 'resize-canvas') {
      onResizeDoc(
        Math.max(1, newWidth),
        Math.max(1, newHeight),
        resizeMode,
        resampleMethod,
        casStrength
      );
      onClose();
      return;
    }
    if (!sourceCanvas) return;
    const ctx = sourceCanvas.getContext('2d')!;
    const fullImg = ctx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);
    const res = computeProcessed(fullImg);
    const finalImg = mergeImageDataWithSelection(fullImg, res, selection);
    onApplyImageData(FILTER_TITLES[kind], finalImg);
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
      <div
        className="qd-panel-surface w-full max-w-2xl overflow-hidden"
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
            <h3 className="text-sm font-semibold">{FILTER_TITLES[kind]}</h3>
            {selection && kind !== 'resize-canvas' && (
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

        <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2">
          <div
            className="qd-checkerboard flex min-h-[240px] flex-col items-center justify-center overflow-hidden p-2"
            style={{
              borderRadius: 'var(--qd-radius-md)',
              border: '1px solid var(--qd-border-subtle)',
            }}
          >
            <canvas
              ref={previewCanvasRef}
              className="max-h-[260px] max-w-full object-contain shadow"
              style={{
                imageRendering:
                  kind === 'resize-canvas' && resampleMethod === 'nearest' ? 'pixelated' : 'auto',
              }}
            />
            {kind === 'resize-canvas' && (
              <span className="mt-1.5 text-[10px]" style={{ color: 'var(--qd-text-muted)' }}>
                Detail-Vorschau ({resampleMethod === 'lanczos-cas' ? 'Lanczos-3 + CAS Schärfe' : resampleMethod})
              </span>
            )}
          </div>

          <div className="space-y-3">
            {kind === 'brightness-contrast' && (
              <>
                {renderSlider('Helligkeit', brightness, -100, 100, setBrightness)}
                {renderSlider('Kontrast', contrast, -100, 100, setContrast)}
              </>
            )}

            {kind === 'hue-saturation' && (
              <>
                {renderSlider('Farbton', hue, -180, 180, setHue, '°')}
                {renderSlider('Sättigung', sat, -100, 100, setSat, '%')}
                {renderSlider('Helligkeit', light, -100, 100, setLight, '%')}
              </>
            )}

            {kind === 'color-balance' && (
              <>
                {renderSlider('Rot-Anteil', redShift, -100, 100, setRedShift)}
                {renderSlider('Grün-Anteil', greenShift, -100, 100, setGreenShift)}
                {renderSlider('Blau-Anteil', blueShift, -100, 100, setBlueShift)}
                {renderSlider('Farbtemperatur (Kalt / Warm)', tempShift, -100, 100, setTempShift)}
              </>
            )}

            {kind === 'sharpen' && renderSlider('Schärfe-Intensität', sharpenAmount, 5, 100, setSharpenAmount, '%')}

            {kind === 'gaussian-blur' && renderSlider('Unschärfe-Radius', blurRadius, 1, 25, setBlurRadius, 'px')}

            {kind === 'motion-blur' && (
              <>
                {renderSlider('Distanz', motionDist, 1, 30, setMotionDist, 'px')}
                {renderSlider('Winkel', motionAngle, 0, 360, setMotionAngle, '°')}
              </>
            )}

            {kind === 'cartoon' && (
              <>
                {renderSlider('Farbstufen', cartoonLevels, 2, 14, setCartoonLevels)}
                {renderSlider('Kontur-Empfindlichkeit', cartoonEdge, 10, 100, setCartoonEdge, '%')}
              </>
            )}

            {kind === 'pencil-sketch' && renderSlider('Bleistift-Kontrast', pencilIntensity, 10, 100, setPencilIntensity, '%')}

            {kind === 'outline' && (
              <>
                {renderSlider('Kontur-Dicke', outlineThickness, 1, 24, setOutlineThickness, 'px')}
                {renderSlider('Weichheit', outlineSoftness, 0, 10, setOutlineSoftness, 'px')}
                <div className="flex items-center justify-between text-xs">
                  <span style={{ color: 'var(--qd-text-secondary)' }}>Farbe</span>
                  <input
                    type="color"
                    value={outlineColor}
                    onChange={(e) => setOutlineColor(e.target.value)}
                    className="h-7 w-14 cursor-pointer rounded border-0 bg-transparent"
                  />
                </div>
                <div className="flex gap-1.5 pt-1">
                  {(['outer', 'inner'] as const).map((pos) => (
                    <button
                      key={pos}
                      onClick={() => setOutlinePos(pos)}
                      className="flex-1 py-1.5 text-xs font-medium"
                      style={{
                        borderRadius: 'var(--qd-radius-sm)',
                        backgroundColor:
                          outlinePos === pos ? 'var(--qd-accent-primary)' : 'var(--qd-bg-surface)',
                        color:
                          outlinePos === pos ? 'var(--qd-accent-text)' : 'var(--qd-text-secondary)',
                      }}
                    >
                      {pos === 'outer' ? 'Außen-Kontur' : 'Innen-Kontur'}
                    </button>
                  ))}
                </div>
              </>
            )}

            {kind === 'drop-shadow' && (
              <>
                {renderSlider('Versatz X', shadowX, -40, 40, setShadowX, 'px')}
                {renderSlider('Versatz Y', shadowY, -40, 40, setShadowY, 'px')}
                {renderSlider('Weichzeichnung', shadowBlur, 0, 35, setShadowBlur, 'px')}
                {renderSlider('Deckkraft', shadowOpacity, 5, 100, setShadowOpacity, '%')}
                <div className="flex items-center justify-between text-xs">
                  <span style={{ color: 'var(--qd-text-secondary)' }}>Schattenfarbe</span>
                  <input
                    type="color"
                    value={shadowColor}
                    onChange={(e) => setShadowColor(e.target.value)}
                    className="h-7 w-14 cursor-pointer rounded border-0 bg-transparent"
                  />
                </div>
              </>
            )}

            {kind === 'pixelate' && renderSlider('Blockgröße', pixelSize, 2, 48, setPixelSize, 'px')}
            {kind === 'vignette' && renderSlider('Vignette-Stärke', vignetteStrength, 5, 100, setVignetteStrength, '%')}

            {kind === 'resize-canvas' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setResizeMode('scale')}
                    className="py-2 text-xs font-medium"
                    style={{
                      borderRadius: 'var(--qd-radius-sm)',
                      backgroundColor:
                        resizeMode === 'scale' ? 'var(--qd-accent-primary)' : 'var(--qd-bg-surface)',
                      color:
                        resizeMode === 'scale' ? 'var(--qd-accent-text)' : 'var(--qd-text-secondary)',
                    }}
                  >
                    Bild skalieren
                  </button>
                  <button
                    onClick={() => setResizeMode('canvas')}
                    className="py-2 text-xs font-medium"
                    style={{
                      borderRadius: 'var(--qd-radius-sm)',
                      backgroundColor:
                        resizeMode === 'canvas' ? 'var(--qd-accent-primary)' : 'var(--qd-bg-surface)',
                      color:
                        resizeMode === 'canvas' ? 'var(--qd-accent-text)' : 'var(--qd-text-secondary)',
                    }}
                  >
                    Leinwandgröße anpassen
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1">
                    <span style={{ color: 'var(--qd-text-secondary)' }}>Breite (px)</span>
                    <input
                      type="number"
                      min={1}
                      max={8192}
                      value={newWidth}
                      onChange={(e) => {
                        const w = Math.max(1, Number(e.target.value));
                        setNewWidth(w);
                        if (keepAspect) setNewHeight(Math.max(1, Math.round((w * docHeight) / docWidth)));
                      }}
                      className="w-full px-2.5 py-1.5 tabular-nums outline-none"
                      style={{
                        backgroundColor: 'var(--qd-bg-input)',
                        borderRadius: 'var(--qd-radius-sm)',
                        border: '1px solid var(--qd-border-color)',
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span style={{ color: 'var(--qd-text-secondary)' }}>Höhe (px)</span>
                    <input
                      type="number"
                      min={1}
                      max={8192}
                      value={newHeight}
                      onChange={(e) => {
                        const h = Math.max(1, Number(e.target.value));
                        setNewHeight(h);
                        if (keepAspect) setNewWidth(Math.max(1, Math.round((h * docWidth) / docHeight)));
                      }}
                      className="w-full px-2.5 py-1.5 tabular-nums outline-none"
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
                  <span>Seitenverhältnis beibehalten</span>
                </label>

                {resizeMode === 'scale' && (
                  <div
                    className="space-y-2.5 p-2.5"
                    style={{
                      backgroundColor: 'var(--qd-bg-surface)',
                      borderRadius: 'var(--qd-radius-sm)',
                      border: '1px solid var(--qd-border-subtle)',
                    }}
                  >
                    <label className="block space-y-1 text-xs">
                      <span style={{ color: 'var(--qd-text-secondary)' }}>
                        Resampling-Verfahren (Anti-Blur)
                      </span>
                      <select
                        value={resampleMethod}
                        onChange={(e) => setResampleMethod(e.target.value as ResampleMethod)}
                        className="w-full px-2 py-1.5 text-xs outline-none"
                        style={{
                          backgroundColor: 'var(--qd-bg-input)',
                          color: 'var(--qd-text-primary)',
                          borderRadius: 'var(--qd-radius-sm)',
                          border: '1px solid var(--qd-border-color)',
                        }}
                      >
                        <option value="lanczos-cas">Lanczos-3 + CAS (Extra Scharf, Empfohlen)</option>
                        <option value="lanczos3">Lanczos-3 (Präzise ohne Nachschärfen)</option>
                        <option value="bicubic">Bikubisch (Mitchell-Netravali Glatt)</option>
                        <option value="nearest">Pixelgenau (Nearest Neighbor / Pixel Art)</option>
                      </select>
                    </label>

                    {resampleMethod === 'lanczos-cas' &&
                      renderSlider('Kantenschärfe-Erhalt (CAS)', casStrength, 0, 100, setCasStrength, '%')}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div
          className="flex items-center justify-between px-4 py-3"
          style={{ borderTop: '1px solid var(--qd-border-subtle)' }}
        >
          <button
            onClick={resetValues}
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
              <span>Anwenden</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
