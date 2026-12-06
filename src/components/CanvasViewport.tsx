import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import {
  DocumentTab,
  Point2D,
  SelectionState,
  ToolId,
  ToolSettings,
} from '../types/editor';
import { clamp, rgbToHex } from '../utils/color';
import {
  applyBlurBrushPoint,
  applyRecolorBrushPoint,
  clearSelectionFromCanvas,
  cloneCanvas,
  combineSelections,
  createCanvas,
  drawWithSelection,
  extractSelectionFromCanvas,
  floodFillCanvas,
  magicWandSelect,
  rasterizePolygonSelection,
  SelectionCombineMode,
  strokeBrushSegment,
  warpCanvasPerspective,
} from '../utils/imageProcessing';

export interface PendingTransformState {
  sourceCanvas: HTMLCanvasElement;
  baseLayerCleared: HTMLCanvasElement;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number; // radians
  flipX: boolean;
  flipY: boolean;
}

export interface Pending3DState {
  mode: 'perspective3d' | 'stick3d';
  sourceCanvas: HTMLCanvasElement;
  baseLayerCanvas: HTMLCanvasElement;
  srcRect: { x: number; y: number; width: number; height: number };
  quad: [Point2D, Point2D, Point2D, Point2D]; // TL, TR, BR, BL
  previewCanvas: HTMLCanvasElement;
}

interface CanvasViewportProps {
  doc: DocumentTab;
  activeTool: ToolId;
  toolSettings: ToolSettings;
  primaryColor: string;
  secondaryColor: string;
  renderVersion: number;
  clipboardCanvas: HTMLCanvasElement | null;
  pendingTransform: PendingTransformState | null;
  onSetPendingTransform: React.Dispatch<React.SetStateAction<PendingTransformState | null>>;
  pending3D: Pending3DState | null;
  onSetPending3D: React.Dispatch<React.SetStateAction<Pending3DState | null>>;
  onLayerMutated: (label?: string, commitHistory?: boolean) => void;
  onSelectionChange: (sel: SelectionState | null) => void;
  onPickColor: (hex: string, slot: 'primary' | 'secondary') => void;
  onZoomPanChange: (zoom: number, panX: number, panY: number) => void;
  onCursorMove: (pt: Point2D | null) => void;
  onOpenRadialMenu: (clientX: number, clientY: number) => void;
}

