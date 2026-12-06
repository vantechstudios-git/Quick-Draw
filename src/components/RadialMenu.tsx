import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Box,
  Check,
  Copy,
  FlipHorizontal,
  FlipVertical,
  Minus,
  PaintBucket,
  Pipette,
  Plus,
  RotateCcw,
  RotateCw,
  Scissors,
  Sparkles,
  Square,
  Circle,
  Lasso,
  X,
} from 'lucide-react';
import { ToolId } from '../types/editor';

export interface RadialMenuItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

interface RadialMenuProps {
  open: boolean;
  x: number;
  y: number;
  activeTool: ToolId;
  items: RadialMenuItem[];
  onClose: () => void;
}

export const RadialMenu: React.FC<RadialMenuProps> = ({
  open,
  x,
  y,
  items,
  onClose,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-radial-menu]')) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [open, onClose]);

  if (!open || items.length === 0) return null;

  const size = 256;
  const center = size / 2;
  const innerR = 34;
  const outerR = 114;
  const count = items.length;
  const sliceAngle = (Math.PI * 2) / count;

  // Keep menu inside viewport
  const clampedX = Math.max(center + 8, Math.min(window.innerWidth - center - 8, x));
  const clampedY = Math.max(center + 8, Math.min(window.innerHeight - center - 8, y));

  const polarToCart = (r: number, angle: number) => ({
    x: center + r * Math.cos(angle),
    y: center + r * Math.sin(angle),
  });

  const describeSector = (idx: number) => {
    const startAngle = idx * sliceAngle - Math.PI / 2 - sliceAngle / 2 + 0.025;
    const endAngle = (idx + 1) * sliceAngle - Math.PI / 2 - sliceAngle / 2 - 0.025;
    const p1 = polarToCart(outerR, startAngle);
    const p2 = polarToCart(outerR, endAngle);
    const p3 = polarToCart(innerR, endAngle);
    const p4 = polarToCart(innerR, startAngle);
    const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
    return [
      `M ${p1.x} ${p1.y}`,
      `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x} ${p2.y}`,
      `L ${p3.x} ${p3.y}`,
      `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x} ${p4.y}`,
      'Z',
    ].join(' ');
  };

  return (
    <div
      data-radial-menu="true"
      className="fixed z-50 select-none"
      style={{
        left: clampedX - center,
        top: clampedY - center,
        width: size,
        height: size,
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg width={size} height={size} className="overflow-visible drop-shadow-2xl">
        {items.map((item, idx) => {
          const isHovered = hoveredIdx === idx;
          return (
            <path
              key={item.id}
              d={describeSector(idx)}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => {
                item.onSelect();
                onClose();
              }}
              className="cursor-pointer transition-all duration-100"
              style={{
                fill: isHovered ? 'var(--qd-accent-primary)' : 'var(--qd-bg-panel)',
                stroke: 'var(--qd-border-color)',
                strokeWidth: 1,
                opacity: 0.96,
              }}
            />
          );
        })}
      </svg>

      {/* Icons + Short Labels positioned inside each ring sector */}
      {items.map((item, idx) => {
        const midAngle = idx * sliceAngle - Math.PI / 2;
        const labelR = (innerR + outerR) / 2;
        const pos = polarToCart(labelR, midAngle);
        const Icon = item.icon;
        const isHovered = hoveredIdx === idx;
        return (
          <div
            key={item.id + '-label'}
            className="pointer-events-none absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center text-center"
            style={{
              left: pos.x,
              top: pos.y,
              width: 58,
              color: isHovered ? 'var(--qd-accent-text)' : 'var(--qd-text-primary)',
            }}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="mt-0.5 line-clamp-1 text-[9.5px] font-medium leading-tight">
              {item.label}
            </span>
          </div>
        );
      })}

      {/* Center Hub */}
      <button
        onClick={onClose}
        title="Schließen"
        className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full shadow-lg transition-transform hover:scale-105"
        style={{
          backgroundColor: 'var(--qd-bg-surface)',
          color: 'var(--qd-text-primary)',
          border: '2px solid var(--qd-accent-primary)',
        }}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};

// Helper icons export for App radial menu builder
export const RADIAL_ICONS = {
  ArrowLeftRight,
  Box,
  Check,
  Circle,
  Copy,
  FlipHorizontal,
  FlipVertical,
  Lasso,
  Minus,
  PaintBucket,
  Pipette,
  Plus,
  RotateCcw,
  RotateCw,
  Scissors,
  Sparkles,
  Square,
  X,
};
