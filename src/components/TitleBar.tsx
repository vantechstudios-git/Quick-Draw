import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Download,
  FolderOpen,
  History,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  Palette,
  PanelLeft,
  Redo2,
  SlidersHorizontal,
  Sparkles,
  Square,
  Undo2,
  Wrench,
  X,
} from 'lucide-react';
import { AppearanceSettings, FilterDialogKind } from '../types/editor';

export interface TitleBarProps {
  appearance: AppearanceSettings;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  activeDocName: string;
  activeLayerName: string;
  appearanceOpen: boolean;
  onToggleAppearance: () => void;
  showToolsPanel: boolean;
  showColorsPanel: boolean;
  showLayersPanel: boolean;
  showHistoryPanel: boolean;
  onTogglePanel: (panel: 'tools' | 'colors' | 'layers' | 'history') => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onNewDoc: () => void;
  onOpenFile: () => void;
  onImportAsLayer: () => void;
  onOpenExport: () => void;
  onCopy: () => void;
  onCut: () => void;
  onPaste: () => void;
  onSelectAll: () => void;
  onDeselect: () => void;
  onCropToSelection: () => void;
  onImageTransform: (op: 'flip-h' | 'flip-v' | 'rot-90' | 'rot-270' | 'rot-180') => void;
  onQuickAdjustment: (op: 'grayscale' | 'invert' | 'sepia') => void;
  onOpenFilter: (kind: FilterDialogKind) => void;
}

type MenuId = 'datei' | 'bearbeiten' | 'bild' | 'anpassungen' | 'filter' | null;

