import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileImage, Plus, X } from 'lucide-react';
import { AppearancePopover } from './components/AppearancePopover';
import {
  CanvasViewport,
  Pending3DState,
  PendingTransformState,
} from './components/CanvasViewport';
import { ExportDialog } from './components/ExportDialog';
import { FilterDialog } from './components/FilterDialog';
import { AnimeStylizerDialog } from './components/AnimeStylizerDialog';
import { LeftSidebar, QUICK_TEMPLATES, QuickTemplate } from './components/LeftSidebar';
import { NewDocumentDialog } from './components/NewDocumentDialog';
import { RADIAL_ICONS, RadialMenu, RadialMenuItem } from './components/RadialMenu';
import { RightDock } from './components/RightDock';
import { SeamlessEditorDialog } from './components/SeamlessEditorDialog';
import { StatusBar } from './components/StatusBar';
import { TitleBar } from './components/TitleBar';
import { TOOLS_CATALOG, ToolBar } from './components/ToolBar';
import { ToolOptionsBar } from './components/ToolOptionsBar';
import {
  AppearanceSettings,
  BlendMode,
  DocumentTab,
  FilterDialogKind,
  HistorySnapshot,
  LayerItem,
  Point2D,
  SelectionState,
  ToolId,
  ToolSettings,
} from './types/editor';
import {
  blobToCanvas,
  dataTransferToImageBlob,
  openFileUnified,
  readExternalClipboardImage,
} from './utils/electronBridge';
import {
  applyGrayscale,
  applyInvert,
  applySelectionClip,
  applySepia,
  clearSelectionFromCanvas,
  cloneCanvas,
  createCanvas,
  extractSelectionFromCanvas,
  mergeImageDataWithSelection,
  resampleCanvas,
  transformSelectionRegionOnLayer,
  warpCanvasPerspective,
} from './utils/imageProcessing';
import {
  applyAppearanceToDOM,
  loadAppearanceSettings,
  saveAppearanceSettings,
} from './utils/theme';

let idCounter = 1;
const uid = (prefix: string) => `${prefix}-${Date.now()}-${idCounter++}`;

function createSnapshot(
  label: string,
  width: number,
  height: number,
  layers: LayerItem[],
  activeLayerId: string
): HistorySnapshot {
  return {
    id: uid('hist'),
    label,
    timestamp: Date.now(),
    width,
    height,
    activeLayerId,
    layers: layers.map((l) => {
      const ctx = l.canvas.getContext('2d')!;
      return {
        id: l.id,
        name: l.name,
        visible: l.visible,
        opacity: l.opacity,
        blendMode: l.blendMode,
        imageData: ctx.getImageData(0, 0, l.canvas.width, l.canvas.height),
      };
    }),
  };
}

