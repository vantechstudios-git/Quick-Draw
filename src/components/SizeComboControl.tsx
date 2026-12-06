import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Minus, Plus } from 'lucide-react';

interface SizeComboControlProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  sliderMax?: number;
  presets: number[];
  unit?: string;
  showSlider?: boolean;
  onChange: (next: number) => void;
}

function getStepForValue(val: number, dir: 1 | -1): number {
  const probe = dir < 0 ? val - 1 : val;
  if (probe < 12) return 1;
  if (probe < 30) return 2;
  if (probe < 100) return 5;
  if (probe < 300) return 10;
  if (probe < 1000) return 25;
  return 50;
}

export const SizeComboControl: React.FC<SizeComboControlProps> = ({
  label,
  value,
  min = 1,
  max = 10000,
  sliderMax = 300,
  presets,
  unit = 'px',
  showSlider = true,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const commitDraft = (raw: string) => {
    const parsed = parseInt(raw, 10);
    if (Number.isNaN(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.max(min, Math.min(max, parsed));
    setDraft(String(clamped));
    onChange(clamped);
  };

  return (
    <div ref={containerRef} className="relative flex items-center gap-1.5 text-[11px]">
      <span style={{ color: 'var(--qd-text-secondary)' }}>{label}:</span>

      {showSlider && (
        <input
          type="range"
          min={min}
          max={sliderMax}
          value={Math.min(sliderMax, Math.max(min, value))}
          onChange={(e) => onChange(Number(e.target.value))}
          title={`${value}${unit} (Direkteingabe & Dropdown für beliebig größere Werte)`}
          className="w-20 accent-[var(--qd-accent-primary)]"
        />
      )}

      {/* Paint.NET-style Stepper + Editable Number + Dropdown */}
      <div
        className="flex items-center overflow-hidden"
        style={{
          backgroundColor: 'var(--qd-bg-input)',
          borderRadius: 'var(--qd-radius-sm)',
          border: '1px solid var(--qd-border-color)',
        }}
      >
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - getStepForValue(value, -1)))}
          title="Verkleinern"
          className="flex h-6 w-5 items-center justify-center transition-colors hover:bg-black/10 dark:hover:bg-white/10"
          style={{ color: 'var(--qd-text-secondary)' }}
        >
          <Minus className="h-2.5 w-2.5" />
        </button>

        <div className="flex items-center px-1">
          <input
            type="text"
            inputMode="numeric"
            value={draft}
            onChange={(e) => {
              const cleaned = e.target.value.replace(/[^\d]/g, '');
              setDraft(cleaned);
              const parsed = parseInt(cleaned, 10);
              if (!Number.isNaN(parsed) && parsed >= min && parsed <= max) {
                onChange(parsed);
              }
            }}
            onBlur={() => commitDraft(draft)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitDraft(draft);
                (e.target as HTMLInputElement).blur();
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                onChange(Math.min(max, value + getStepForValue(value, 1)));
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                onChange(Math.max(min, value - getStepForValue(value, -1)));
              }
            }}
            className="w-10 bg-transparent text-right text-[11px] font-medium tabular-nums outline-none"
            style={{ color: 'var(--qd-text-primary)' }}
          />
          <span className="ml-0.5 text-[10px]" style={{ color: 'var(--qd-text-muted)' }}>
            {unit}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          title="Größe aus Liste wählen"
          className="flex h-6 w-5 items-center justify-center transition-colors hover:bg-black/10 dark:hover:bg-white/10"
          style={{
            color: 'var(--qd-text-secondary)',
            borderLeft: '1px solid var(--qd-border-subtle)',
            borderRight: '1px solid var(--qd-border-subtle)',
          }}
        >
          <ChevronDown className="h-3 w-3" />
        </button>

        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + getStepForValue(value, 1)))}
          title="Vergrößern"
          className="flex h-6 w-5 items-center justify-center transition-colors hover:bg-black/10 dark:hover:bg-white/10"
          style={{ color: 'var(--qd-text-secondary)' }}
        >
          <Plus className="h-2.5 w-2.5" />
        </button>
      </div>

      {/* Dropdown Preset List */}
      {open && (
        <div
          className="qd-panel-surface absolute left-8 top-full z-50 mt-1 max-h-60 w-36 overflow-y-auto py-1"
          style={{
            borderRadius: 'var(--qd-radius-md)',
            border: '1px solid var(--qd-border-color)',
            boxShadow: 'var(--qd-shadow-pop)',
          }}
        >
          {presets.map((p) => {
            const active = p === value;
            return (
              <button
                key={p}
                type="button"
                onClick={() => {
                  onChange(p);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between px-2.5 py-1 text-left text-[11px] transition-colors hover:bg-black/10 dark:hover:bg-white/10"
                style={{
                  backgroundColor: active ? 'var(--qd-accent-primary)' : 'transparent',
                  color: active ? 'var(--qd-accent-text)' : 'var(--qd-text-primary)',
                }}
              >
                <span className="tabular-nums font-medium">
                  {p} {unit}
                </span>
                {p > 150 && (
                  <span className="text-[9px] opacity-70">XL</span>
                )}
              </button>
            );
          })}
          <div
            className="mt-1 px-2.5 pt-1 text-[10px]"
            style={{
              borderTop: '1px solid var(--qd-border-subtle)',
              color: 'var(--qd-text-muted)',
            }}
          >
            Freie Zahl bis {max}{unit} eintippbar
          </div>
        </div>
      )}
    </div>
  );
};