export const TitleBar: React.FC<TitleBarProps> = ({
  appearance,
  sidebarOpen,
  onToggleSidebar,
  activeDocName,
  activeLayerName,
  appearanceOpen,
  onToggleAppearance,
  showToolsPanel,
  showColorsPanel,
  showLayersPanel,
  showHistoryPanel,
  onTogglePanel,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onNewDoc,
  onOpenFile,
  onImportAsLayer,
  onOpenExport,
  onCopy,
  onCut,
  onPaste,
  onSelectAll,
  onDeselect,
  onCropToSelection,
  onImageTransform,
  onQuickAdjustment,
  onOpenFilter,
}) => {
  const [openMenu, setOpenMenu] = useState<MenuId>(null);
  const [isMaximized, setIsMaximized] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    window.electronAPI?.isWindowMaximized().then(setIsMaximized).catch(() => {});
    const unsub = window.electronAPI?.onMaximizedChange((val) => setIsMaximized(val));
    return () => unsub?.();
  }, []);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, []);

  const handleDoubleClickTitlebar = () => {
    if (window.electronAPI) {
      window.electronAPI.toggleMaximizeWindow();
    } else if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };

  const handleMinimize = () => window.electronAPI?.minimizeWindow();
  const handleMaximize = () => {
    if (window.electronAPI) {
      window.electronAPI.toggleMaximizeWindow();
    } else if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
      setIsMaximized(false);
    } else {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsMaximized(true);
    }
  };
  const handleClose = () => {
    if (window.electronAPI) {
      window.electronAPI.closeWindow();
    } else {
      window.close();
    }
  };

  const isMac = appearance.windowSkin === 'macos';
  const isLinux = appearance.windowSkin === 'linux';

  const MacControls = (
    <div className="qd-no-drag flex items-center gap-2 pr-2">
      <button
        onClick={handleClose}
        title="Schließen"
        className="group flex h-3 w-3 items-center justify-center rounded-full bg-[#FF5F56] transition-opacity hover:opacity-90"
      >
        <X className="h-2 w-2 text-black/70 opacity-0 group-hover:opacity-100" />
      </button>
      <button
        onClick={handleMinimize}
        title="Minimieren"
        className="group flex h-3 w-3 items-center justify-center rounded-full bg-[#FFBD2E] transition-opacity hover:opacity-90"
      >
        <Minus className="h-2 w-2 text-black/70 opacity-0 group-hover:opacity-100" />
      </button>
      <button
        onClick={handleMaximize}
        title="Maximieren"
        className="group flex h-3 w-3 items-center justify-center rounded-full bg-[#27C93F] transition-opacity hover:opacity-90"
      >
        <Maximize2 className="h-2 w-2 text-black/70 opacity-0 group-hover:opacity-100" />
      </button>
    </div>
  );

  const WinLinuxControls = (
    <div className="qd-no-drag flex items-center gap-1 pl-1">
      <button
        onClick={handleMinimize}
        title="Minimieren"
        className={`flex items-center justify-center transition-colors hover:bg-black/10 dark:hover:bg-white/10 ${
          isLinux ? 'h-6 w-6 rounded-full' : 'h-7 w-8 rounded'
        }`}
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <button
        onClick={handleMaximize}
        title={isMaximized ? 'Wiederherstellen' : 'Maximieren'}
        className={`flex items-center justify-center transition-colors hover:bg-black/10 dark:hover:bg-white/10 ${
          isLinux ? 'h-6 w-6 rounded-full' : 'h-7 w-8 rounded'
        }`}
      >
        {isMaximized ? <Minimize2 className="h-3 w-3" /> : <Square className="h-3 w-3" />}
      </button>
      <button
        onClick={handleClose}
        title="Schließen"
        className={`flex items-center justify-center transition-colors hover:bg-red-500 hover:text-white ${
          isLinux ? 'h-6 w-6 rounded-full' : 'h-7 w-8 rounded'
        }`}
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );

  const menuDefinitions: Record<
    Exclude<MenuId, null>,
    Array<{ label: string; shortcut?: string; divider?: boolean; action?: () => void }>
  > = {
    datei: [
      { label: 'Neues Bild erstellen', shortcut: 'Ctrl+N', action: onNewDoc },
      { label: 'Bild / Projekt öffnen...', shortcut: 'Ctrl+O', action: onOpenFile },
      { label: 'Bild als Ebene importieren...', action: onImportAsLayer },
      { label: 'Exportieren & Komprimieren...', shortcut: 'Ctrl+S', divider: true, action: onOpenExport },
    ],
    bearbeiten: [
      { label: 'Rückgängig', shortcut: 'Ctrl+Z', action: onUndo },
      { label: 'Wiederholen', shortcut: 'Ctrl+Y', action: onRedo },
      { label: 'Kopieren (Auswahl)', shortcut: 'Ctrl+C', divider: true, action: onCopy },
      { label: 'Ausschneiden', shortcut: 'Ctrl+X', action: onCut },
      { label: 'Auswahl einfügen', shortcut: 'Ctrl+V', action: onPaste },
      { label: 'Alles auswählen', shortcut: 'Ctrl+A', divider: true, action: onSelectAll },
      { label: 'Auswahl aufheben', shortcut: 'Ctrl+D', action: onDeselect },
    ],
    bild: [
      { label: 'Leinwand / Bildgröße ändern...', action: () => onOpenFilter('resize-canvas') },
      { label: 'Auf Auswahl zuschneiden', divider: true, action: onCropToSelection },
      { label: 'Horizontal spiegeln', action: () => onImageTransform('flip-h') },
      { label: 'Vertikal spiegeln', action: () => onImageTransform('flip-v') },
      { label: '90° im Uhrzeigersinn drehen', divider: true, action: () => onImageTransform('rot-90') },
      { label: '90° gegen Uhrzeigersinn drehen', action: () => onImageTransform('rot-270') },
      { label: '180° drehen', action: () => onImageTransform('rot-180') },
    ],
    anpassungen: [
      { label: 'Helligkeit & Kontrast...', action: () => onOpenFilter('brightness-contrast') },
      { label: 'Farbton / Sättigung...', action: () => onOpenFilter('hue-saturation') },
      { label: 'Farbverwaltung / RGB-Balance...', action: () => onOpenFilter('color-balance') },
      { label: 'Schwarzweiß / Graustufen', divider: true, action: () => onQuickAdjustment('grayscale') },
      { label: 'Farben invertieren', action: () => onQuickAdjustment('invert') },
      { label: 'Sepia-Tonung', action: () => onQuickAdjustment('sepia') },
    ],
    filter: [
      { label: 'Schärfen...', action: () => onOpenFilter('sharpen') },
      { label: 'Gaußscher Weichzeichner...', action: () => onOpenFilter('gaussian-blur') },
      { label: 'Bewegungsunschärfe...', action: () => onOpenFilter('motion-blur') },
      { label: 'Anime & Textur-Cartoon Studio...', divider: true, action: () => onOpenFilter('anime-stylize') },
      { label: 'True Seamless Texture Editor...', action: () => onOpenFilter('seamless-editor') },
      { label: 'Cartoon-Filter (Basis)...', action: () => onOpenFilter('cartoon') },
      { label: 'Bleistiftzeichnung...', action: () => onOpenFilter('pencil-sketch') },
      { label: 'Konfigurierbares Outline-Tool...', divider: true, action: () => onOpenFilter('outline') },
      { label: 'Schlagschatten (Drop Shadow)...', action: () => onOpenFilter('drop-shadow') },
      { label: 'Verpixeln / Mosaik...', divider: true, action: () => onOpenFilter('pixelate') },
      { label: 'Vignette...', action: () => onOpenFilter('vignette') },
    ],
  };

  return (
    <header className="relative z-40 shrink-0 select-none">
      {appearance.showTopAccentLine && (
        <div className="h-[2px] w-full" style={{ background: 'var(--qd-accent-gradient)' }} />
      )}

      {/* Discord-Style Frameless Titlebar */}
      <div
        onDoubleClick={handleDoubleClickTitlebar}
        data-tauri-drag-region
        className={`qd-drag-region qd-titlebar-surface flex items-center justify-between px-2.5 ${
          appearance.compactMode ? 'h-9' : 'h-10'
        }`}
        style={{
          borderBottom: '1px solid var(--qd-border-subtle)',
        }}
      >
        {/* Left: Skin Mac Controls (if macOS) + Sidebar Toggle + 2-Letter Emblem + App Name + Breadcrumb */}
        <div className="qd-no-drag flex min-w-0 items-center gap-2">
          {isMac && MacControls}

          <button
            onClick={onToggleSidebar}
            title="Seitenleiste ein-/ausblenden"
            className="flex h-7 w-7 shrink-0 items-center justify-center transition-colors hover:opacity-85"
            style={{
              backgroundColor: sidebarOpen ? 'var(--qd-accent-soft)' : 'transparent',
              color: sidebarOpen ? 'var(--qd-accent-primary)' : 'var(--qd-text-secondary)',
              borderRadius: 'var(--qd-radius-sm)',
            }}
          >
            <PanelLeft className="h-4 w-4" />
          </button>

          <img
            src="./icon.svg"
            alt="QD"
            className="h-6 w-6 shrink-0 shadow-sm"
            style={{ borderRadius: 'var(--qd-radius-sm)' }}
          />

          <span className="whitespace-nowrap text-xs font-bold tracking-tight">Quick Draw</span>

          <span className="text-xs opacity-35">/</span>

          <div className="flex min-w-0 items-center gap-1.5 text-xs" style={{ color: 'var(--qd-text-secondary)' }}>
            <span className="max-w-[160px] truncate font-medium" style={{ color: 'var(--qd-text-primary)' }}>
              {activeDocName}
            </span>
            <span className="opacity-45">·</span>
            <span className="max-w-[120px] truncate opacity-80">{activeLayerName}</span>
          </div>
        </div>

        {/* Center: Compact Paint.NET Top Menu Triggers (no-drag inside drag bar) */}
        <div ref={menuRef} className="qd-no-drag relative hidden items-center gap-0.5 lg:flex">
          {(
            [
              { id: 'datei', label: 'Datei' },
              { id: 'bearbeiten', label: 'Bearbeiten' },
              { id: 'bild', label: 'Bild' },
              { id: 'anpassungen', label: 'Anpassungen' },
              { id: 'filter', label: 'Filter' },
            ] as Array<{ id: Exclude<MenuId, null>; label: string }>
          ).map((m) => (
            <div key={m.id} className="relative">
              <button
                onClick={() => setOpenMenu(openMenu === m.id ? null : m.id)}
                className="whitespace-nowrap px-2.5 py-1 text-xs font-medium transition-colors"
                style={{
                  borderRadius: 'var(--qd-radius-sm)',
                  backgroundColor: openMenu === m.id ? 'var(--qd-bg-surface-active)' : 'transparent',
                  color: openMenu === m.id ? 'var(--qd-text-primary)' : 'var(--qd-text-secondary)',
                }}
              >
                {m.label}
              </button>

              {openMenu === m.id && (
                <div
                  className="qd-panel-surface absolute left-0 top-full z-50 mt-1 min-w-[240px] py-1.5"
                  style={{
                    borderRadius: 'var(--qd-radius-md)',
                    border: '1px solid var(--qd-border-color)',
                    boxShadow: 'var(--qd-shadow-pop)',
                  }}
                >
                  {menuDefinitions[m.id].map((item, idx) => (
                    <React.Fragment key={item.label + idx}>
                      {item.divider && (
                        <div className="my-1 h-px" style={{ backgroundColor: 'var(--qd-border-subtle)' }} />
                      )}
                      <button
                        onClick={() => {
                          setOpenMenu(null);
                          item.action?.();
                        }}
                        className="flex w-full items-center justify-between px-3 py-1.5 text-left text-xs transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                        style={{ color: 'var(--qd-text-primary)' }}
                      >
                        <span>{item.label}</span>
                        {item.shortcut && (
                          <span className="tabular-nums text-[10px]" style={{ color: 'var(--qd-text-muted)' }}>
                            {item.shortcut}
                          </span>
                        )}
                      </button>
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Right: Quick Actions + Panel Toggles + Appearance Popover + Window Buttons */}
        <div className="qd-no-drag flex shrink-0 items-center gap-1.5">
          {/* Undo / Redo quick */}
          <div className="hidden items-center gap-0.5 sm:flex">
            <button
              onClick={onUndo}
              disabled={!canUndo}
              title="Rückgängig (Ctrl+Z)"
              className="flex h-7 w-7 items-center justify-center transition-colors disabled:opacity-35 hover:bg-black/5 dark:hover:bg-white/10"
              style={{ borderRadius: 'var(--qd-radius-sm)' }}
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={onRedo}
              disabled={!canRedo}
              title="Wiederholen (Ctrl+Y)"
              className="flex h-7 w-7 items-center justify-center transition-colors disabled:opacity-35 hover:bg-black/5 dark:hover:bg-white/10"
              style={{ borderRadius: 'var(--qd-radius-sm)' }}
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mx-0.5 hidden h-4 w-px sm:block" style={{ backgroundColor: 'var(--qd-border-color)' }} />

          {/* Paint.NET Panel Visibility Toggles */}
          <div className="hidden items-center gap-0.5 md:flex">
            {(
              [
                { id: 'tools', active: showToolsPanel, icon: Wrench, title: 'Werkzeuge ein-/ausblenden' },
                { id: 'colors', active: showColorsPanel, icon: Palette, title: 'Farben ein-/ausblenden' },
                { id: 'layers', active: showLayersPanel, icon: Layers, title: 'Ebenen ein-/ausblenden' },
                { id: 'history', active: showHistoryPanel, icon: History, title: 'Verlauf ein-/ausblenden' },
              ] as const
            ).map((p) => {
              const Icon = p.icon;
              return (
                <button
                  key={p.id}
                  onClick={() => onTogglePanel(p.id)}
                  title={p.title}
                  className="flex h-7 w-7 items-center justify-center transition-colors"
                  style={{
                    borderRadius: 'var(--qd-radius-sm)',
                    backgroundColor: p.active ? 'var(--qd-accent-soft)' : 'transparent',
                    color: p.active ? 'var(--qd-accent-primary)' : 'var(--qd-text-muted)',
                  }}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}
          </div>

          {/* Primary Quick Actions */}
          <button
            onClick={onOpenFile}
            title="Bild öffnen (Ctrl+O)"
            className="flex h-7 items-center gap-1 px-2 text-xs font-medium transition-colors hover:opacity-90"
            style={{
              backgroundColor: 'var(--qd-bg-surface)',
              color: 'var(--qd-text-primary)',
              borderRadius: 'var(--qd-radius-sm)',
              border: '1px solid var(--qd-border-color)',
            }}
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Öffnen</span>
          </button>

          <button
            onClick={onOpenExport}
            title="Exportieren & Komprimierung (Ctrl+S)"
            className="flex h-7 items-center gap-1.5 px-2.5 text-xs font-semibold transition-opacity hover:opacity-90"
            style={{
              background: 'var(--qd-accent-gradient)',
              color: 'var(--qd-accent-text)',
              borderRadius: 'var(--qd-radius-sm)',
            }}
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export</span>
          </button>

          {/* Appearance Popover Trigger */}
          <button
            data-appearance-trigger="true"
            onClick={onToggleAppearance}
            title="Erscheinungsbild & Studio-Konfiguration"
            className="flex h-7 w-7 items-center justify-center transition-colors"
            style={{
              borderRadius: 'var(--qd-radius-sm)',
              backgroundColor: appearanceOpen ? 'var(--qd-accent-soft)' : 'var(--qd-bg-surface)',
              color: appearanceOpen ? 'var(--qd-accent-primary)' : 'var(--qd-text-secondary)',
              border: '1px solid var(--qd-border-color)',
            }}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>

          {!isMac && WinLinuxControls}
        </div>
      </div>

      {/* Quick Filter & Adjustment Strip on smaller screens / direct access */}
      <div
        className="qd-panel-surface flex items-center gap-1 overflow-x-auto px-2.5 py-1 lg:hidden"
        style={{
          borderBottom: '1px solid var(--qd-border-subtle)',
        }}
      >
        <button onClick={onCopy} className="flex items-center gap-1 whitespace-nowrap px-2 py-0.5 text-[11px]" style={{ color: 'var(--qd-text-secondary)' }}>
          <Copy className="h-3 w-3" /> Kopieren
        </button>
        <button onClick={() => onOpenFilter('brightness-contrast')} className="whitespace-nowrap px-2 py-0.5 text-[11px]" style={{ color: 'var(--qd-text-secondary)' }}>
          Helligkeit
        </button>
        <button onClick={() => onOpenFilter('anime-stylize')} className="flex items-center gap-1 whitespace-nowrap px-2 py-0.5 text-[11px]" style={{ color: 'var(--qd-text-secondary)' }}>
          <Sparkles className="h-3 w-3" /> Anime Textur
        </button>
        <button onClick={() => onOpenFilter('seamless-editor')} className="whitespace-nowrap px-2 py-0.5 text-[11px]" style={{ color: 'var(--qd-text-secondary)' }}>
          Seamless
        </button>
        <button onClick={() => onOpenFilter('outline')} className="whitespace-nowrap px-2 py-0.5 text-[11px]" style={{ color: 'var(--qd-text-secondary)' }}>
          Outline
        </button>
        <button onClick={() => onOpenFilter('drop-shadow')} className="whitespace-nowrap px-2 py-0.5 text-[11px]" style={{ color: 'var(--qd-text-secondary)' }}>
          Schlagschatten
        </button>
      </div>
    </header>
  );
};
