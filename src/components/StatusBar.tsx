import React from 'react';
import { Maximize, ZoomIn, ZoomOut } from 'lucide-react';
import { Point2D, SelectionState } from '../types/editor';

interface StatusBarProps {
  cursorPos: Point2D | null;
  docWidth: number;
  docHeight: number;
  selection: SelectionState | null;
  zoom: number;
  layerCount: number;
  historyCount: number;
  activeToolHint: string;
  onZoomChange: (zoom: number) => void;
  onFitView: () => void;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  cursorPos,
  docWidth,
  docHeight,
  selection,
  zoom,
  layerCount,
  historyCount,
  activeToolHint,
  onZoomChange,
  onFitView,
}) => {
  return (
    <footer
      className="qd-titlebar-surface flex h-7 shrink-0 items-center justify-between gap-4 px-3 text-[11px]"
      style={{
        color: 'var(--qd-text-secondary)',
        borderTop: '1px solid var(--qd-border-subtle)',
      }}
    >
      {/* Left: Tool Hint */}
      <div className="min-w-0 flex-1 truncate">{activeToolHint}</div>

      {/* Right: Tabular Counters & Zoom Slider */}
      <div className="flex shrink-0 items-center gap-4">
        <span className="tabular-nums">
          {cursorPos ? `${Math.round(cursorPos.x)}, ${Math.round(cursorPos.y)} px` : '—, — px'}
        </span>

        {selection && (
          <span className="tabular-nums" style={{ color: 'var(--qd-accent-primary)' }}>
            Auswahl: {Math.round(selection.bounds.width)} × {Math.round(selection.bounds.height)}
          </span>
        )}

        <span className="tabular-nums">
          {docWidth} × {docHeight} px
        </span>

        <span className="hidden tabular-nums sm:inline">
          {layerCount} Ebenen · {historyCount} Schritte
        </span>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => onZoomChange(Math.max(0.1, zoom / 1.25))}
            title="Herauszoomen"
            className="rounded p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
          >
            <ZoomOut className="h-3 w-3" />
          </button>
          <input
            type="range"
            min={10}
            max={800}
            value={Math.round(zoom * 100)}
            onChange={(e) => onZoomChange(Number(e.target.value) / 100)}
            className="w-20 accent-[var(--qd-accent-primary)]"
          />
          <button
            onClick={() => onZoomChange(Math.min(16, zoom * 1.25))}
            title="Hineinzoomen"
            className="rounded p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
          >
            <ZoomIn className="h-3 w-3" />
          </button>
          <span className="w-11 text-right tabular-nums">{Math.round(zoom * 100)}%</span>
          <button
            onClick={onFitView}
            title="Ansicht einpassen"
            className="rounded p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
          >
            <Maximize className="h-3 w-3" />
          </button>
        </div>
      </div>
    </footer>
  );
};
