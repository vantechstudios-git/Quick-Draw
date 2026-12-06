export type ToolId =
  | 'select'
  | 'move'
  | 'draw'
  | 'eraser'
  | 'fill'
  | 'wand'
  | 'picker'
  | 'recolor'
  | 'text'
  | 'line'
  | 'shapes'
  | 'perspective3d'
  | 'stick3d'
  | 'blur';

export type SelectSubMode = 'box' | 'sphere' | 'custom';
export type BrushShape = 'round' | 'square' | 'calligraphy' | 'spray';
export type BrushMode = 'blurred' | 'pixel';
export type FillScope = 'contiguous' | 'global';
export type ShapeKind = 'rect' | 'rounded' | 'ellipse' | 'triangle' | 'star' | 'arrow';
export type ShapeFillMode = 'both' | 'fill' | 'stroke';
export type BlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'difference';

export type ResampleMethod = 'lanczos-cas' | 'lanczos3' | 'bicubic' | 'nearest';

export interface ToolSettings {
  selectMode: SelectSubMode;
  brushSize: number;
  brushHardness: number; // 0..100
  brushShape: BrushShape;
  brushSpacing: number; // 5..100 (%)
  brushOpacity: number; // 1..100
  brushMode: BrushMode; // 'pixel' | 'blurred'
  fillTolerance: number; // 0..255
  fillScope: FillScope;
  fillGradient: boolean;
  wandTolerance: number; // 0..255
  wandContiguous: boolean;
  wandSampleAll: boolean;
  recolorTolerance: number; // 0..255
  textFont: string;
  textSize: number;
  textBold: boolean;
  textItalic: boolean;
  textAlign: 'left' | 'center' | 'right';
  lineWidth: number;
  lineArrow: boolean;
  lineCurved: boolean;
  shapeKind: ShapeKind;
  shapeFillMode: ShapeFillMode;
  shapeStrokeWidth: number;
  blurStrength: number; // 1..20
  perspectivePitch: number; // -45..45
  perspectiveYaw: number; // -45..45
  resizeQuality: ResampleMethod;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface SelectionState {
  type: 'box' | 'sphere' | 'custom' | 'mask';
  bounds: { x: number; y: number; width: number; height: number };
  polygon?: Point2D[];
  /** Alpha mask matching document dimensions (0 = unselected, 255 = selected) */
  mask?: Uint8ClampedArray;
}

export interface LayerItem {
  id: string;
  name: string;
  visible: boolean;
  opacity: number; // 0..100
  blendMode: BlendMode;
  canvas: HTMLCanvasElement;
}

export interface HistorySnapshot {
  id: string;
  label: string;
  timestamp: number;
  width: number;
  height: number;
  activeLayerId: string;
  layers: Array<{
    id: string;
    name: string;
    visible: boolean;
    opacity: number;
    blendMode: BlendMode;
    imageData: ImageData;
  }>;
}

export interface DocumentTab {
  id: string;
  name: string;
  width: number;
  height: number;
  layers: LayerItem[];
  activeLayerId: string;
  selection: SelectionState | null;
  history: HistorySnapshot[];
  historyIndex: number;
  zoom: number;
  panX: number;
  panY: number;
  dirty: boolean;
  createdAt: number;
}

export type ColorBlurMode = 'full' | 'accent-only' | 'blur-only' | 'none';
export type WindowSkin = 'quick' | 'macos' | 'linux';
export type FontSizeScale = 'small' | 'normal' | 'large';
export type AccentStyle = 'solid' | 'gradient';

export interface AppearanceSettings {
  theme: 'dark' | 'light';
  accentStyle: AccentStyle;
  accentColor1: string;
  accentColor2: string;
  accentBrightness: number; // 40..130 (%)
  accentAngle: number; // 0..360
  colorBlurMode: ColorBlurMode;
  enableBgBlur: boolean;
  enableAccentColors: boolean;
  windowSkin: WindowSkin;
  fontSize: FontSizeScale;
  compactMode: boolean;
  showStatusBar: boolean;
  showTopAccentLine: boolean;
}

export type FilterDialogKind =
  | 'brightness-contrast'
  | 'hue-saturation'
  | 'color-balance'
  | 'sharpen'
  | 'gaussian-blur'
  | 'motion-blur'
  | 'cartoon'
  | 'anime-stylize'
  | 'seamless-editor'
  | 'pencil-sketch'
  | 'outline'
  | 'drop-shadow'
  | 'pixelate'
  | 'vignette'
  | 'resize-canvas';

export type ExportFormat = 'png' | 'jpeg' | 'webp' | 'bmp' | 'ico' | 'qdproj';