export const CanvasViewport: React.FC<CanvasViewportProps> = ({
  doc,
  activeTool,
  toolSettings,
  primaryColor,
  secondaryColor,
  renderVersion,
  clipboardCanvas,
  pendingTransform,
  onSetPendingTransform,
  pending3D,
  onSetPending3D,
  onLayerMutated,
  onSelectionChange,
  onPickColor,
  onZoomPanChange,
  onCursorMove,
  onOpenRadialMenu,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [cursorDocPos, setCursorDocPos] = useState<Point2D | null>(null);
  const isPanningRef = useRef(false);
  const panStartRef = useRef<{ x: number; y: number; panX: number; panY: number }>({
    x: 0,
    y: 0,
    panX: 0,
    panY: 0,
  });

  // Stroke / Draw states
  const isDrawingRef = useRef(false);
  const lastStrokePtRef = useRef<Point2D | null>(null);
  const recolorTargetRef = useRef<string>(secondaryColor);

  // Selection draft
  const [selectDraft, setSelectDraft] = useState<{
    start: Point2D;
    current: Point2D;
    points: Point2D[];
    mode: SelectionCombineMode;
  } | null>(null);

  // Line / Shape draft
  const [shapeDraft, setShapeDraft] = useState<{
    start: Point2D;
    end: Point2D;
  } | null>(null);

  // Move/Scale interaction
  const transformDragRef = useRef<{
    handle: 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'rotate';
    startDoc: Point2D;
    orig: PendingTransformState;
  } | null>(null);

  // 3D corner drag
  const corner3DDragRef = useRef<number | null>(null);

  // Text editor overlay
  const [textInputState, setTextInputState] = useState<{
    x: number;
    y: number;
    value: string;
  } | null>(null);

  const activeLayer = doc.layers.find((l) => l.id === doc.activeLayerId) || doc.layers[0];

  const screenToDoc = useCallback(
    (clientX: number, clientY: number): Point2D => {
      const container = containerRef.current;
      if (!container) return { x: 0, y: 0 };
      const rect = container.getBoundingClientRect();
      const cx = rect.width / 2 + doc.panX;
      const cy = rect.height / 2 + doc.panY;
      const docLeft = cx - (doc.width * doc.zoom) / 2;
      const docTop = cy - (doc.height * doc.zoom) / 2;
      return {
        x: (clientX - rect.left - docLeft) / doc.zoom,
        y: (clientY - rect.top - docTop) / doc.zoom,
      };
    },
    [doc.panX, doc.panY, doc.width, doc.height, doc.zoom]
  );

  // Composite all layers + live previews onto displayCanvas
  useEffect(() => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    canvas.width = doc.width;
    canvas.height = doc.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, doc.width, doc.height);

    for (const layer of doc.layers) {
      if (!layer.visible) continue;
      ctx.save();
      ctx.globalAlpha = layer.opacity / 100;
      ctx.globalCompositeOperation = layer.blendMode;

      if (layer.id === activeLayer?.id && pendingTransform) {
        ctx.drawImage(pendingTransform.baseLayerCleared, 0, 0);
        ctx.save();
        const cx = pendingTransform.x + pendingTransform.width / 2;
        const cy = pendingTransform.y + pendingTransform.height / 2;
        ctx.translate(cx, cy);
        ctx.rotate(pendingTransform.angle);
        ctx.scale(pendingTransform.flipX ? -1 : 1, pendingTransform.flipY ? -1 : 1);
        ctx.drawImage(
          pendingTransform.sourceCanvas,
          -pendingTransform.width / 2,
          -pendingTransform.height / 2,
          pendingTransform.width,
          pendingTransform.height
        );
        ctx.restore();
      } else if (layer.id === activeLayer?.id && pending3D) {
        ctx.drawImage(pending3D.baseLayerCanvas, 0, 0);
        ctx.drawImage(pending3D.previewCanvas, 0, 0);
      } else {
        ctx.drawImage(layer.canvas, 0, 0);
      }

      ctx.restore();
    }

    // Line / Shape live preview
    if (shapeDraft) {
      ctx.save();
      drawLineOrShape(ctx, activeTool, shapeDraft.start, shapeDraft.end, toolSettings, primaryColor, secondaryColor);
      ctx.restore();
    }
  }, [
    doc.layers,
    doc.width,
    doc.height,
    activeLayer?.id,
    renderVersion,
    pendingTransform,
    pending3D,
    shapeDraft,
    activeTool,
    toolSettings,
    primaryColor,
    secondaryColor,
  ]);

  // Wheel Zoom & Ctrl+Wheel Vertical Scroll & Shift+Wheel Horizontal Scroll
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        // Vertical scroll
        onZoomPanChange(doc.zoom, doc.panX, doc.panY - e.deltaY * 0.85);
        return;
      }
      if (e.shiftKey) {
        // Horizontal scroll
        onZoomPanChange(doc.zoom, doc.panX - e.deltaY * 0.85, doc.panY);
        return;
      }

      // Zoom centered around cursor
      const rect = el.getBoundingClientRect();
      const mouseX = e.clientX - rect.left - rect.width / 2;
      const mouseY = e.clientY - rect.top - rect.height / 2;
      const zoomFactor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
      const nextZoom = clamp(doc.zoom * zoomFactor, 0.08, 16);
      const scaleChange = nextZoom / doc.zoom;
      const nextPanX = mouseX - (mouseX - doc.panX) * scaleChange;
      const nextPanY = mouseY - (mouseY - doc.panY) * scaleChange;
      onZoomPanChange(nextZoom, nextPanX, nextPanY);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [doc.zoom, doc.panX, doc.panY, onZoomPanChange]);

  // Initialize 3D Perspective or 3D Stick-to-Selection when tool activates or user starts
  const init3DSession = useCallback(
    (mode: 'perspective3d' | 'stick3d', useClipboard = false) => {
      if (!activeLayer) return;
      const w = doc.width;
      const h = doc.height;

      if (mode === 'perspective3d') {
        const bounds = doc.selection?.bounds || { x: 0, y: 0, width: w, height: h };
        const src = cloneCanvas(activeLayer.canvas);
        const base = cloneCanvas(activeLayer.canvas);
        base.getContext('2d')!.clearRect(bounds.x, bounds.y, bounds.width, bounds.height);

        const quad: [Point2D, Point2D, Point2D, Point2D] = [
          { x: bounds.x, y: bounds.y },
          { x: bounds.x + bounds.width, y: bounds.y },
          { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
          { x: bounds.x, y: bounds.y + bounds.height },
        ];
        const preview = warpCanvasPerspective(src, w, h, quad, bounds);
        onSetPending3D({
          mode,
          sourceCanvas: src,
          baseLayerCanvas: base,
          srcRect: bounds,
          quad,
          previewCanvas: preview,
        });
      } else {
        // stick3d
        const src = useClipboard && clipboardCanvas ? cloneCanvas(clipboardCanvas) : cloneCanvas(activeLayer.canvas);
        const base =
          !useClipboard || !clipboardCanvas ? createCanvas(w, h) : cloneCanvas(activeLayer.canvas);
        const targetBounds = doc.selection?.bounds || {
          x: Math.round(w * 0.15),
          y: Math.round(h * 0.15),
          width: Math.round(w * 0.7),
          height: Math.round(h * 0.7),
        };
        const quad: [Point2D, Point2D, Point2D, Point2D] = [
          { x: targetBounds.x, y: targetBounds.y },
          { x: targetBounds.x + targetBounds.width, y: targetBounds.y },
          { x: targetBounds.x + targetBounds.width, y: targetBounds.y + targetBounds.height },
          { x: targetBounds.x, y: targetBounds.y + targetBounds.height },
        ];
        const srcRect = { x: 0, y: 0, width: src.width, height: src.height };
        const preview = warpCanvasPerspective(src, w, h, quad, srcRect, doc.selection);
        onSetPending3D({
          mode,
          sourceCanvas: src,
          baseLayerCanvas: base,
          srcRect,
          quad,
          previewCanvas: preview,
        });
      }
    },
    [activeLayer, doc.width, doc.height, doc.selection, clipboardCanvas, onSetPending3D]
  );

  useEffect(() => {
    if ((activeTool === 'perspective3d' || activeTool === 'stick3d') && !pending3D) {
      init3DSession(activeTool, activeTool === 'stick3d' && Boolean(clipboardCanvas));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTool]);

  const initMoveTransform = useCallback((): PendingTransformState | null => {
    if (!activeLayer) return null;
    if (doc.selection) {
      const { canvas: src, x: bx, y: by } = extractSelectionFromCanvas(
        activeLayer.canvas,
        doc.selection,
        doc.width
      );
      const baseCleared = cloneCanvas(activeLayer.canvas);
      clearSelectionFromCanvas(baseCleared, doc.selection, doc.width);

      const state: PendingTransformState = {
        sourceCanvas: src,
        baseLayerCleared: baseCleared,
        x: bx,
        y: by,
        width: src.width,
        height: src.height,
        angle: 0,
        flipX: false,
        flipY: false,
      };
      onSetPendingTransform(state);
      return state;
    } else {
      const src = cloneCanvas(activeLayer.canvas);
      const baseCleared = createCanvas(doc.width, doc.height);
      const state: PendingTransformState = {
        sourceCanvas: src,
        baseLayerCleared: baseCleared,
        x: 0,
        y: 0,
        width: doc.width,
        height: doc.height,
        angle: 0,
        flipX: false,
        flipY: false,
      };
      onSetPendingTransform(state);
      return state;
    }
  }, [activeLayer, doc.selection, doc.width, doc.height, onSetPendingTransform]);

  const commitText = () => {
    if (!textInputState || !activeLayer) return;
    const text = textInputState.value.trim();
    if (text) {
      drawWithSelection(activeLayer.canvas, doc.selection, doc.width, (ctx) => {
        const weight = toolSettings.textBold ? 'bold' : 'normal';
        const style = toolSettings.textItalic ? 'italic' : 'normal';
        ctx.font = `${style} ${weight} ${toolSettings.textSize}px "${toolSettings.textFont}", sans-serif`;
        ctx.fillStyle = primaryColor;
        ctx.textAlign = toolSettings.textAlign;
        ctx.textBaseline = 'top';
        const lines = text.split('\n');
        lines.forEach((line, idx) => {
          ctx.fillText(line, textInputState.x, textInputState.y + idx * toolSettings.textSize * 1.25);
        });
      });
      onLayerMutated('Text hinzugefügt', true);
    }
    setTextInputState(null);
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    // Middle mouse button: Pan viewport
    if (e.button === 1) {
      e.preventDefault();
      isPanningRef.current = true;
      panStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        panX: doc.panX,
        panY: doc.panY,
      };
      return;
    }

    if (e.button !== 0) return;

    const pt = screenToDoc(e.clientX, e.clientY);
    if (!activeLayer) return;

    // 3D corner dragging is handled on handles, but clicking outside commits or starts
    if (activeTool === 'perspective3d' || activeTool === 'stick3d') {
      return;
    }

    if (activeTool === 'move') {
      let tf = pendingTransform;
      if (!tf) {
        tf = initMoveTransform();
      }
      if (tf) {
        transformDragRef.current = {
          handle: 'move',
          startDoc: pt,
          orig: { ...tf },
        };
      }
      return;
    }

    if (activeTool === 'select') {
      const mode: SelectionCombineMode =
        e.shiftKey && doc.selection
          ? 'subtract'
          : (e.ctrlKey || e.metaKey) && doc.selection
            ? 'add'
            : e.altKey && doc.selection
              ? 'intersect'
              : 'replace';
      setSelectDraft({
        start: pt,
        current: pt,
        points: [pt],
        mode,
      });
      return;
    }

    if (activeTool === 'picker') {
      const comp = displayCanvasRef.current;
      if (!comp) return;
      const ix = clamp(Math.floor(pt.x), 0, doc.width - 1);
      const iy = clamp(Math.floor(pt.y), 0, doc.height - 1);
      const px = comp.getContext('2d')!.getImageData(ix, iy, 1, 1).data;
      const hex = rgbToHex(px[0], px[1], px[2]);
      onPickColor(hex, e.altKey ? 'secondary' : 'primary');
      return;
    }

    if (activeTool === 'fill') {
      const ctx = activeLayer.canvas.getContext('2d')!;
      const globalMode = toolSettings.fillScope === 'global' || e.shiftKey;
      floodFillCanvas(
        ctx,
        pt.x,
        pt.y,
        primaryColor,
        secondaryColor,
        toolSettings.fillTolerance,
        globalMode,
        toolSettings.fillGradient,
        toolSettings.brushOpacity / 100,
        doc.selection
      );
      onLayerMutated(globalMode ? 'Globale Füllung' : 'Fülleimer', true);
      return;
    }

    if (activeTool === 'wand') {
      const contiguous = e.shiftKey ? false : toolSettings.wandContiguous;
      const sampleCanvas =
        toolSettings.wandSampleAll && displayCanvasRef.current
          ? displayCanvasRef.current
          : activeLayer.canvas;
      const rawSel = magicWandSelect(
        sampleCanvas,
        pt.x,
        pt.y,
        toolSettings.wandTolerance,
        contiguous
      );
      const wandMode: SelectionCombineMode =
        e.altKey && doc.selection
          ? 'subtract'
          : (e.ctrlKey || e.metaKey) && doc.selection
            ? 'add'
            : 'replace';
      onSelectionChange(
        combineSelections(doc.selection, rawSel, wandMode, doc.width, doc.height)
      );
      return;
    }

    if (activeTool === 'text') {
      if (textInputState) commitText();
      setTextInputState({
        x: Math.round(pt.x),
        y: Math.round(pt.y),
        value: '',
      });
      return;
    }

    if (activeTool === 'line' || activeTool === 'shapes') {
      setShapeDraft({ start: pt, end: pt });
      return;
    }

    // Brush-based tools: draw, eraser, blur, recolor
    if (activeTool === 'draw' || activeTool === 'eraser' || activeTool === 'blur' || activeTool === 'recolor') {
      isDrawingRef.current = true;
      lastStrokePtRef.current = pt;

      if (activeTool === 'recolor') {
        if (e.altKey) {
          const ix = clamp(Math.floor(pt.x), 0, doc.width - 1);
          const iy = clamp(Math.floor(pt.y), 0, doc.height - 1);
          const px = activeLayer.canvas.getContext('2d')!.getImageData(ix, iy, 1, 1).data;
          recolorTargetRef.current = rgbToHex(px[0], px[1], px[2]);
        } else {
          recolorTargetRef.current = secondaryColor;
        }
      }

      const ctx = activeLayer.canvas.getContext('2d')!;
      if (activeTool === 'draw' || activeTool === 'eraser') {
        strokeBrushSegment(ctx, pt, pt, toolSettings.brushSpacing, {
          size: toolSettings.brushSize,
          hardness: toolSettings.brushHardness,
          shape: toolSettings.brushShape,
          opacity: toolSettings.brushOpacity / 100,
          color: primaryColor,
          pixelExact: toolSettings.brushMode === 'pixel',
          erase: activeTool === 'eraser',
          selection: doc.selection,
          docWidth: doc.width,
        });
      } else if (activeTool === 'blur') {
        applyBlurBrushPoint(
          ctx,
          pt.x,
          pt.y,
          toolSettings.brushSize,
          toolSettings.blurStrength,
          doc.selection
        );
      } else if (activeTool === 'recolor') {
        applyRecolorBrushPoint(
          ctx,
          pt.x,
          pt.y,
          toolSettings.brushSize,
          recolorTargetRef.current,
          primaryColor,
          toolSettings.recolorTolerance,
          toolSettings.brushOpacity / 100,
          doc.selection
        );
      }
      onLayerMutated(undefined, false);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isPanningRef.current) {
      const dx = e.clientX - panStartRef.current.x;
      const dy = e.clientY - panStartRef.current.y;
      onZoomPanChange(doc.zoom, panStartRef.current.panX + dx, panStartRef.current.panY + dy);
      return;
    }

    const pt = screenToDoc(e.clientX, e.clientY);
    setCursorDocPos(pt);
    onCursorMove(pt);

    // 3D Corner Dragging
    if (corner3DDragRef.current !== null && pending3D) {
      const idx = corner3DDragRef.current;
      const nextQuad = [...pending3D.quad] as [Point2D, Point2D, Point2D, Point2D];
      nextQuad[idx] = { x: Math.round(pt.x), y: Math.round(pt.y) };
      const preview = warpCanvasPerspective(
        pending3D.sourceCanvas,
        doc.width,
        doc.height,
        nextQuad,
        pending3D.srcRect,
        pending3D.mode === 'stick3d' ? doc.selection : null
      );
      onSetPending3D({
        ...pending3D,
        quad: nextQuad,
        previewCanvas: preview,
      });
      return;
    }

    // Move / Scale / Rotate Dragging
    if (transformDragRef.current && pendingTransform) {
      const { handle, startDoc, orig } = transformDragRef.current;
      const dx = pt.x - startDoc.x;
      const dy = pt.y - startDoc.y;

      if (handle === 'move') {
        onSetPendingTransform({
          ...pendingTransform,
          x: Math.round(orig.x + dx),
          y: Math.round(orig.y + dy),
        });
      } else if (handle === 'rotate') {
        const cx = orig.x + orig.width / 2;
        const cy = orig.y + orig.height / 2;
        const angle = Math.atan2(pt.y - cy, pt.x - cx) + Math.PI / 2;
        onSetPendingTransform({
          ...pendingTransform,
          angle,
        });
      } else {
        let nx = orig.x;
        let ny = orig.y;
        let nw = orig.width;
        let nh = orig.height;

        if (handle.includes('e')) nw = Math.max(4, orig.width + dx);
        if (handle.includes('s')) nh = Math.max(4, orig.height + dy);
        if (handle.includes('w')) {
          nw = Math.max(4, orig.width - dx);
          nx = orig.x + (orig.width - nw);
        }
        if (handle.includes('n')) {
          nh = Math.max(4, orig.height - dy);
          ny = orig.y + (orig.height - nh);
        }

        if (e.shiftKey) {
          const aspect = orig.width / Math.max(1, orig.height);
          nh = Math.max(4, nw / aspect);
        }

        onSetPendingTransform({
          ...pendingTransform,
          x: Math.round(nx),
          y: Math.round(ny),
          width: Math.round(nw),
          height: Math.round(nh),
        });
      }
      return;
    }

    if (selectDraft) {
      setSelectDraft((prev) => {
        if (!prev) return null;
        const nextMode =
          prev.mode === 'replace' && e.shiftKey && doc.selection
            ? 'subtract'
            : prev.mode === 'replace' && (e.ctrlKey || e.metaKey) && doc.selection
              ? 'add'
              : prev.mode;
        return {
          ...prev,
          mode: nextMode,
          current: pt,
          points:
            toolSettings.selectMode === 'custom'
              ? [...prev.points, pt]
              : prev.points,
        };
      });
      return;
    }

    if (shapeDraft) {
      setShapeDraft((prev) => (prev ? { ...prev, end: pt } : null));
      return;
    }

    if (isDrawingRef.current && lastStrokePtRef.current && activeLayer) {
      const ctx = activeLayer.canvas.getContext('2d')!;
      if (activeTool === 'draw' || activeTool === 'eraser') {
        strokeBrushSegment(ctx, lastStrokePtRef.current, pt, toolSettings.brushSpacing, {
          size: toolSettings.brushSize,
          hardness: toolSettings.brushHardness,
          shape: toolSettings.brushShape,
          opacity: toolSettings.brushOpacity / 100,
          color: primaryColor,
          pixelExact: toolSettings.brushMode === 'pixel',
          erase: activeTool === 'eraser',
          selection: doc.selection,
          docWidth: doc.width,
        });
      } else if (activeTool === 'blur') {
        applyBlurBrushPoint(
          ctx,
          pt.x,
          pt.y,
          toolSettings.brushSize,
          toolSettings.blurStrength,
          doc.selection
        );
      } else if (activeTool === 'recolor') {
        applyRecolorBrushPoint(
          ctx,
          pt.x,
          pt.y,
          toolSettings.brushSize,
          recolorTargetRef.current,
          primaryColor,
          toolSettings.recolorTolerance,
          toolSettings.brushOpacity / 100,
          doc.selection
        );
      }
      lastStrokePtRef.current = pt;
      onLayerMutated(undefined, false);
    }
  };

  const handleMouseUp = () => {
    if (isPanningRef.current) {
      isPanningRef.current = false;
      return;
    }

    if (corner3DDragRef.current !== null) {
      corner3DDragRef.current = null;
      return;
    }

    if (transformDragRef.current) {
      transformDragRef.current = null;
      return;
    }

    if (selectDraft) {
      let incomingSel: SelectionState | null = null;
      if (toolSettings.selectMode === 'custom') {
        incomingSel = rasterizePolygonSelection(selectDraft.points, doc.width, doc.height);
      } else {
        const x = clamp(Math.round(Math.min(selectDraft.start.x, selectDraft.current.x)), 0, doc.width);
        const y = clamp(Math.round(Math.min(selectDraft.start.y, selectDraft.current.y)), 0, doc.height);
        const x2 = clamp(Math.round(Math.max(selectDraft.start.x, selectDraft.current.x)), 0, doc.width);
        const y2 = clamp(Math.round(Math.max(selectDraft.start.y, selectDraft.current.y)), 0, doc.height);
        const w = x2 - x;
        const h = y2 - y;
        if (w >= 2 && h >= 2) {
          incomingSel = {
            type: toolSettings.selectMode === 'sphere' ? 'sphere' : 'box',
            bounds: { x, y, width: w, height: h },
          };
        }
      }
      onSelectionChange(
        combineSelections(doc.selection, incomingSel, selectDraft.mode, doc.width, doc.height)
      );
      setSelectDraft(null);
      return;
    }

    if (shapeDraft && activeLayer) {
      drawWithSelection(activeLayer.canvas, doc.selection, doc.width, (ctx) => {
        drawLineOrShape(
          ctx,
          activeTool,
          shapeDraft.start,
          shapeDraft.end,
          toolSettings,
          primaryColor,
          secondaryColor
        );
      });
      setShapeDraft(null);
      onLayerMutated(activeTool === 'line' ? 'Linie gezeichnet' : 'Form gezeichnet', true);
      return;
    }

    if (isDrawingRef.current) {
      isDrawingRef.current = false;
      lastStrokePtRef.current = null;
      const labels: Partial<Record<ToolId, string>> = {
        draw: 'Pinselstrich',
        eraser: 'Radiert',
        blur: 'Weichgezeichnet',
        recolor: 'Neu gefärbt',
      };
      onLayerMutated(labels[activeTool] || 'Bearbeitet', true);
    }
  };

  const containerRect = containerRef.current?.getBoundingClientRect();
  const canvasScreenW = doc.width * doc.zoom;
  const canvasScreenH = doc.height * doc.zoom;

  const isBrushCursor =
    activeTool === 'draw' ||
    activeTool === 'eraser' ||
    activeTool === 'blur' ||
    activeTool === 'recolor';

  return (
    <div
      ref={containerRef}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={() => {
        setCursorDocPos(null);
        onCursorMove(null);
        if (isPanningRef.current) isPanningRef.current = false;
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onOpenRadialMenu(e.clientX, e.clientY);
      }}
      className="relative flex-1 overflow-hidden"
      style={{
        backgroundColor: 'var(--qd-bg-canvas-well)',
        cursor:
          isPanningRef.current
            ? 'grabbing'
            : isBrushCursor
              ? 'crosshair'
              : activeTool === 'move'
                ? 'move'
                : 'crosshair',
      }}
    >
      {/* Centered & Transformed Canvas Wrapper */}
      <div
        className="absolute left-1/2 top-1/2"
        style={{
          width: canvasScreenW,
          height: canvasScreenH,
          transform: `translate(calc(-50% + ${doc.panX}px), calc(-50% + ${doc.panY}px))`,
        }}
      >
        {/* Crisp Shadow & Checkerboard */}
        <div
          className="qd-checkerboard h-full w-full shadow-2xl"
          style={{
            boxShadow: '0 12px 42px rgba(0, 0, 0, 0.38)',
            outline: '1px solid var(--qd-border-color)',
          }}
        >
          <canvas
            ref={displayCanvasRef}
            className="h-full w-full"
            style={{
              imageRendering: doc.zoom >= 3 || toolSettings.brushMode === 'pixel' ? 'pixelated' : 'auto',
            }}
          />
        </div>

        {/* SVG Overlay for Selection Marching Ants & Draft Selection */}
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          viewBox={`0 0 ${doc.width} ${doc.height}`}
        >
          {doc.selection && doc.selection.type === 'box' && (
            <rect
              x={doc.selection.bounds.x}
              y={doc.selection.bounds.y}
              width={doc.selection.bounds.width}
              height={doc.selection.bounds.height}
              fill="rgba(59,130,246,0.08)"
              stroke="#ffffff"
              strokeWidth={1.5 / doc.zoom}
              strokeDasharray={`${4 / doc.zoom} ${4 / doc.zoom}`}
              className="qd-marching-ants"
            />
          )}

          {doc.selection && doc.selection.type === 'sphere' && (
            <ellipse
              cx={doc.selection.bounds.x + doc.selection.bounds.width / 2}
              cy={doc.selection.bounds.y + doc.selection.bounds.height / 2}
              rx={doc.selection.bounds.width / 2}
              ry={doc.selection.bounds.height / 2}
              fill="rgba(59,130,246,0.08)"
              stroke="#ffffff"
              strokeWidth={1.5 / doc.zoom}
              strokeDasharray={`${4 / doc.zoom} ${4 / doc.zoom}`}
              className="qd-marching-ants"
            />
          )}

          {doc.selection && doc.selection.type === 'custom' && doc.selection.polygon && (
            <polygon
              points={doc.selection.polygon.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="rgba(59,130,246,0.08)"
              stroke="#ffffff"
              strokeWidth={1.5 / doc.zoom}
              strokeDasharray={`${4 / doc.zoom} ${4 / doc.zoom}`}
              className="qd-marching-ants"
            />
          )}

          {/* Active Selection Draft (Color-coded for Subtract / Add / Intersect / Replace) */}
          {selectDraft && (() => {
            const draftFill =
              selectDraft.mode === 'subtract'
                ? 'rgba(239,68,68,0.22)'
                : selectDraft.mode === 'add'
                  ? 'rgba(34,197,94,0.18)'
                  : selectDraft.mode === 'intersect'
                    ? 'rgba(245,158,11,0.18)'
                    : 'rgba(59,130,246,0.12)';
            const draftStroke =
              selectDraft.mode === 'subtract'
                ? '#f87171'
                : selectDraft.mode === 'add'
                  ? '#4ade80'
                  : selectDraft.mode === 'intersect'
                    ? '#fbbf24'
                    : '#ffffff';

            if (toolSettings.selectMode === 'box') {
              return (
                <rect
                  x={Math.min(selectDraft.start.x, selectDraft.current.x)}
                  y={Math.min(selectDraft.start.y, selectDraft.current.y)}
                  width={Math.abs(selectDraft.current.x - selectDraft.start.x)}
                  height={Math.abs(selectDraft.current.y - selectDraft.start.y)}
                  fill={draftFill}
                  stroke={draftStroke}
                  strokeWidth={1.5 / doc.zoom}
                  strokeDasharray={`${4 / doc.zoom} ${4 / doc.zoom}`}
                />
              );
            }
            if (toolSettings.selectMode === 'sphere') {
              return (
                <ellipse
                  cx={(selectDraft.start.x + selectDraft.current.x) / 2}
                  cy={(selectDraft.start.y + selectDraft.current.y) / 2}
                  rx={Math.abs(selectDraft.current.x - selectDraft.start.x) / 2}
                  ry={Math.abs(selectDraft.current.y - selectDraft.start.y) / 2}
                  fill={draftFill}
                  stroke={draftStroke}
                  strokeWidth={1.5 / doc.zoom}
                  strokeDasharray={`${4 / doc.zoom} ${4 / doc.zoom}`}
                />
              );
            }
            if (toolSettings.selectMode === 'custom' && selectDraft.points.length > 1) {
              return (
                <polyline
                  points={selectDraft.points.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill={draftFill}
                  stroke={draftStroke}
                  strokeWidth={1.5 / doc.zoom}
                  strokeDasharray={`${4 / doc.zoom} ${4 / doc.zoom}`}
                />
              );
            }
            return null;
          })()}

          {/* 3D Quad Outline */}
          {pending3D && (
            <polygon
              points={pending3D.quad.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke="var(--qd-accent-primary)"
              strokeWidth={2 / doc.zoom}
              strokeDasharray={`${5 / doc.zoom} ${3 / doc.zoom}`}
            />
          )}
        </svg>

        {/* Pixel-Exact Mask Selection Overlay (for Magic Wand & Shift-Cutout selections) */}
        {doc.selection && doc.selection.type === 'mask' && (
          <MaskSelectionOverlay
            selection={doc.selection}
            docWidth={doc.width}
            zoom={doc.zoom}
          />
        )}

        {/* Move / Edit / Scale Interactive Handles */}
        {activeTool === 'move' && pendingTransform && (
          <div
            className="absolute border border-[var(--qd-accent-primary)]"
            style={{
              left: pendingTransform.x * doc.zoom,
              top: pendingTransform.y * doc.zoom,
              width: pendingTransform.width * doc.zoom,
              height: pendingTransform.height * doc.zoom,
              transform: `rotate(${pendingTransform.angle}rad)`,
              transformOrigin: 'center center',
            }}
            onMouseDown={(e) => {
              e.stopPropagation();
              transformDragRef.current = {
                handle: 'move',
                startDoc: screenToDoc(e.clientX, e.clientY),
                orig: { ...pendingTransform },
              };
            }}
          >
            {/* Rotation Handle */}
            <div
              onMouseDown={(e) => {
                e.stopPropagation();
                transformDragRef.current = {
                  handle: 'rotate',
                  startDoc: screenToDoc(e.clientX, e.clientY),
                  orig: { ...pendingTransform },
                };
              }}
              title="Ziehen zum Drehen"
              className="absolute -top-6 left-1/2 h-3.5 w-3.5 -translate-x-1/2 cursor-grab rounded-full border-2 border-white shadow"
              style={{ backgroundColor: 'var(--qd-accent-primary)' }}
            />

            {/* 8 Scale Handles */}
            {(
              [
                { id: 'nw', cls: '-left-1.5 -top-1.5 cursor-nwse-resize' },
                { id: 'n', cls: 'left-1/2 -top-1.5 -translate-x-1/2 cursor-ns-resize' },
                { id: 'ne', cls: '-right-1.5 -top-1.5 cursor-nesw-resize' },
                { id: 'e', cls: '-right-1.5 top-1/2 -translate-y-1/2 cursor-ew-resize' },
                { id: 'se', cls: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
                { id: 's', cls: '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
                { id: 'sw', cls: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
                { id: 'w', cls: '-left-1.5 top-1/2 -translate-y-1/2 cursor-ew-resize' },
              ] as const
            ).map((h) => (
              <div
                key={h.id}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  transformDragRef.current = {
                    handle: h.id,
                    startDoc: screenToDoc(e.clientX, e.clientY),
                    orig: { ...pendingTransform },
                  };
                }}
                className={`absolute h-3 w-3 rounded-sm border border-white bg-[var(--qd-accent-primary)] shadow ${h.cls}`}
              />
            ))}
          </div>
        )}

        {/* 3D Verformen / 3D Stick Corner Pins */}
        {pending3D &&
          pending3D.quad.map((pt, idx) => (
            <div
              key={idx}
              onMouseDown={(e) => {
                e.stopPropagation();
                corner3DDragRef.current = idx;
              }}
              title={`3D Eckpunkt ${idx + 1}`}
              className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-2 border-white shadow-md transition-transform hover:scale-125"
              style={{
                left: pt.x * doc.zoom,
                top: pt.y * doc.zoom,
                backgroundColor: 'var(--qd-accent-primary)',
              }}
            />
          ))}

        {/* Inline Text Editor Overlay */}
        {textInputState && (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className="absolute z-30 flex flex-col gap-1"
            style={{
              left: textInputState.x * doc.zoom,
              top: textInputState.y * doc.zoom,
            }}
          >
            <textarea
              autoFocus
              value={textInputState.value}
              onChange={(e) => setTextInputState({ ...textInputState, value: e.target.value })}
              placeholder="Text eingeben…"
              rows={2}
              className="min-w-[180px] resize rounded border border-[var(--qd-accent-primary)] bg-black/40 p-1.5 outline-none backdrop-blur-xs"
              style={{
                color: primaryColor,
                fontFamily: toolSettings.textFont,
                fontSize: Math.max(12, toolSettings.textSize * doc.zoom),
                fontWeight: toolSettings.textBold ? 'bold' : 'normal',
                fontStyle: toolSettings.textItalic ? 'italic' : 'normal',
                textAlign: toolSettings.textAlign,
              }}
            />
            <div className="flex gap-1">
              <button
                onClick={commitText}
                className="flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold"
                style={{ background: 'var(--qd-accent-gradient)', color: 'var(--qd-accent-text)' }}
              >
                <Check className="h-3 w-3" /> Einfügen
              </button>
              <button
                onClick={() => setTextInputState(null)}
                className="flex items-center gap-1 rounded px-2 py-0.5 text-[11px]"
                style={{ backgroundColor: 'var(--qd-bg-panel)', color: 'var(--qd-text-secondary)' }}
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Live Brush Size Cursor Ring */}
      {isBrushCursor && cursorDocPos && containerRect && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/90"
          style={{
            left: containerRect.width / 2 + doc.panX - (doc.width * doc.zoom) / 2 + cursorDocPos.x * doc.zoom,
            top: containerRect.height / 2 + doc.panY - (doc.height * doc.zoom) / 2 + cursorDocPos.y * doc.zoom,
            width: Math.max(4, toolSettings.brushSize * doc.zoom),
            height: Math.max(4, toolSettings.brushSize * doc.zoom),
            boxShadow: '0 0 0 1px rgba(0,0,0,0.65)',
          }}
        />
      )}
    </div>
  );
};

function drawLineOrShape(
  ctx: CanvasRenderingContext2D,
  tool: ToolId,
  start: Point2D,
  end: Point2D,
  settings: ToolSettings,
  primaryColor: string,
  secondaryColor: string
) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (tool === 'line') {
    ctx.strokeStyle = primaryColor;
    ctx.fillStyle = primaryColor;
    ctx.lineWidth = settings.lineWidth;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    if (settings.lineCurved) {
      const mx = (start.x + end.x) / 2;
      const my = (start.y + end.y) / 2 - Math.hypot(end.x - start.x, end.y - start.y) * 0.25;
      ctx.quadraticCurveTo(mx, my, end.x, end.y);
    } else {
      ctx.lineTo(end.x, end.y);
    }
    ctx.stroke();

    if (settings.lineArrow) {
      const angle = Math.atan2(end.y - start.y, end.x - start.x);
      const headLen = Math.max(10, settings.lineWidth * 3);
      ctx.beginPath();
      ctx.moveTo(end.x, end.y);
      ctx.lineTo(end.x - headLen * Math.cos(angle - Math.PI / 6), end.y - headLen * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(end.x - headLen * Math.cos(angle + Math.PI / 6), end.y - headLen * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
    }
    return;
  }

  // Shapes
  const x = Math.min(start.x, end.x);
  const y = Math.min(start.y, end.y);
  const w = Math.abs(end.x - start.x);
  const h = Math.abs(end.y - start.y);
  if (w < 1 || h < 1) return;

  ctx.fillStyle = primaryColor;
  ctx.strokeStyle = secondaryColor;
  ctx.lineWidth = settings.shapeStrokeWidth;
  ctx.beginPath();

  switch (settings.shapeKind) {
    case 'rect':
      ctx.rect(x, y, w, h);
      break;
    case 'rounded': {
      const r = Math.min(w, h) * 0.18;
      ctx.roundRect(x, y, w, h, r);
      break;
    }
    case 'ellipse':
      ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      break;
    case 'triangle':
      ctx.moveTo(x + w / 2, y);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      break;
    case 'star': {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const outerRx = w / 2;
      const outerRy = h / 2;
      const innerRx = outerRx * 0.42;
      const innerRy = outerRy * 0.42;
      for (let i = 0; i < 10; i++) {
        const angle = (i * Math.PI) / 5 - Math.PI / 2;
        const rx = i % 2 === 0 ? outerRx : innerRx;
        const ry = i % 2 === 0 ? outerRy : innerRy;
        const px = cx + Math.cos(angle) * rx;
        const py = cy + Math.sin(angle) * ry;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'arrow': {
      const midY = y + h / 2;
      const shaftH = h * 0.36;
      const headX = x + w * 0.62;
      ctx.moveTo(x, midY - shaftH / 2);
      ctx.lineTo(headX, midY - shaftH / 2);
      ctx.lineTo(headX, y);
      ctx.lineTo(x + w, midY);
      ctx.lineTo(headX, y + h);
      ctx.lineTo(headX, midY + shaftH / 2);
      ctx.lineTo(x, midY + shaftH / 2);
      ctx.closePath();
      break;
    }
  }

  if (settings.shapeFillMode === 'both' || settings.shapeFillMode === 'fill') {
    ctx.fill();
  }
  if (settings.shapeFillMode === 'both' || settings.shapeFillMode === 'stroke') {
    ctx.stroke();
  }
}

const MaskSelectionOverlay: React.FC<{
  selection: SelectionState;
  docWidth: number;
  zoom: number;
}> = ({ selection, docWidth, zoom }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const framesRef = useRef<[ImageData, ImageData] | null>(null);

  useEffect(() => {
    if (selection.type !== 'mask' || !selection.mask) return;
    const mask = selection.mask;
    const { x: bx, y: by, width: bw, height: bh } = selection.bounds;
    if (bw <= 0 || bh <= 0) return;

    const f0 = new ImageData(bw, bh);
    const f1 = new ImageData(bw, bh);
    const d0 = f0.data;
    const d1 = f1.data;

    const dashUnit = Math.max(1, Math.round(4 / Math.max(0.15, zoom)));

    for (let py = 0; py < bh; py++) {
      const gy = by + py;
      const rowOff = gy * docWidth;
      for (let px = 0; px < bw; px++) {
        const gx = bx + px;
        const mIdx = rowOff + gx;
        if ((mask[mIdx] ?? 0) <= 127) continue;

        const isEdge =
          px === 0 ||
          py === 0 ||
          px === bw - 1 ||
          py === bh - 1 ||
          gx === 0 ||
          gx === docWidth - 1 ||
          (mask[mIdx - 1] ?? 0) <= 127 ||
          (mask[mIdx + 1] ?? 0) <= 127 ||
          (mask[mIdx - docWidth] ?? 0) <= 127 ||
          (mask[mIdx + docWidth] ?? 0) <= 127;

        const i = (py * bw + px) * 4;
        if (isEdge) {
          const phase = Math.floor((gx + gy) / dashUnit) % 2 === 0;
          if (phase) {
            d0[i] = 255;
            d0[i + 1] = 255;
            d0[i + 2] = 255;
            d0[i + 3] = 245;
            d1[i] = 15;
            d1[i + 1] = 23;
            d1[i + 2] = 42;
            d1[i + 3] = 245;
          } else {
            d0[i] = 15;
            d0[i + 1] = 23;
            d0[i + 2] = 42;
            d0[i + 3] = 245;
            d1[i] = 255;
            d1[i + 1] = 255;
            d1[i + 2] = 255;
            d1[i + 3] = 245;
          }
        } else {
          d0[i] = 56;
          d0[i + 1] = 189;
          d0[i + 2] = 248;
          d0[i + 3] = 36;
          d1[i] = 56;
          d1[i + 1] = 189;
          d1[i + 2] = 248;
          d1[i + 3] = 36;
        }
      }
    }

    framesRef.current = [f0, f1];
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = bw;
    canvas.height = bh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.putImageData(f0, 0, 0);

    let toggle = false;
    const timer = window.setInterval(() => {
      if (!framesRef.current || !canvasRef.current) return;
      const c = canvasRef.current.getContext('2d');
      if (!c) return;
      toggle = !toggle;
      c.putImageData(framesRef.current[toggle ? 1 : 0], 0, 0);
    }, 280);

    return () => window.clearInterval(timer);
  }, [selection, docWidth, zoom]);

  if (selection.type !== 'mask' || !selection.mask) return null;
  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute"
      style={{
        left: selection.bounds.x * zoom,
        top: selection.bounds.y * zoom,
        width: selection.bounds.width * zoom,
        height: selection.bounds.height * zoom,
        imageRendering: 'pixelated',
      }}
    />
  );
};