function createNewDocument(
  name: string,
  width: number,
  height: number,
  bg: 'white' | 'transparent' | 'dark' = 'white'
): DocumentTab {
  const bgCanvas = createCanvas(width, height);
  if (bg !== 'transparent') {
    const ctx = bgCanvas.getContext('2d')!;
    ctx.fillStyle = bg === 'dark' ? '#181a20' : '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }
  const bgLayer: LayerItem = {
    id: uid('layer'),
    name: 'Hintergrund',
    visible: true,
    opacity: 100,
    blendMode: 'source-over',
    canvas: bgCanvas,
  };

  const drawLayer: LayerItem = {
    id: uid('layer'),
    name: 'Ebene 1',
    visible: true,
    opacity: 100,
    blendMode: 'source-over',
    canvas: createCanvas(width, height),
  };

  const layers = [bgLayer, drawLayer];
  const initialSnap = createSnapshot('Neues Bild', width, height, layers, drawLayer.id);

  return {
    id: uid('doc'),
    name,
    width,
    height,
    layers,
    activeLayerId: drawLayer.id,
    selection: null,
    history: [initialSnap],
    historyIndex: 0,
    zoom: width > 1200 ? 0.55 : 0.85,
    panX: 0,
    panY: 0,
    dirty: false,
    createdAt: Date.now(),
  };
}

const DEFAULT_TOOL_SETTINGS: ToolSettings = {
  selectMode: 'box',
  brushSize: 18,
  brushHardness: 75,
  brushShape: 'round',
  brushSpacing: 15,
  brushOpacity: 100,
  brushMode: 'blurred',
  fillTolerance: 32,
  fillScope: 'contiguous',
  fillGradient: false,
  wandTolerance: 24,
  wandContiguous: true,
  wandSampleAll: false,
  recolorTolerance: 42,
  textFont: 'Plus Jakarta Sans',
  textSize: 36,
  textBold: false,
  textItalic: false,
  textAlign: 'left',
  lineWidth: 6,
  lineArrow: false,
  lineCurved: false,
  shapeKind: 'rect',
  shapeFillMode: 'both',
  shapeStrokeWidth: 4,
  blurStrength: 6,
  perspectivePitch: 0,
  perspectiveYaw: 0,
  resizeQuality: 'lanczos-cas',
};

export default function App() {
  const [appearance, setAppearance] = useState<AppearanceSettings>(() => loadAppearanceSettings());
  const [appearanceOpen, setAppearanceOpen] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showToolsPanel, setShowToolsPanel] = useState(true);
  const [showColorsPanel, setShowColorsPanel] = useState(true);
  const [showLayersPanel, setShowLayersPanel] = useState(true);
  const [showHistoryPanel, setShowHistoryPanel] = useState(true);

  const [documents, setDocuments] = useState<DocumentTab[]>(() => [
    createNewDocument('Unbenannt 1', 960, 640, 'white'),
  ]);
  const [activeDocId, setActiveDocId] = useState<string>(() => documents[0].id);
  const [renamingDocId, setRenamingDocId] = useState<string | null>(null);

  const [activeTool, setActiveTool] = useState<ToolId>('draw');
  const [toolSettings, setToolSettings] = useState<ToolSettings>(DEFAULT_TOOL_SETTINGS);

  const [primaryColor, setPrimaryColor] = useState('#111827');
  const [secondaryColor, setSecondaryColor] = useState('#3B82F6');
  const [activeColorSlot, setActiveColorSlot] = useState<'primary' | 'secondary'>('primary');

  const [renderVersion, setRenderVersion] = useState(0);
  const [cursorPos, setCursorPos] = useState<Point2D | null>(null);

  const [clipboardCanvas, setClipboardCanvas] = useState<HTMLCanvasElement | null>(null);
  const [clipboardOrigin, setClipboardOrigin] = useState<Point2D | null>(null);
  const [preferInternalClipboard, setPreferInternalClipboard] = useState(false);
  const [pendingTransform, setPendingTransform] = useState<PendingTransformState | null>(null);
  const [pending3D, setPending3D] = useState<Pending3DState | null>(null);

  const [radialMenu, setRadialMenu] = useState<{ open: boolean; x: number; y: number }>({
    open: false,
    x: 0,
    y: 0,
  });

  const [newDocOpen, setNewDocOpen] = useState(false);
  const [filterKind, setFilterKind] = useState<FilterDialogKind | null>(null);
  const [exportOpen, setExportOpen] = useState(false);

  const activeDoc = useMemo(
    () => documents.find((d) => d.id === activeDocId) || documents[0],
    [documents, activeDocId]
  );

  const activeLayer = useMemo(
    () => activeDoc.layers.find((l) => l.id === activeDoc.activeLayerId) || activeDoc.layers[0],
    [activeDoc]
  );

  const docCountRef = useRef(2);

  useEffect(() => {
    applyAppearanceToDOM(appearance);
    saveAppearanceSettings(appearance);
  }, [appearance]);

  const updateActiveDoc = useCallback(
    (updater: (doc: DocumentTab) => DocumentTab) => {
      setDocuments((prev) => prev.map((d) => (d.id === activeDoc.id ? updater(d) : d)));
    },
    [activeDoc.id]
  );

  const pushHistoryAndBump = useCallback(
    (label?: string, commitHistory = true) => {
      setRenderVersion((v) => v + 1);
      if (!commitHistory || !label) return;

      updateActiveDoc((doc) => {
        const snap = createSnapshot(label, doc.width, doc.height, doc.layers, doc.activeLayerId);
        const sliced = doc.history.slice(0, doc.historyIndex + 1);
        const nextHistory = [...sliced, snap].slice(-35);
        return {
          ...doc,
          history: nextHistory,
          historyIndex: nextHistory.length - 1,
          dirty: true,
        };
      });
    },
    [updateActiveDoc]
  );

  const restoreHistoryAt = useCallback(
    (idx: number) => {
      setPendingTransform(null);
      setPending3D(null);
      updateActiveDoc((doc) => {
        if (idx < 0 || idx >= doc.history.length) return doc;
        const snap = doc.history[idx];
        const restoredLayers: LayerItem[] = snap.layers.map((sl) => {
          const c = createCanvas(snap.width, snap.height);
          c.getContext('2d')!.putImageData(sl.imageData, 0, 0);
          return {
            id: sl.id,
            name: sl.name,
            visible: sl.visible,
            opacity: sl.opacity,
            blendMode: sl.blendMode,
            canvas: c,
          };
        });
        return {
          ...doc,
          width: snap.width,
          height: snap.height,
          layers: restoredLayers,
          activeLayerId: snap.activeLayerId,
          historyIndex: idx,
        };
      });
      setRenderVersion((v) => v + 1);
    },
    [updateActiveDoc]
  );

  const handleUndo = useCallback(() => {
    if (activeDoc.historyIndex > 0) {
      restoreHistoryAt(activeDoc.historyIndex - 1);
    }
  }, [activeDoc.historyIndex, restoreHistoryAt]);

  const handleRedo = useCallback(() => {
    if (activeDoc.historyIndex < activeDoc.history.length - 1) {
      restoreHistoryAt(activeDoc.historyIndex + 1);
    }
  }, [activeDoc.historyIndex, activeDoc.history.length, restoreHistoryAt]);

  // Commit / Cancel Move Transform
  const commitTransform = useCallback(() => {
    if (!pendingTransform || !activeLayer) return;
    const targetW = Math.max(1, Math.round(pendingTransform.width));
    const targetH = Math.max(1, Math.round(pendingTransform.height));
    const scaledSource =
      targetW !== pendingTransform.sourceCanvas.width ||
      targetH !== pendingTransform.sourceCanvas.height
        ? resampleCanvas(pendingTransform.sourceCanvas, targetW, targetH, toolSettings.resizeQuality, 65)
        : pendingTransform.sourceCanvas;

    const ctx = activeLayer.canvas.getContext('2d')!;
    ctx.clearRect(0, 0, activeDoc.width, activeDoc.height);
    ctx.drawImage(pendingTransform.baseLayerCleared, 0, 0);
    ctx.save();
    const cx = pendingTransform.x + targetW / 2;
    const cy = pendingTransform.y + targetH / 2;
    ctx.translate(cx, cy);
    ctx.rotate(pendingTransform.angle);
    ctx.scale(pendingTransform.flipX ? -1 : 1, pendingTransform.flipY ? -1 : 1);
    ctx.drawImage(scaledSource, -targetW / 2, -targetH / 2, targetW, targetH);
    ctx.restore();
    setPendingTransform(null);
    pushHistoryAndBump('Verschieben / Skalieren', true);
  }, [
    pendingTransform,
    activeLayer,
    activeDoc.width,
    activeDoc.height,
    toolSettings.resizeQuality,
    pushHistoryAndBump,
  ]);

  const cancelTransform = useCallback(() => {
    setPendingTransform(null);
    setRenderVersion((v) => v + 1);
  }, []);

  // Commit / Reset 3D Warp
  const commit3D = useCallback(() => {
    if (!pending3D || !activeLayer) return;
    const ctx = activeLayer.canvas.getContext('2d')!;
    ctx.clearRect(0, 0, activeDoc.width, activeDoc.height);
    ctx.drawImage(pending3D.baseLayerCanvas, 0, 0);
    ctx.drawImage(pending3D.previewCanvas, 0, 0);
    const label =
      pending3D.mode === 'stick3d' ? '3D an Auswahl angeklebt' : '3D Perspektive angewendet';
    setPending3D(null);
    pushHistoryAndBump(label, true);
  }, [pending3D, activeLayer, activeDoc.width, activeDoc.height, pushHistoryAndBump]);

  const reset3D = useCallback(() => {
    setPending3D(null);
    setRenderVersion((v) => v + 1);
  }, []);

  const handleSelectTool = useCallback(
    (nextTool: ToolId) => {
      if (pendingTransform) commitTransform();
      if (pending3D && nextTool !== pending3D.mode) setPending3D(null);
      setActiveTool(nextTool);
    },
    [pendingTransform, pending3D, commitTransform]
  );

  // Copy / Cut / Paste / Delete Selection
  const handleCopy = useCallback(async () => {
    if (!activeLayer) return;
    let copied: HTMLCanvasElement;
    let origin: Point2D = { x: 0, y: 0 };

    if (pendingTransform) {
      copied = cloneCanvas(pendingTransform.sourceCanvas);
      origin = { x: Math.round(pendingTransform.x), y: Math.round(pendingTransform.y) };
    } else {
      const extracted = extractSelectionFromCanvas(
        activeLayer.canvas,
        activeDoc.selection,
        activeDoc.width
      );
      copied = extracted.canvas;
      origin = { x: extracted.x, y: extracted.y };
    }

    setClipboardCanvas(copied);
    setClipboardOrigin(origin);
    setPreferInternalClipboard(true);
    try {
      const blob = await new Promise<Blob | null>((r) => copied.toBlob(r, 'image/png'));
      if (blob && navigator.clipboard && 'write' in navigator.clipboard) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      }
    } catch {
      // System clipboard permission fallback handled via internal clipboardCanvas
    }
  }, [activeLayer, activeDoc.selection, activeDoc.width, pendingTransform]);

  const handleCut = useCallback(async () => {
    await handleCopy();
    if (!activeLayer) return;
    if (pendingTransform) {
      const ctx = activeLayer.canvas.getContext('2d')!;
      ctx.clearRect(0, 0, activeDoc.width, activeDoc.height);
      ctx.drawImage(pendingTransform.baseLayerCleared, 0, 0);
      setPendingTransform(null);
      pushHistoryAndBump('Auswahl ausgeschnitten', true);
      return;
    }
    clearSelectionFromCanvas(activeLayer.canvas, activeDoc.selection, activeDoc.width);
    pushHistoryAndBump(
      activeDoc.selection ? 'Auswahl ausgeschnitten' : 'Ebene ausgeschnitten',
      true
    );
  }, [handleCopy, activeLayer, activeDoc.selection, activeDoc.width, pendingTransform, pushHistoryAndBump]);

  const pasteCanvasAsFloatingSelection = useCallback(
    (pastedCanvas: HTMLCanvasElement, targetOrigin?: Point2D | null) => {
      if (!activeLayer) return;

      // Commit any active transform onto the layer before pasting the new floating selection
      const baseLayer = cloneCanvas(activeLayer.canvas);
      if (pendingTransform) {
        const targetW = Math.max(1, Math.round(pendingTransform.width));
        const targetH = Math.max(1, Math.round(pendingTransform.height));
        const scaled =
          targetW !== pendingTransform.sourceCanvas.width ||
          targetH !== pendingTransform.sourceCanvas.height
            ? resampleCanvas(
                pendingTransform.sourceCanvas,
                targetW,
                targetH,
                toolSettings.resizeQuality,
                65
              )
            : pendingTransform.sourceCanvas;

        const bCtx = baseLayer.getContext('2d')!;
        bCtx.clearRect(0, 0, activeDoc.width, activeDoc.height);
        bCtx.drawImage(pendingTransform.baseLayerCleared, 0, 0);
        bCtx.save();
        const cx = pendingTransform.x + targetW / 2;
        const cy = pendingTransform.y + targetH / 2;
        bCtx.translate(cx, cy);
        bCtx.rotate(pendingTransform.angle);
        bCtx.scale(pendingTransform.flipX ? -1 : 1, pendingTransform.flipY ? -1 : 1);
        bCtx.drawImage(scaled, -targetW / 2, -targetH / 2, targetW, targetH);
        bCtx.restore();
        const activeCtx = activeLayer.canvas.getContext('2d')!;
        activeCtx.clearRect(0, 0, activeDoc.width, activeDoc.height);
        activeCtx.drawImage(baseLayer, 0, 0);
      }

      const px =
        targetOrigin && targetOrigin.x >= 0 && targetOrigin.x < activeDoc.width
          ? targetOrigin.x
          : Math.max(0, Math.round((activeDoc.width - pastedCanvas.width) / 2));
      const py =
        targetOrigin && targetOrigin.y >= 0 && targetOrigin.y < activeDoc.height
          ? targetOrigin.y
          : Math.max(0, Math.round((activeDoc.height - pastedCanvas.height) / 2));

      setPendingTransform({
        sourceCanvas: cloneCanvas(pastedCanvas),
        baseLayerCleared: baseLayer,
        x: px,
        y: py,
        width: pastedCanvas.width,
        height: pastedCanvas.height,
        angle: 0,
        flipX: false,
        flipY: false,
      });

      updateActiveDoc((doc) => ({
        ...doc,
        selection: {
          type: 'box',
          bounds: { x: px, y: py, width: pastedCanvas.width, height: pastedCanvas.height },
        },
      }));
      setActiveTool('move');
      setRenderVersion((v) => v + 1);
    },
    [
      activeLayer,
      pendingTransform,
      toolSettings.resizeQuality,
      activeDoc.width,
      activeDoc.height,
      updateActiveDoc,
    ]
  );

  const handlePaste = useCallback(async () => {
    if (!activeLayer) return;

    if (!preferInternalClipboard) {
      const ext = await readExternalClipboardImage();
      if (ext) {
        pasteCanvasAsFloatingSelection(ext.canvas, null);
        return;
      }
    }

    if (clipboardCanvas) {
      pasteCanvasAsFloatingSelection(clipboardCanvas, clipboardOrigin);
      return;
    }

    const extFallback = await readExternalClipboardImage();
    if (extFallback) {
      pasteCanvasAsFloatingSelection(extFallback.canvas, null);
    }
  }, [
    activeLayer,
    preferInternalClipboard,
    clipboardCanvas,
    clipboardOrigin,
    pasteCanvasAsFloatingSelection,
  ]);

  const handleDeleteSelection = useCallback(() => {
    if (!activeLayer || !activeDoc.selection) return;
    const ctx = activeLayer.canvas.getContext('2d')!;
    if (activeDoc.selection.type === 'mask' && activeDoc.selection.mask) {
      const img = ctx.getImageData(0, 0, activeDoc.width, activeDoc.height);
      const mask = activeDoc.selection.mask;
      for (let i = 0; i < mask.length; i++) {
        if (mask[i] > 127) img.data[i * 4 + 3] = 0;
      }
      ctx.putImageData(img, 0, 0);
    } else {
      ctx.save();
      applySelectionClip(ctx, activeDoc.selection);
      ctx.clearRect(0, 0, activeDoc.width, activeDoc.height);
      ctx.restore();
    }
    pushHistoryAndBump('Auswahl gelöscht', true);
  }, [activeLayer, activeDoc.selection, activeDoc.width, activeDoc.height, pushHistoryAndBump]);

  const handleSelectAll = useCallback(() => {
    updateActiveDoc((doc) => ({
      ...doc,
      selection: {
        type: 'box',
        bounds: { x: 0, y: 0, width: doc.width, height: doc.height },
      },
    }));
  }, [updateActiveDoc]);

  const handleDeselect = useCallback(() => {
    updateActiveDoc((doc) => ({ ...doc, selection: null }));
  }, [updateActiveDoc]);

  const handleInvertSelection = useCallback(() => {
    updateActiveDoc((doc) => {
      if (!doc.selection) return doc;
      const w = doc.width;
      const h = doc.height;
      const mask = new Uint8ClampedArray(w * h);
      const sel = doc.selection;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let inside = false;
          if (sel.type === 'box') {
            inside =
              x >= sel.bounds.x &&
              x < sel.bounds.x + sel.bounds.width &&
              y >= sel.bounds.y &&
              y < sel.bounds.y + sel.bounds.height;
          } else if (sel.type === 'sphere') {
            const rx = sel.bounds.width / 2;
            const ry = sel.bounds.height / 2;
            const cx = sel.bounds.x + rx;
            const cy = sel.bounds.y + ry;
            inside = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
          } else if (sel.mask) {
            inside = sel.mask[y * w + x] > 127;
          }
          if (!inside) mask[y * w + x] = 255;
        }
      }
      return {
        ...doc,
        selection: { type: 'mask', mask, bounds: { x: 0, y: 0, width: w, height: h } },
      };
    });
  }, [updateActiveDoc]);

  const handleCropToSelection = useCallback(() => {
    if (!activeDoc.selection) return;
    const b = activeDoc.selection.bounds;
    const nw = Math.max(1, Math.round(b.width));
    const nh = Math.max(1, Math.round(b.height));
    const sx = Math.round(b.x);
    const sy = Math.round(b.y);

    const newLayers = activeDoc.layers.map((l) => {
      const nc = createCanvas(nw, nh);
      nc.getContext('2d')!.drawImage(l.canvas, sx, sy, nw, nh, 0, 0, nw, nh);
      return { ...l, canvas: nc };
    });

    const snap = createSnapshot('Auf Auswahl zugeschnitten', nw, nh, newLayers, activeDoc.activeLayerId);
    updateActiveDoc((doc) => ({
      ...doc,
      width: nw,
      height: nh,
      layers: newLayers,
      selection: null,
      history: [...doc.history.slice(0, doc.historyIndex + 1), snap].slice(-35),
      historyIndex: Math.min(34, doc.historyIndex + 1),
      dirty: true,
    }));
    setRenderVersion((v) => v + 1);
  }, [activeDoc, updateActiveDoc]);

  const handleImageTransform = useCallback(
    (op: 'flip-h' | 'flip-v' | 'rot-90' | 'rot-270' | 'rot-180') => {
      setPendingTransform(null);
      setPending3D(null);

      // When a selection is active, flip/rotate ONLY the selected region on the active layer!
      if (activeDoc.selection && activeLayer) {
        const nextSel = transformSelectionRegionOnLayer(
          activeLayer.canvas,
          activeDoc.selection,
          activeDoc.width,
          activeDoc.height,
          op
        );
        const snap = createSnapshot(
          op.startsWith('flip') ? 'Auswahl gespiegelt' : 'Auswahl gedreht',
          activeDoc.width,
          activeDoc.height,
          activeDoc.layers,
          activeDoc.activeLayerId
        );
        updateActiveDoc((doc) => ({
          ...doc,
          selection: nextSel,
          history: [...doc.history.slice(0, doc.historyIndex + 1), snap].slice(-35),
          historyIndex: Math.min(34, doc.historyIndex + 1),
          dirty: true,
        }));
        setRenderVersion((v) => v + 1);
        return;
      }

      const isQuarter = op === 'rot-90' || op === 'rot-270';
      const nw = isQuarter ? activeDoc.height : activeDoc.width;
      const nh = isQuarter ? activeDoc.width : activeDoc.height;

      const newLayers = activeDoc.layers.map((l) => {
        const nc = createCanvas(nw, nh);
        const ctx = nc.getContext('2d')!;
        ctx.save();
        if (op === 'flip-h') {
          ctx.translate(nw, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(l.canvas, 0, 0);
        } else if (op === 'flip-v') {
          ctx.translate(0, nh);
          ctx.scale(1, -1);
          ctx.drawImage(l.canvas, 0, 0);
        } else if (op === 'rot-90') {
          ctx.translate(nw, 0);
          ctx.rotate(Math.PI / 2);
          ctx.drawImage(l.canvas, 0, 0);
        } else if (op === 'rot-270') {
          ctx.translate(0, nh);
          ctx.rotate(-Math.PI / 2);
          ctx.drawImage(l.canvas, 0, 0);
        } else {
          ctx.translate(nw, nh);
          ctx.rotate(Math.PI);
          ctx.drawImage(l.canvas, 0, 0);
        }
        ctx.restore();
        return { ...l, canvas: nc };
      });

      const snap = createSnapshot('Bild transformiert', nw, nh, newLayers, activeDoc.activeLayerId);
      updateActiveDoc((doc) => ({
        ...doc,
        width: nw,
        height: nh,
        layers: newLayers,
        selection: null,
        history: [...doc.history.slice(0, doc.historyIndex + 1), snap].slice(-35),
        historyIndex: Math.min(34, doc.historyIndex + 1),
        dirty: true,
      }));
      setRenderVersion((v) => v + 1);
    },
    [activeDoc, activeLayer, updateActiveDoc]
  );

  const handleQuickAdjustment = useCallback(
    (op: 'grayscale' | 'invert' | 'sepia') => {
      if (!activeLayer) return;
      const ctx = activeLayer.canvas.getContext('2d')!;
      const img = ctx.getImageData(0, 0, activeDoc.width, activeDoc.height);
      const res =
        op === 'grayscale'
          ? applyGrayscale(img)
          : op === 'invert'
            ? applyInvert(img)
            : applySepia(img);
      const finalImg = mergeImageDataWithSelection(img, res, activeDoc.selection);
      ctx.putImageData(finalImg, 0, 0);
      const label = op === 'grayscale' ? 'Graustufen' : op === 'invert' ? 'Invertiert' : 'Sepia';
      pushHistoryAndBump(activeDoc.selection ? `${label} (Auswahl)` : label, true);
    },
    [activeLayer, activeDoc.width, activeDoc.height, activeDoc.selection, pushHistoryAndBump]
  );

  // Universal document loader from file payload (Electron CLI, double-click, second instance, drag & drop)
  const loadDocumentFromFilePayload = useCallback(
    async (file: { name: string; ext?: string; base64: string; path?: string }) => {
      if (!file || !file.base64) return;
      const binary = atob(file.base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const ext = file.ext?.toLowerCase() || file.name.split('.').pop()?.toLowerCase() || 'png';

      if (ext === 'qdproj') {
        try {
          const text = new TextDecoder('utf-8').decode(bytes);
          const parsed = JSON.parse(text);
          const loadedLayers: LayerItem[] = await Promise.all(
            parsed.layers.map(
              async (pl: {
                id: string;
                name: string;
                visible: boolean;
                opacity: number;
                blendMode: BlendMode;
                dataUrl: string;
              }) => {
                const img = new Image();
                await new Promise<void>((resolve) => {
                  img.onload = () => resolve();
                  img.src = pl.dataUrl;
                });
                const c = createCanvas(parsed.width, parsed.height);
                c.getContext('2d')!.drawImage(img, 0, 0);
                return {
                  id: pl.id || uid('layer'),
                  name: pl.name,
                  visible: pl.visible,
                  opacity: pl.opacity,
                  blendMode: pl.blendMode || 'source-over',
                  canvas: c,
                };
              }
            )
          );
          const snap = createSnapshot(
            'Projekt geladen',
            parsed.width,
            parsed.height,
            loadedLayers,
            loadedLayers[0].id
          );
          const newDoc: DocumentTab = {
            id: uid('doc'),
            name: parsed.name || file.name.replace('.qdproj', ''),
            width: parsed.width,
            height: parsed.height,
            layers: loadedLayers,
            activeLayerId: parsed.activeLayerId || loadedLayers[0].id,
            selection: null,
            history: [snap],
            historyIndex: 0,
            zoom: 0.75,
            panX: 0,
            panY: 0,
            dirty: false,
            createdAt: Date.now(),
          };
          setDocuments((prev) => {
            if (
              prev.length === 1 &&
              prev[0].name === 'Unbenannt 1' &&
              !prev[0].dirty &&
              prev[0].history.length <= 1
            ) {
              return [newDoc];
            }
            return [...prev, newDoc];
          });
          setActiveDocId(newDoc.id);
        } catch {
          // ignore error
        }
        return;
      }

      // Raster image formats
      const mime =
        ext === 'svg'
          ? 'image/svg+xml'
          : ext === 'webp'
            ? 'image/webp'
            : ext === 'jpg' || ext === 'jpeg'
              ? 'image/jpeg'
              : ext === 'bmp'
                ? 'image/bmp'
                : 'image/png';
      const blob = new Blob([bytes], { type: mime });
      const url = URL.createObjectURL(blob);
      try {
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('Failed to load image'));
          img.src = url;
        });

        const c = createCanvas(img.width, img.height);
        c.getContext('2d')!.drawImage(img, 0, 0);
        const layer: LayerItem = {
          id: uid('layer'),
          name: 'Bild',
          visible: true,
          opacity: 100,
          blendMode: 'source-over',
          canvas: c,
        };
        const snap = createSnapshot('Bild geöffnet', img.width, img.height, [layer], layer.id);
        const newDoc: DocumentTab = {
          id: uid('doc'),
          name: file.name.replace(/\.[^/.]+$/, ''),
          width: img.width,
          height: img.height,
          layers: [layer],
          activeLayerId: layer.id,
          selection: null,
          history: [snap],
          historyIndex: 0,
          zoom: Math.min(1, 780 / Math.max(img.width, img.height)),
          panX: 0,
          panY: 0,
          dirty: false,
          createdAt: Date.now(),
        };

        setDocuments((prev) => {
          if (
            prev.length === 1 &&
            prev[0].name === 'Unbenannt 1' &&
            !prev[0].dirty &&
            prev[0].history.length <= 1
          ) {
            return [newDoc];
          }
          return [...prev, newDoc];
        });
        setActiveDocId(newDoc.id);
      } finally {
        URL.revokeObjectURL(url);
      }
    },
    []
  );

  // Open Image / Project or Import as Layer
  const handleOpenFile = useCallback(
    async (asLayer = false) => {
      const file = await openFileUnified();
      if (!file) return;

      if (!asLayer) {
        const reader = new FileReader();
        const base64Promise = new Promise<string>((resolve) => {
          reader.onload = () => {
            const dataUrl = reader.result as string;
            resolve(dataUrl.split(',')[1] || '');
          };
          reader.readAsDataURL(file.blob);
        });
        const b64 = await base64Promise;
        await loadDocumentFromFilePayload({
          name: file.name,
          ext: file.ext,
          base64: b64,
        });
        return;
      }

      const url = URL.createObjectURL(file.blob);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject();
        img.src = url;
      });
      URL.revokeObjectURL(url);

      const c = createCanvas(activeDoc.width, activeDoc.height);
      const scale = Math.min(1, activeDoc.width / img.width, activeDoc.height / img.height);
      const dw = Math.round(img.width * scale);
      const dh = Math.round(img.height * scale);
      c.getContext('2d')!.drawImage(
        img,
        Math.round((activeDoc.width - dw) / 2),
        Math.round((activeDoc.height - dh) / 2),
        dw,
        dh
      );
      const newLayer: LayerItem = {
        id: uid('layer'),
        name: file.name.replace(/\.[^/.]+$/, ''),
        visible: true,
        opacity: 100,
        blendMode: 'source-over',
        canvas: c,
      };
      const nextLayers = [...activeDoc.layers, newLayer];
      const snap = createSnapshot(
        'Bild als Ebene importiert',
        activeDoc.width,
        activeDoc.height,
        nextLayers,
        newLayer.id
      );
      updateActiveDoc((doc) => ({
        ...doc,
        layers: nextLayers,
        activeLayerId: newLayer.id,
        history: [...doc.history.slice(0, doc.historyIndex + 1), snap].slice(-35),
        historyIndex: Math.min(34, doc.historyIndex + 1),
        dirty: true,
      }));
      setRenderVersion((v) => v + 1);
    },
    [activeDoc, updateActiveDoc, loadDocumentFromFilePayload]
  );

  // Listen for Electron single-instance external file opens (when user clicks an image or a second image in Explorer)
  useEffect(() => {
    if (!window.electronAPI) return;

    window.electronAPI.getPendingOpenFiles?.().then((files) => {
      if (files && files.length > 0) {
        for (const f of files) {
          loadDocumentFromFilePayload(f);
        }
      }
    });

    const unsub = window.electronAPI.onOpenFile?.((file) => {
      loadDocumentFromFilePayload(file);
    });

    window.electronAPI.notifyRendererReady?.();

    return () => unsub?.();
  }, [loadDocumentFromFilePayload]);

  // Window drag & drop support for dropping files directly into Quick Draw as tabs
  useEffect(() => {
    const handleDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const handleDrop = async (e: DragEvent) => {
      if (!e.dataTransfer?.files || e.dataTransfer.files.length === 0) return;
      e.preventDefault();
      e.stopPropagation();

      for (let i = 0; i < e.dataTransfer.files.length; i++) {
        const file = e.dataTransfer.files[i];
        const ext = file.name.split('.').pop()?.toLowerCase() || '';
        const allowed = ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'svg', 'ico', 'avif', 'qdproj'];
        if (!allowed.includes(ext)) continue;

        const reader = new FileReader();
        const base64Promise = new Promise<string>((resolve) => {
          reader.onload = () => {
            const dataUrl = reader.result as string;
            const b64 = dataUrl.split(',')[1] || '';
            resolve(b64);
          };
          reader.readAsDataURL(file);
        });
        const b64 = await base64Promise;
        await loadDocumentFromFilePayload({
          name: file.name,
          ext,
          base64: b64,
        });
      }
    };

    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('drop', handleDrop);
    return () => {
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('drop', handleDrop);
    };
  }, [loadDocumentFromFilePayload]);

  const handleNewFromTemplate = useCallback((tpl: QuickTemplate) => {
    const newDoc = createNewDocument(
      `Unbenannt ${docCountRef.current++}`,
      tpl.width,
      tpl.height,
      tpl.bg
    );
    setDocuments((prev) => [...prev, newDoc]);
    setActiveDocId(newDoc.id);
  }, []);

  // Track window blur so returning from Windows Explorer / Browser prioritizes OS clipboard
  useEffect(() => {
    const onBlur = () => setPreferInternalClipboard(false);
    window.addEventListener('blur', onBlur);
    return () => window.removeEventListener('blur', onBlur);
  }, []);

  // Native Paste Listener (handles Explorer file copies, screenshots, and browser images)
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      if (newDocOpen) return;
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isInput) return;

      const blob = dataTransferToImageBlob(e.clipboardData);
      if (blob && !preferInternalClipboard) {
        e.preventDefault();
        try {
          const canvas = await blobToCanvas(blob);
          pasteCanvasAsFloatingSelection(canvas, null);
          return;
        } catch {
          // Fall through to handlePaste
        }
      }

      e.preventDefault();
      handlePaste();
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [newDocOpen, preferInternalClipboard, pasteCanvasAsFloatingSelection, handlePaste]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput =
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable;

      if (e.key === 'F2' && !isInput) {
        e.preventDefault();
        setSidebarOpen(true);
        setRenamingDocId(activeDoc.id);
        return;
      }

      if (isInput) return;

      if (e.ctrlKey || e.metaKey) {
        const k = e.key.toLowerCase();
        if (k === 'z' && e.shiftKey) {
          e.preventDefault();
          handleRedo();
        } else if (k === 'z') {
          e.preventDefault();
          handleUndo();
        } else if (k === 'y') {
          e.preventDefault();
          handleRedo();
        } else if (k === 'c') {
          e.preventDefault();
          handleCopy();
        } else if (k === 'x') {
          e.preventDefault();
          handleCut();
        } else if (k === 'v') {
          // Let native 'paste' event fire so e.clipboardData (Explorer files / bitmaps) is available!
          return;
        } else if (k === 'a') {
          e.preventDefault();
          handleSelectAll();
        } else if (k === 'd') {
          e.preventDefault();
          handleDeselect();
        } else if (k === 's') {
          e.preventDefault();
          setExportOpen(true);
        } else if (k === 'o') {
          e.preventDefault();
          handleOpenFile(false);
        } else if (k === 'n') {
          e.preventDefault();
          setNewDocOpen(true);
        }
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (activeDoc.selection) {
          e.preventDefault();
          handleDeleteSelection();
        }
        return;
      }

      if (e.key === 'Enter') {
        if (pendingTransform) commitTransform();
        if (pending3D) commit3D();
        return;
      }

      if (e.key === 'Escape') {
        if (pendingTransform) cancelTransform();
        if (pending3D) reset3D();
        return;
      }

      const lower = e.key.toLowerCase();
      if (lower === 'x') {
        setPrimaryColor(secondaryColor);
        setSecondaryColor(primaryColor);
        return;
      }
      if (lower === 'd') {
        setPrimaryColor('#000000');
        setSecondaryColor('#FFFFFF');
        return;
      }

      const matchTool = TOOLS_CATALOG.find((t) => t.shortcut.toLowerCase() === lower);
      if (matchTool) {
        handleSelectTool(matchTool.id);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeDoc.id,
    activeDoc.selection,
    handleUndo,
    handleRedo,
    handleCopy,
    handleCut,
    handlePaste,
    handleSelectAll,
    handleDeselect,
    handleOpenFile,
    handleNewFromTemplate,
    handleDeleteSelection,
    pendingTransform,
    commitTransform,
    cancelTransform,
    pending3D,
    commit3D,
    reset3D,
    primaryColor,
    secondaryColor,
    handleSelectTool,
  ]);

  // Context-sensitive Radial Ring Menu items per active tool
  const radialItems: RadialMenuItem[] = useMemo(() => {
    const swapColorsItem: RadialMenuItem = {
      id: 'swap',
      label: 'Farben tausch',
      icon: RADIAL_ICONS.ArrowLeftRight,
      onSelect: () => {
        setPrimaryColor(secondaryColor);
        setSecondaryColor(primaryColor);
      },
    };

    switch (activeTool) {
      case 'draw':
      case 'eraser':
      case 'blur':
      case 'recolor':
        return [
          {
            id: 'size-up',
            label: 'Größe +',
            icon: RADIAL_ICONS.Plus,
            onSelect: () =>
              setToolSettings((s) => ({
                ...s,
                brushSize: Math.min(5000, s.brushSize + (s.brushSize >= 150 ? 25 : 8)),
              })),
          },
          {
            id: 'size-down',
            label: 'Größe -',
            icon: RADIAL_ICONS.Minus,
            onSelect: () =>
              setToolSettings((s) => ({
                ...s,
                brushSize: Math.max(1, s.brushSize - (s.brushSize > 150 ? 25 : 8)),
              })),
          },
          {
            id: 'pixel-toggle',
            label: toolSettings.brushMode === 'pixel' ? 'Geblurrt' : 'Pixelgenau',
            icon: RADIAL_ICONS.Square,
            onSelect: () =>
              setToolSettings((s) => ({
                ...s,
                brushMode: s.brushMode === 'pixel' ? 'blurred' : 'pixel',
              })),
          },
          {
            id: 'hardness',
            label: toolSettings.brushHardness > 50 ? 'Weich (20%)' : 'Hart (100%)',
            icon: RADIAL_ICONS.Circle,
            onSelect: () =>
              setToolSettings((s) => ({
                ...s,
                brushHardness: s.brushHardness > 50 ? 20 : 100,
              })),
          },
          {
            id: 'picker',
            label: 'Pipette',
            icon: RADIAL_ICONS.Pipette,
            onSelect: () => handleSelectTool('picker'),
          },
          swapColorsItem,
        ];

      case 'select':
      case 'wand':
        return [
          {
            id: 'box',
            label: 'Box Select',
            icon: RADIAL_ICONS.Square,
            onSelect: () => {
              handleSelectTool('select');
              setToolSettings((s) => ({ ...s, selectMode: 'box' }));
            },
          },
          {
            id: 'sphere',
            label: 'Sphere Select',
            icon: RADIAL_ICONS.Circle,
            onSelect: () => {
              handleSelectTool('select');
              setToolSettings((s) => ({ ...s, selectMode: 'sphere' }));
            },
          },
          {
            id: 'custom',
            label: 'Custom Lasso',
            icon: RADIAL_ICONS.Lasso,
            onSelect: () => {
              handleSelectTool('select');
              setToolSettings((s) => ({ ...s, selectMode: 'custom' }));
            },
          },
          {
            id: 'copy',
            label: 'Kopieren',
            icon: RADIAL_ICONS.Copy,
            onSelect: handleCopy,
          },
          {
            id: 'crop',
            label: 'Zuschneiden',
            icon: RADIAL_ICONS.Scissors,
            onSelect: handleCropToSelection,
          },
          {
            id: 'deselect',
            label: 'Aufheben',
            icon: RADIAL_ICONS.X,
            onSelect: handleDeselect,
          },
        ];

      case 'move':
        return [
          {
            id: 'flip-h',
            label: 'Spiegeln H',
            icon: RADIAL_ICONS.FlipHorizontal,
            onSelect: () =>
              pendingTransform
                ? setPendingTransform((p) => (p ? { ...p, flipX: !p.flipX } : p))
                : handleImageTransform('flip-h'),
          },
          {
            id: 'flip-v',
            label: 'Spiegeln V',
            icon: RADIAL_ICONS.FlipVertical,
            onSelect: () =>
              pendingTransform
                ? setPendingTransform((p) => (p ? { ...p, flipY: !p.flipY } : p))
                : handleImageTransform('flip-v'),
          },
          {
            id: 'rot-90',
            label: '+90° Drehen',
            icon: RADIAL_ICONS.RotateCw,
            onSelect: () =>
              pendingTransform
                ? setPendingTransform((p) => (p ? { ...p, angle: p.angle + Math.PI / 2 } : p))
                : handleImageTransform('rot-90'),
          },
          {
            id: 'commit',
            label: 'Anwenden',
            icon: RADIAL_ICONS.Check,
            onSelect: commitTransform,
          },
          {
            id: 'cancel',
            label: 'Verwerfen',
            icon: RADIAL_ICONS.RotateCcw,
            onSelect: cancelTransform,
          },
          {
            id: '3d',
            label: '3D Verformen',
            icon: RADIAL_ICONS.Box,
            onSelect: () => handleSelectTool('perspective3d'),
          },
        ];

      case 'fill':
        return [
          {
            id: 'contiguous',
            label: 'Toleranz-Bereich',
            icon: RADIAL_ICONS.PaintBucket,
            onSelect: () => setToolSettings((s) => ({ ...s, fillScope: 'contiguous' })),
          },
          {
            id: 'global',
            label: 'Überall (Global)',
            icon: RADIAL_ICONS.Sparkles,
            onSelect: () => setToolSettings((s) => ({ ...s, fillScope: 'global' })),
          },
          {
            id: 'grad',
            label: toolSettings.fillGradient ? 'Volltonfarbe' : 'Verlauf-Füllung',
            icon: RADIAL_ICONS.ArrowLeftRight,
            onSelect: () => setToolSettings((s) => ({ ...s, fillGradient: !s.fillGradient })),
          },
          {
            id: 'tol-up',
            label: 'Toleranz +15',
            icon: RADIAL_ICONS.Plus,
            onSelect: () =>
              setToolSettings((s) => ({ ...s, fillTolerance: Math.min(255, s.fillTolerance + 15) })),
          },
          {
            id: 'tol-down',
            label: 'Toleranz -15',
            icon: RADIAL_ICONS.Minus,
            onSelect: () =>
              setToolSettings((s) => ({ ...s, fillTolerance: Math.max(0, s.fillTolerance - 15) })),
          },
          swapColorsItem,
        ];

      case 'perspective3d':
      case 'stick3d':
        return [
          {
            id: 'apply-3d',
            label: '3D Anwenden',
            icon: RADIAL_ICONS.Check,
            onSelect: commit3D,
          },
          {
            id: 'reset-3d',
            label: 'Zurücksetzen',
            icon: RADIAL_ICONS.RotateCcw,
            onSelect: reset3D,
          },
          {
            id: 'switch-stick',
            label: activeTool === 'perspective3d' ? '3D Ankleben' : '3D Verformen',
            icon: RADIAL_ICONS.Box,
            onSelect: () =>
              handleSelectTool(activeTool === 'perspective3d' ? 'stick3d' : 'perspective3d'),
          },
          {
            id: 'undo',
            label: 'Rückgängig',
            icon: RADIAL_ICONS.RotateCcw,
            onSelect: handleUndo,
          },
          swapColorsItem,
        ];

      default:
        return [
          { id: 'undo', label: 'Rückgängig', icon: RADIAL_ICONS.RotateCcw, onSelect: handleUndo },
          { id: 'redo', label: 'Wiederholen', icon: RADIAL_ICONS.RotateCw, onSelect: handleRedo },
          { id: 'copy', label: 'Kopieren', icon: RADIAL_ICONS.Copy, onSelect: handleCopy },
          {
            id: 'outline',
            label: 'Outline-Tool',
            icon: RADIAL_ICONS.Sparkles,
            onSelect: () => setFilterKind('outline'),
          },
          {
            id: 'shadow',
            label: 'Schlagschatten',
            icon: RADIAL_ICONS.Box,
            onSelect: () => setFilterKind('drop-shadow'),
          },
          swapColorsItem,
        ];
    }
  }, [
    activeTool,
    primaryColor,
    secondaryColor,
    toolSettings,
    pendingTransform,
    handleSelectTool,
    handleCopy,
    handleCropToSelection,
    handleDeselect,
    handleImageTransform,
    commitTransform,
    cancelTransform,
    commit3D,
    reset3D,
    handleUndo,
    handleRedo,
  ]);

  const activeToolMeta = TOOLS_CATALOG.find((t) => t.id === activeTool);

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden">
      {/* Ambient Color / Gradient Blur Layer behind translucent panels (canvas surround stays solid) */}
      {appearance.enableBgBlur && (
        <div
          className="pointer-events-none absolute inset-0 z-0 opacity-50 blur-2xl transition-all duration-500"
          style={{
            background:
              appearance.accentStyle === 'gradient'
                ? `linear-gradient(${appearance.accentAngle}deg, ${appearance.accentColor1}66 0%, ${appearance.accentColor2}66 100%), radial-gradient(circle at 14% 16%, ${appearance.accentColor1}88, transparent 48%), radial-gradient(circle at 86% 84%, ${appearance.accentColor2}88, transparent 52%)`
                : `radial-gradient(circle at 18% 12%, ${appearance.accentColor1}77, transparent 52%), radial-gradient(circle at 82% 85%, ${appearance.accentColor1}55, transparent 55%)`,
          }}
        />
      )}

      <div className="relative z-10 flex h-full w-full flex-col overflow-hidden">
        {/* Frameless Discord-Style + Paint.NET Titlebar */}
        <TitleBar
          appearance={appearance}
          sidebarOpen={sidebarOpen}
          onToggleSidebar={() => setSidebarOpen((o) => !o)}
          activeDocName={activeDoc.name}
          activeLayerName={activeLayer?.name || 'Ebene'}
          appearanceOpen={appearanceOpen}
          onToggleAppearance={() => setAppearanceOpen((o) => !o)}
          showToolsPanel={showToolsPanel}
          showColorsPanel={showColorsPanel}
          showLayersPanel={showLayersPanel}
          showHistoryPanel={showHistoryPanel}
          onTogglePanel={(p) => {
            if (p === 'tools') setShowToolsPanel((v) => !v);
            if (p === 'colors') setShowColorsPanel((v) => !v);
            if (p === 'layers') setShowLayersPanel((v) => !v);
            if (p === 'history') setShowHistoryPanel((v) => !v);
          }}
          canUndo={activeDoc.historyIndex > 0}
          canRedo={activeDoc.historyIndex < activeDoc.history.length - 1}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onNewDoc={() => setNewDocOpen(true)}
          onOpenFile={() => handleOpenFile(false)}
          onImportAsLayer={() => handleOpenFile(true)}
          onOpenExport={() => setExportOpen(true)}
          onCopy={handleCopy}
          onCut={handleCut}
          onPaste={handlePaste}
          onSelectAll={handleSelectAll}
          onDeselect={handleDeselect}
          onCropToSelection={handleCropToSelection}
          onImageTransform={handleImageTransform}
          onQuickAdjustment={handleQuickAdjustment}
          onOpenFilter={(kind) => setFilterKind(kind)}
        />

        {/* Tool Options Ribbon */}
        <ToolOptionsBar
          activeTool={activeTool}
          settings={toolSettings}
          onChange={setToolSettings}
          hasSelection={Boolean(activeDoc.selection)}
          onDeselect={handleDeselect}
          onInvertSelection={handleInvertSelection}
          onCropToSelection={handleCropToSelection}
          hasPendingTransform={Boolean(pendingTransform)}
          onCommitTransform={commitTransform}
          onCancelTransform={cancelTransform}
          onTransformOp={(op) => {
            if (op === 'center') {
              if (pendingTransform) {
                setPendingTransform((p) =>
                  p
                    ? {
                        ...p,
                        x: Math.round((activeDoc.width - p.width) / 2),
                        y: Math.round((activeDoc.height - p.height) / 2),
                      }
                    : p
                );
              }
            } else if (op === 'flip-h') {
              if (pendingTransform) {
                setPendingTransform((p) => (p ? { ...p, flipX: !p.flipX } : p));
              } else {
                handleImageTransform('flip-h');
              }
            } else if (op === 'flip-v') {
              if (pendingTransform) {
                setPendingTransform((p) => (p ? { ...p, flipY: !p.flipY } : p));
              } else {
                handleImageTransform('flip-v');
              }
            } else if (op === 'rot-90') {
              if (pendingTransform) {
                setPendingTransform((p) => (p ? { ...p, angle: p.angle + Math.PI / 2 } : p));
              } else {
                handleImageTransform('rot-90');
              }
            }
          }}
          hasPending3D={Boolean(pending3D)}
          onCommit3D={commit3D}
          onReset3D={reset3D}
          hasClipboardImage={Boolean(clipboardCanvas)}
          onStickClipboardToSelection={() => {
            if (!clipboardCanvas || !activeLayer) return;
            const b = activeDoc.selection?.bounds || {
              x: Math.round(activeDoc.width * 0.15),
              y: Math.round(activeDoc.height * 0.15),
              width: Math.round(activeDoc.width * 0.7),
              height: Math.round(activeDoc.height * 0.7),
            };
            const quad: [Point2D, Point2D, Point2D, Point2D] = [
              { x: b.x, y: b.y },
              { x: b.x + b.width, y: b.y },
              { x: b.x + b.width, y: b.y + b.height },
              { x: b.x, y: b.y + b.height },
            ];
            const src = cloneCanvas(clipboardCanvas);
            const srcRect = { x: 0, y: 0, width: src.width, height: src.height };
            const preview = warpCanvasPerspective(
              src,
              activeDoc.width,
              activeDoc.height,
              quad,
              srcRect,
              activeDoc.selection
            );
            setPending3D({
              mode: 'stick3d',
              sourceCanvas: src,
              baseLayerCanvas: cloneCanvas(activeLayer.canvas),
              srcRect,
              quad,
              previewCanvas: preview,
            });
          }}
        />

        {/* Main Workspace */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <LeftSidebar
            open={sidebarOpen}
            documents={documents}
            activeDocId={activeDoc.id}
            renamingDocId={renamingDocId}
            onStartRename={(id) => setRenamingDocId(id)}
            onCommitRename={(id, nextName) => {
              setDocuments((prev) =>
                prev.map((d) => (d.id === id ? { ...d, name: nextName.trim() || d.name } : d))
              );
              setRenamingDocId(null);
            }}
            onCancelRename={() => setRenamingDocId(null)}
            onSelectDoc={(id) => {
              if (pendingTransform) commitTransform();
              setPending3D(null);
              setActiveDocId(id);
            }}
            onCloseDoc={(id) => {
              setDocuments((prev) => {
                if (prev.length <= 1) return prev;
                const filtered = prev.filter((d) => d.id !== id);
                if (id === activeDoc.id) setActiveDocId(filtered[0].id);
                return filtered;
              });
            }}
            onOpenNewDialog={() => setNewDocOpen(true)}
            onNewFromTemplate={handleNewFromTemplate}
            onOpenFile={() => handleOpenFile(false)}
            onImportAsLayer={() => handleOpenFile(true)}
            onOpenExport={() => setExportOpen(true)}
            compact={appearance.compactMode}
          />

          <ToolBar
            visible={showToolsPanel}
            activeTool={activeTool}
            onSelectTool={handleSelectTool}
            compact={appearance.compactMode}
          />

          {/* Canvas Workspace & Paint.NET-style Document Tabs Bar */}
          <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* Paint.NET Style Top Document Tabs Strip */}
            <div
              className="qd-panel-surface flex items-center gap-1 overflow-x-auto px-2 py-1 text-xs"
              style={{ borderBottom: '1px solid var(--qd-border-subtle)' }}
            >
              {documents.map((doc) => {
                const isActive = doc.id === activeDoc.id;
                return (
                  <div
                    key={doc.id}
                    onClick={() => {
                      if (pendingTransform) commitTransform();
                      setPending3D(null);
                      setActiveDocId(doc.id);
                    }}
                    title={`${doc.name} (${doc.width} × ${doc.height})`}
                    className={`group flex items-center gap-1.5 px-2.5 py-1 cursor-pointer transition-colors max-w-[220px] select-none ${
                      isActive
                        ? 'font-medium shadow-xs'
                        : 'hover:bg-black/5 dark:hover:bg-white/5 opacity-80 hover:opacity-100'
                    }`}
                    style={{
                      backgroundColor: isActive ? 'var(--qd-bg-surface-active)' : 'transparent',
                      color: isActive ? 'var(--qd-text-primary)' : 'var(--qd-text-secondary)',
                      border: isActive ? '1px solid var(--qd-border-color)' : '1px solid transparent',
                      borderRadius: 'var(--qd-radius-sm)',
                    }}
                  >
                    <FileImage
                      className="h-3.5 w-3.5 shrink-0"
                      style={{
                        color: isActive ? 'var(--qd-accent-primary)' : 'var(--qd-text-muted)',
                      }}
                    />
                    <span className="truncate text-xs">
                      {doc.name}
                      {doc.dirty ? ' *' : ''}
                    </span>
                    {documents.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setDocuments((prev) => {
                            if (prev.length <= 1) return prev;
                            const filtered = prev.filter((d) => d.id !== doc.id);
                            if (doc.id === activeDoc.id) setActiveDocId(filtered[0].id);
                            return filtered;
                          });
                        }}
                        className="rounded p-0.5 opacity-0 transition-opacity hover:bg-black/10 group-hover:opacity-100 dark:hover:bg-white/10"
                        title="Tab schließen"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })}
              <button
                onClick={() => setNewDocOpen(true)}
                title="Neues Dokument erstellen (Strg+N)"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                style={{ color: 'var(--qd-text-muted)' }}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <CanvasViewport
              doc={activeDoc}
              activeTool={activeTool}
              toolSettings={toolSettings}
              primaryColor={primaryColor}
              secondaryColor={secondaryColor}
              renderVersion={renderVersion}
              clipboardCanvas={clipboardCanvas}
              pendingTransform={pendingTransform}
              onSetPendingTransform={setPendingTransform}
              pending3D={pending3D}
              onSetPending3D={setPending3D}
              onLayerMutated={pushHistoryAndBump}
              onSelectionChange={(sel: SelectionState | null) =>
                updateActiveDoc((doc) => ({ ...doc, selection: sel }))
              }
              onPickColor={(hex, slot) => {
                if (slot === 'primary') setPrimaryColor(hex);
                else setSecondaryColor(hex);
              }}
              onZoomPanChange={(zoom, panX, panY) =>
                updateActiveDoc((doc) => ({ ...doc, zoom, panX, panY }))
              }
              onCursorMove={setCursorPos}
              onOpenRadialMenu={(x, y) => setRadialMenu({ open: true, x, y })}
            />
          </div>

          <RightDock
            showColors={showColorsPanel}
            showLayers={showLayersPanel}
            showHistory={showHistoryPanel}
            primaryColor={primaryColor}
            secondaryColor={secondaryColor}
            activeColorSlot={activeColorSlot}
            onSelectColorSlot={setActiveColorSlot}
            onChangeActiveColor={(hex) => {
              if (activeColorSlot === 'primary') setPrimaryColor(hex);
              else setSecondaryColor(hex);
            }}
            onSwapColors={() => {
              setPrimaryColor(secondaryColor);
              setSecondaryColor(primaryColor);
            }}
            onResetColors={() => {
              setPrimaryColor('#000000');
              setSecondaryColor('#FFFFFF');
            }}
            layers={activeDoc.layers}
            activeLayerId={activeDoc.activeLayerId}
            onSelectLayer={(id) => updateActiveDoc((doc) => ({ ...doc, activeLayerId: id }))}
            onAddLayer={() => {
              const nl: LayerItem = {
                id: uid('layer'),
                name: `Ebene ${activeDoc.layers.length + 1}`,
                visible: true,
                opacity: 100,
                blendMode: 'source-over',
                canvas: createCanvas(activeDoc.width, activeDoc.height),
              };
              const nextLayers = [...activeDoc.layers, nl];
              const snap = createSnapshot(
                'Ebene hinzugefügt',
                activeDoc.width,
                activeDoc.height,
                nextLayers,
                nl.id
              );
              updateActiveDoc((doc) => ({
                ...doc,
                layers: nextLayers,
                activeLayerId: nl.id,
                history: [...doc.history.slice(0, doc.historyIndex + 1), snap].slice(-35),
                historyIndex: Math.min(34, doc.historyIndex + 1),
                dirty: true,
              }));
              setRenderVersion((v) => v + 1);
            }}
            onDuplicateLayer={(id) => {
              const idx = activeDoc.layers.findIndex((l) => l.id === id);
              if (idx < 0) return;
              const src = activeDoc.layers[idx];
              const copy: LayerItem = {
                ...src,
                id: uid('layer'),
                name: `${src.name} Kopie`,
                canvas: cloneCanvas(src.canvas),
              };
              const nextLayers = [...activeDoc.layers];
              nextLayers.splice(idx + 1, 0, copy);
              const snap = createSnapshot(
                'Ebene dupliziert',
                activeDoc.width,
                activeDoc.height,
                nextLayers,
                copy.id
              );
              updateActiveDoc((doc) => ({
                ...doc,
                layers: nextLayers,
                activeLayerId: copy.id,
                history: [...doc.history.slice(0, doc.historyIndex + 1), snap].slice(-35),
                historyIndex: Math.min(34, doc.historyIndex + 1),
                dirty: true,
              }));
              setRenderVersion((v) => v + 1);
            }}
            onDeleteLayer={(id) => {
              if (activeDoc.layers.length <= 1) return;
              const nextLayers = activeDoc.layers.filter((l) => l.id !== id);
              const nextActive = nextLayers[nextLayers.length - 1].id;
              const snap = createSnapshot(
                'Ebene gelöscht',
                activeDoc.width,
                activeDoc.height,
                nextLayers,
                nextActive
              );
              updateActiveDoc((doc) => ({
                ...doc,
                layers: nextLayers,
                activeLayerId: nextActive,
                history: [...doc.history.slice(0, doc.historyIndex + 1), snap].slice(-35),
                historyIndex: Math.min(34, doc.historyIndex + 1),
                dirty: true,
              }));
              setRenderVersion((v) => v + 1);
            }}
            onMergeDown={(id) => {
              const idx = activeDoc.layers.findIndex((l) => l.id === id);
              if (idx <= 0) return;
              const top = activeDoc.layers[idx];
              const bottom = activeDoc.layers[idx - 1];
              const mergedCanvas = cloneCanvas(bottom.canvas);
              const mCtx = mergedCanvas.getContext('2d')!;
              mCtx.save();
              mCtx.globalAlpha = top.opacity / 100;
              mCtx.globalCompositeOperation = top.blendMode;
              mCtx.drawImage(top.canvas, 0, 0);
              mCtx.restore();

              const nextLayers = activeDoc.layers
                .map((l, i) => (i === idx - 1 ? { ...l, canvas: mergedCanvas } : l))
                .filter((_, i) => i !== idx);
              const snap = createSnapshot(
                'Ebenen zusammengeführt',
                activeDoc.width,
                activeDoc.height,
                nextLayers,
                bottom.id
              );
              updateActiveDoc((doc) => ({
                ...doc,
                layers: nextLayers,
                activeLayerId: bottom.id,
                history: [...doc.history.slice(0, doc.historyIndex + 1), snap].slice(-35),
                historyIndex: Math.min(34, doc.historyIndex + 1),
                dirty: true,
              }));
              setRenderVersion((v) => v + 1);
            }}
            onMoveLayer={(id, dir) => {
              const idx = activeDoc.layers.findIndex((l) => l.id === id);
              const targetIdx = dir === 'up' ? idx + 1 : idx - 1;
              if (idx < 0 || targetIdx < 0 || targetIdx >= activeDoc.layers.length) return;
              const nextLayers = [...activeDoc.layers];
              [nextLayers[idx], nextLayers[targetIdx]] = [nextLayers[targetIdx], nextLayers[idx]];
              updateActiveDoc((doc) => ({ ...doc, layers: nextLayers }));
              setRenderVersion((v) => v + 1);
            }}
            onToggleLayerVis={(id) => {
              updateActiveDoc((doc) => ({
                ...doc,
                layers: doc.layers.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)),
              }));
              setRenderVersion((v) => v + 1);
            }}
            onLayerOpacityChange={(id, opacity) => {
              updateActiveDoc((doc) => ({
                ...doc,
                layers: doc.layers.map((l) => (l.id === id ? { ...l, opacity } : l)),
              }));
              setRenderVersion((v) => v + 1);
            }}
            onLayerBlendChange={(id, blendMode) => {
              updateActiveDoc((doc) => ({
                ...doc,
                layers: doc.layers.map((l) => (l.id === id ? { ...l, blendMode } : l)),
              }));
              setRenderVersion((v) => v + 1);
            }}
            onRenameLayer={(id, name) => {
              updateActiveDoc((doc) => ({
                ...doc,
                layers: doc.layers.map((l) => (l.id === id ? { ...l, name } : l)),
              }));
            }}
            history={activeDoc.history}
            historyIndex={activeDoc.historyIndex}
            onJumpHistory={restoreHistoryAt}
            onUndo={handleUndo}
            onRedo={handleRedo}
            compact={appearance.compactMode}
            renderVersion={renderVersion}
          />
        </div>

        {/* Optional Bottom StatusBar */}
        {appearance.showStatusBar && (
          <StatusBar
            cursorPos={cursorPos}
            docWidth={activeDoc.width}
            docHeight={activeDoc.height}
            selection={activeDoc.selection}
            zoom={activeDoc.zoom}
            layerCount={activeDoc.layers.length}
            historyCount={activeDoc.history.length}
            activeToolHint={`${activeToolMeta?.name}: ${activeToolMeta?.description} · Mittlere Maustaste: Bewegen · Mausrad: Zoom · Strg+Mausrad: Scrollen · Rechtsklick: Ring-Menü`}
            onZoomChange={(zoom) => updateActiveDoc((doc) => ({ ...doc, zoom }))}
            onFitView={() =>
              updateActiveDoc((doc) => ({
                ...doc,
                zoom: Math.min(1.5, 720 / Math.max(doc.width, doc.height)),
                panX: 0,
                panY: 0,
              }))
            }
          />
        )}
      </div>

      {/* Appearance & Configuration Studio Popover */}
      <AppearancePopover
        open={appearanceOpen}
        onClose={() => setAppearanceOpen(false)}
        settings={appearance}
        onChange={setAppearance}
      />

      {/* Right-Click Tool Radial Ring Menu */}
      <RadialMenu
        open={radialMenu.open}
        x={radialMenu.x}
        y={radialMenu.y}
        activeTool={activeTool}
        items={radialItems}
        onClose={() => setRadialMenu((r) => ({ ...r, open: false }))}
      />

      {/* Live Preview Filter / Adjustment / Resize Dialog */}
      <FilterDialog
        kind={filterKind}
        sourceCanvas={activeLayer?.canvas || null}
        selection={activeDoc.selection}
        docWidth={activeDoc.width}
        docHeight={activeDoc.height}
        primaryColor={primaryColor}
        onClose={() => setFilterKind(null)}
        onApplyImageData={(label, result) => {
          if (!activeLayer) return;
          activeLayer.canvas.getContext('2d')!.putImageData(result, 0, 0);
          pushHistoryAndBump(label, true);
        }}
        onResizeDoc={(nw, nh, mode, method = 'lanczos-cas', casStrength = 65) => {
          const nextLayers = activeDoc.layers.map((l) => {
            if (mode === 'scale') {
              return {
                ...l,
                canvas: resampleCanvas(l.canvas, nw, nh, method, casStrength),
              };
            }
            const nc = createCanvas(nw, nh);
            nc.getContext('2d')!.drawImage(l.canvas, 0, 0);
            return { ...l, canvas: nc };
          });
          const snap = createSnapshot(
            mode === 'scale' ? `Bild skaliert (${method})` : 'Leinwandgröße geändert',
            nw,
            nh,
            nextLayers,
            activeDoc.activeLayerId
          );
          updateActiveDoc((doc) => ({
            ...doc,
            width: nw,
            height: nh,
            layers: nextLayers,
            selection: null,
            history: [...doc.history.slice(0, doc.historyIndex + 1), snap].slice(-35),
            historyIndex: Math.min(34, doc.historyIndex + 1),
            dirty: true,
          }));
          setRenderVersion((v) => v + 1);
        }}
      />

      {/* Export Dialog with Compression Preview & File Size Forecast */}
      <ExportDialog open={exportOpen} doc={activeDoc} onClose={() => setExportOpen(false)} />

      {/* Anime & Clean Texture Cartoonizer Studio */}
      <AnimeStylizerDialog
        open={filterKind === 'anime-stylize'}
        sourceCanvas={activeLayer?.canvas || null}
        selection={activeDoc.selection}
        docWidth={activeDoc.width}
        docHeight={activeDoc.height}
        onClose={() => setFilterKind(null)}
        onApplyImageData={(label, result) => {
          if (!activeLayer) return;
          activeLayer.canvas.getContext('2d')!.putImageData(result, 0, 0);
          pushHistoryAndBump(label, true);
        }}
      />

      {/* True Seamless Texture Editor */}
      <SeamlessEditorDialog
        open={filterKind === 'seamless-editor'}
        sourceCanvas={activeLayer?.canvas || null}
        selection={activeDoc.selection}
        docWidth={activeDoc.width}
        onClose={() => setFilterKind(null)}
        onApplyImageData={(label, result) => {
          if (!activeLayer) return;
          activeLayer.canvas.getContext('2d')!.putImageData(result, 0, 0);
          pushHistoryAndBump(label, true);
        }}
      />

      {/* New Document Popup with Auto Clipboard Dimensions */}
      <NewDocumentDialog
        open={newDocOpen}
        defaultName={`Unbenannt ${docCountRef.current}`}
        internalClipboard={clipboardCanvas}
        preferInternalClipboard={preferInternalClipboard}
        onClose={() => setNewDocOpen(false)}
        onCreate={({ name, width, height, bg, pasteCanvas }) => {
          docCountRef.current++;
          const newDoc = createNewDocument(name, width, height, bg);
          if (pasteCanvas) {
            const targetLayer = newDoc.layers[newDoc.layers.length - 1];
            targetLayer.canvas.getContext('2d')!.drawImage(pasteCanvas, 0, 0);
            const snap = createSnapshot(
              'Neu mit Zwischenablage',
              width,
              height,
              newDoc.layers,
              targetLayer.id
            );
            newDoc.history = [snap];
          }
          setDocuments((prev) => [...prev, newDoc]);
          setActiveDocId(newDoc.id);
        }}
      />
    </div>
  );
}
