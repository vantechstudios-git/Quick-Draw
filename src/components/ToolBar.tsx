import React, { useEffect, useRef, useState } from 'react';
import {
  BoxSelect,
  Box,
  Droplet,
  Eraser,
  Layers2,
  Minus,
  Move,
  PaintBucket,
  Paintbrush,
  Pipette,
  Replace,
  Shapes,
  Type,
  Wand2,
} from 'lucide-react';
import { ToolId } from '../types/editor';

export interface ToolMeta {
  id: ToolId;
  name: string;
  shortcut: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const TOOLS_CATALOG: ToolMeta[] = [
  {
    id: 'select',
    name: 'Auswahl',
    shortcut: 'S',
    description: 'Box-, Kugel/Kreis- oder Freihand-Auswahl zeichnen',
    icon: BoxSelect,
  },
  {
    id: 'move',
    name: 'Verschieben & Skalieren',
    shortcut: 'V',
    description: 'Auswahl oder Ebene verschieben, drehen und skalieren',
    icon: Move,
  },
  {
    id: 'draw',
    name: 'Zeichnen (Pinsel)',
    shortcut: 'B',
    description: 'Pinsel mit Härte, Form, Abstand, Fülleffekt sowie Pixelgenau/Geblurrt',
    icon: Paintbrush,
  },
  {
    id: 'eraser',
    name: 'Radierer',
    shortcut: 'E',
    description: 'Radiert direkt zu Alpha-Transparenz mit einstellbarer Härte',
    icon: Eraser,
  },
  {
    id: 'fill',
    name: 'Fülleimer',
    shortcut: 'F',
    description: 'Füllt Toleranzbereich oder mit Shift überall im Bild',
    icon: PaintBucket,
  },
  {
    id: 'wand',
    name: 'Zauberstab',
    shortcut: 'W',
    description: 'Wählt zusammenhängende oder globale Farbbereiche nach Toleranz',
    icon: Wand2,
  },
  {
    id: 'picker',
    name: 'Farbauswahl (Pipette)',
    shortcut: 'K',
    description: 'Nimmt Farbe vom Bild in Primär- oder Sekundärslot auf',
    icon: Pipette,
  },
  {
    id: 'recolor',
    name: 'Neu färben (Recolor)',
    shortcut: 'R',
    description: 'Ersetzt Sekundärfarbe durch Primärfarbe mit Erhalt der Helligkeit',
    icon: Replace,
  },
  {
    id: 'text',
    name: 'Textfeld',
    shortcut: 'T',
    description: 'Platziert und bearbeitet frei skalierbaren Text auf der Ebene',
    icon: Type,
  },
  {
    id: 'line',
    name: 'Linie zeichnen',
    shortcut: 'L',
    description: 'Gerade Linie oder Bezier-Kurve mit optionaler Pfeilspitze',
    icon: Minus,
  },
  {
    id: 'shapes',
    name: 'Formen',
    shortcut: 'O',
    description: 'Rechteck, Kreis, Dreieck, Stern oder Pfeil mit Füllung & Kontur',
    icon: Shapes,
  },
  {
    id: 'perspective3d',
    name: '3D Verformen',
    shortcut: '3',
    description: 'Photoshop-ähnliche 4-Punkt-Perspektive & 3D-Neigung auf Ebene',
    icon: Box,
  },
  {
    id: 'stick3d',
    name: '3D an Auswahl ankleben',
    shortcut: 'P',
    description: 'Klebt Zwischenablage oder Ebene perspektivisch exakt in eine Auswahl',
    icon: Layers2,
  },
  {
    id: 'blur',
    name: 'Weichzeichner-Pinsel',
    shortcut: 'U',
    description: 'Malt weiche Unschärfe gezielt auf gewünschte Bildbereiche',
    icon: Droplet,
  },
];

interface ToolBarProps {
  visible: boolean;
  activeTool: ToolId;
  onSelectTool: (id: ToolId) => void;
  compact: boolean;
}

export const ToolBar: React.FC<ToolBarProps> = ({
  visible,
  activeTool,
  onSelectTool,
  compact,
}) => {
  const [hoveredTool, setHoveredTool] = useState<{ meta: ToolMeta; top: number; left: number } | null>(
    null
  );
  const hoverTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    };
  }, []);

  if (!visible) return null;

  const handleMouseEnter = (meta: ToolMeta, el: HTMLButtonElement) => {
    if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    const rect = el.getBoundingClientRect();
    hoverTimerRef.current = window.setTimeout(() => {
      setHoveredTool({
        meta,
        top: rect.top,
        left: rect.right + 10,
      });
    }, 340);
  };

  const handleMouseLeave = () => {
    if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    setHoveredTool(null);
  };

  return (
    <div
      className={`qd-panel-surface relative z-20 flex shrink-0 flex-col items-center p-1.5 ${
        compact ? 'w-[72px]' : 'w-[80px]'
      }`}
      style={{
        borderRight: '1px solid var(--qd-border-subtle)',
      }}
    >
      <div className="mb-1.5 w-full px-1 text-center text-[10px] font-semibold" style={{ color: 'var(--qd-text-muted)' }}>
        Werkzeuge
      </div>

      <div className="grid w-full grid-cols-2 gap-1">
        {TOOLS_CATALOG.map((tool) => {
          const Icon = tool.icon;
          const isActive = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              onClick={() => onSelectTool(tool.id)}
              onMouseEnter={(e) => handleMouseEnter(tool, e.currentTarget)}
              onMouseLeave={handleMouseLeave}
              className={`flex items-center justify-center transition-all ${
                compact ? 'h-8' : 'h-9'
              }`}
              style={{
                borderRadius: 'var(--qd-radius-sm)',
                background: isActive ? 'var(--qd-accent-gradient)' : 'var(--qd-bg-surface)',
                color: isActive ? 'var(--qd-accent-text)' : 'var(--qd-text-secondary)',
                border: isActive
                  ? '1px solid transparent'
                  : '1px solid var(--qd-border-subtle)',
                boxShadow: isActive ? 'var(--qd-shadow-soft)' : 'none',
              }}
            >
              <Icon className="h-4 w-4" />
            </button>
          );
        })}
      </div>

      {/* Delayed Hover Popup Tooltip */}
      {hoveredTool && (
        <div
          className="qd-panel-surface pointer-events-none fixed z-50 w-56 p-2.5"
          style={{
            top: Math.min(window.innerHeight - 100, hoveredTool.top),
            left: hoveredTool.left,
            color: 'var(--qd-text-primary)',
            borderRadius: 'var(--qd-radius-md)',
            border: '1px solid var(--qd-border-color)',
            boxShadow: 'var(--qd-shadow-pop)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold">{hoveredTool.meta.name}</span>
            <span
              className="tabular-nums px-1.5 py-0.5 text-[10px] font-semibold"
              style={{
                backgroundColor: 'var(--qd-bg-surface)',
                borderRadius: 'var(--qd-radius-sm)',
                color: 'var(--qd-accent-primary)',
              }}
            >
              {hoveredTool.meta.shortcut}
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-snug" style={{ color: 'var(--qd-text-secondary)' }}>
            {hoveredTool.meta.description}
          </p>
        </div>
      )}
    </div>
  );
};
