import { AppearanceSettings, ColorBlurMode } from '../types/editor';
import { adjustBrightnessHex, getContrastTextColor, hexToRgba } from './color';

const STORAGE_KEY = 'quick-draw-appearance-v1';

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  theme: 'dark',
  accentStyle: 'gradient',
  accentColor1: '#3B82F6',
  accentColor2: '#6366F1',
  accentBrightness: 100,
  accentAngle: 135,
  colorBlurMode: 'full',
  enableBgBlur: true,
  enableAccentColors: true,
  windowSkin: 'quick',
  fontSize: 'normal',
  compactMode: false,
  showStatusBar: true,
  showTopAccentLine: true,
};

export function loadAppearanceSettings(): AppearanceSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_APPEARANCE;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_APPEARANCE, ...parsed };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export function saveAppearanceSettings(settings: AppearanceSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function derivePresetFromToggles(enableBgBlur: boolean, enableAccentColors: boolean): ColorBlurMode {
  if (enableBgBlur && enableAccentColors) return 'full';
  if (!enableBgBlur && enableAccentColors) return 'accent-only';
  if (enableBgBlur && !enableAccentColors) return 'blur-only';
  return 'none';
}

export function applyAppearanceToDOM(settings: AppearanceSettings): void {
  const root = document.documentElement;
  const isDark = settings.theme === 'dark';
  if (isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  root.setAttribute('data-color-mode', settings.colorBlurMode);
  root.setAttribute('data-bg-blur', settings.enableBgBlur ? 'true' : 'false');
  root.setAttribute('data-accent-style', settings.accentStyle);
  root.setAttribute('data-skin', settings.windowSkin);
  root.setAttribute('data-font-size', settings.fontSize);
  root.setAttribute('data-compact', settings.compactMode ? 'true' : 'false');

  const c1 = adjustBrightnessHex(settings.accentColor1, settings.accentBrightness);
  const c2 =
    settings.accentStyle === 'gradient'
      ? adjustBrightnessHex(settings.accentColor2, settings.accentBrightness)
      : c1;

  if (settings.enableAccentColors) {
    root.style.setProperty('--qd-accent-primary', c1);
    root.style.setProperty('--qd-accent-secondary', c2);
    root.style.setProperty(
      '--qd-accent-gradient',
      `linear-gradient(${settings.accentAngle}deg, ${c1} 0%, ${c2} 100%)`
    );
    root.style.setProperty('--qd-accent-soft', hexToRgba(c1, isDark ? 0.18 : 0.13));
    root.style.setProperty('--qd-accent-text', getContrastTextColor(c1));
  } else {
    root.style.removeProperty('--qd-accent-primary');
    root.style.removeProperty('--qd-accent-secondary');
    root.style.removeProperty('--qd-accent-gradient');
    root.style.removeProperty('--qd-accent-soft');
    root.style.removeProperty('--qd-accent-text');
  }

  if (settings.enableBgBlur) {
    root.style.setProperty('--qd-panel-backdrop', 'blur(20px) saturate(145%)');
    if (settings.enableAccentColors) {
      const aStart = isDark ? 0.16 : 0.12;
      const aEnd = isDark ? 0.12 : 0.08;
      root.style.setProperty(
        '--qd-glass-tint',
        settings.accentStyle === 'gradient'
          ? `linear-gradient(${settings.accentAngle}deg, ${hexToRgba(c1, aStart)} 0%, ${hexToRgba(c2, aEnd)} 100%)`
          : `linear-gradient(135deg, ${hexToRgba(c1, aStart)} 0%, ${hexToRgba(c1, aEnd * 0.6)} 100%)`
      );
    } else {
      root.style.setProperty('--qd-glass-tint', 'none');
    }
  } else {
    root.style.setProperty('--qd-panel-backdrop', 'none');
    root.style.setProperty('--qd-glass-tint', 'none');
  }
}
