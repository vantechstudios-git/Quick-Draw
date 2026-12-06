import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  FileImage,
  FolderOpen,
  Layers,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { DocumentTab } from '../types/editor';

export interface QuickTemplate {
  id: string;
  label: string;
  width: number;
  height: number;
  bg: 'white' | 'transparent' | 'dark';
}

export const QUICK_TEMPLATES: QuickTemplate[] = [
  { id: 'fhd', label: 'Full HD 16:9', width: 1920, height: 1080, bg: 'white' },
  { id: 'sq', label: 'Quadrat HD', width: 1024, height: 1024, bg: 'transparent' },
  { id: 'canvas', label: 'Paint Standard', width: 960, height: 640, bg: 'white' },
  { id: 'icon', label: 'App-Icon', width: 512, height: 512, bg: 'transparent' },
  { id: 'story', label: 'Hochformat 9:16', width: 1080, height: 1920, bg: 'white' },
  { id: 'pixel', label: 'Pixel Art', width: 64, height: 64, bg: 'transparent' },
];

interface LeftSidebarProps {
  open: boolean;
  documents: DocumentTab[];
  activeDocId: string;
  renamingDocId: string | null;
  onStartRename: (id: string) => void;
  onCommitRename: (id: string, nextName: string) => void;
  onCancelRename: () => void;
  onSelectDoc: (id: string) => void;
  onCloseDoc: (id: string) => void;
  onOpenNewDialog: () => void;
  onNewFromTemplate: (tpl: QuickTemplate) => void;
  onOpenFile: () => void;
  onImportAsLayer: () => void;
  onOpenExport: () => void;
  compact: boolean;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  open,
  documents,
  activeDocId,
  renamingDocId,
  onStartRename,
  onCommitRename,
  onCancelRename,
  onSelectDoc,
  onCloseDoc,
  onOpenNewDialog,
  onNewFromTemplate,
  onOpenFile,
  onImportAsLayer,
  onOpenExport,
  compact,
}) => {
  const [draftName, setDraftName] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (renamingDocId) {
      const target = documents.find((d) => d.id === renamingDocId);
      setDraftName(target?.name || '');
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 10);
    }
  }, [renamingDocId, documents]);

  if (!open) return null;

  return (
    <aside
      className={`qd-sidebar-surface flex shrink-0 flex-col justify-between transition-all ${
        compact ? 'w-[205px]' : 'w-[228px]'
      }`}
      style={{
        borderRight: '1px solid var(--qd-border-subtle)',
      }}
    >
      {/* Top: New Document Button + Open Tabs List */}
      <div className="flex min-h-0 flex-1 flex-col p-2.5">
        <button
          onClick={onOpenNewDialog}
          className="mb-3 flex w-full items-center justify-center gap-1.5 py-2 text-xs font-semibold transition-opacity hover:opacity-90"
          style={{
            background: 'var(--qd-accent-gradient)',
            color: 'var(--qd-accent-text)',
            borderRadius: 'var(--qd-radius-md)',
            boxShadow: 'var(--qd-shadow-soft)',
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Neues Projekt</span>
        </button>

        <div className="mb-1.5 flex items-center justify-between px-1 text-[11px] font-semibold" style={{ color: 'var(--qd-text-muted)' }}>
          <span>Geöffnete Dateien</span>
          <span className="tabular-nums">{documents.length}</span>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto pr-0.5">
          {documents.map((doc) => {
            const isActive = doc.id === activeDocId;
            const isRenaming = doc.id === renamingDocId;

            return (
              <div
                key={doc.id}
                onClick={() => onSelectDoc(doc.id)}
                onDoubleClick={() => onStartRename(doc.id)}
                title="Doppelklick oder F2 zum Umbenennen"
                className="group flex cursor-pointer items-center justify-between gap-2 px-2 py-1.5 transition-colors"
                style={{
                  borderRadius: 'var(--qd-radius-sm)',
                  backgroundColor: isActive ? 'var(--qd-bg-surface-active)' : 'transparent',
                  color: isActive ? 'var(--qd-text-primary)' : 'var(--qd-text-secondary)',
                  boxShadow: isActive ? 'var(--qd-shadow-soft)' : 'none',
                }}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <FileImage
                    className="h-3.5 w-3.5 shrink-0"
                    style={{
                      color: isActive ? 'var(--qd-accent-primary)' : 'var(--qd-text-muted)',
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    {isRenaming ? (
                      <input
                        ref={inputRef}
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') onCommitRename(doc.id, draftName);
                          if (e.key === 'Escape') onCancelRename();
                        }}
                        onBlur={() => onCommitRename(doc.id, draftName)}
                        className="w-full rounded px-1 py-0.5 text-xs outline-none"
                        style={{
                          backgroundColor: 'var(--qd-bg-input)',
                          color: 'var(--qd-text-primary)',
                          border: '1px solid var(--qd-accent-primary)',
                        }}
                      />
                    ) : (
                      <>
                        <div className="truncate text-xs font-medium">
                          {doc.name}
                          {doc.dirty ? ' *' : ''}
                        </div>
                        <div className="tabular-nums text-[10px]" style={{ color: 'var(--qd-text-muted)' }}>
                          {doc.width} × {doc.height} · {doc.layers.length} Eb.
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {documents.length > 1 && !isRenaming && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseDoc(doc.id);
                    }}
                    title="Tab schließen"
                    className="rounded p-0.5 opacity-0 transition-opacity hover:bg-black/10 group-hover:opacity-100 dark:hover:bg-white/10"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Schnellvorlagen */}
        <div className="mt-3 pt-2.5" style={{ borderTop: '1px solid var(--qd-border-subtle)' }}>
          <div className="mb-1.5 flex items-center gap-1.5 px-1 text-[11px] font-semibold" style={{ color: 'var(--qd-text-muted)' }}>
            <Sparkles className="h-3 w-3" />
            <span>Schnellvorlagen</span>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {QUICK_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                onClick={() => onNewFromTemplate(tpl)}
                className="flex flex-col items-start px-2 py-1.5 text-left transition-colors hover:opacity-90"
                style={{
                  backgroundColor: 'var(--qd-bg-surface)',
                  borderRadius: 'var(--qd-radius-sm)',
                  border: '1px solid var(--qd-border-subtle)',
                }}
              >
                <span className="w-full truncate text-[11px] font-medium">{tpl.label}</span>
                <span className="tabular-nums text-[10px]" style={{ color: 'var(--qd-text-muted)' }}>
                  {tpl.width}×{tpl.height}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Action Bar */}
      <div
        className="space-y-1 p-2.5"
        style={{ borderTop: '1px solid var(--qd-border-subtle)' }}
      >
        <button
          onClick={onOpenFile}
          className="flex w-full items-center gap-2 px-2.5 py-1.5 text-xs font-medium transition-colors hover:opacity-85"
          style={{
            backgroundColor: 'var(--qd-bg-surface)',
            borderRadius: 'var(--qd-radius-sm)',
            color: 'var(--qd-text-primary)',
          }}
        >
          <FolderOpen className="h-3.5 w-3.5" style={{ color: 'var(--qd-accent-primary)' }} />
          <span>Datei öffnen</span>
        </button>

        <button
          onClick={onImportAsLayer}
          className="flex w-full items-center gap-2 px-2.5 py-1.5 text-xs font-medium transition-colors hover:opacity-85"
          style={{
            backgroundColor: 'var(--qd-bg-surface)',
            borderRadius: 'var(--qd-radius-sm)',
            color: 'var(--qd-text-primary)',
          }}
        >
          <Layers className="h-3.5 w-3.5" style={{ color: 'var(--qd-accent-primary)' }} />
          <span>Als Ebene laden</span>
        </button>

        <button
          onClick={onOpenExport}
          className="flex w-full items-center gap-2 px-2.5 py-1.5 text-xs font-medium transition-colors hover:opacity-85"
          style={{
            backgroundColor: 'var(--qd-bg-surface)',
            borderRadius: 'var(--qd-radius-sm)',
            color: 'var(--qd-text-primary)',
          }}
        >
          <Download className="h-3.5 w-3.5" style={{ color: 'var(--qd-accent-primary)' }} />
          <span>Speichern / Export</span>
        </button>
      </div>
    </aside>
  );
};
