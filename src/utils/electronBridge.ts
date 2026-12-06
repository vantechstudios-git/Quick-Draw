export interface ElectronOpenFileResult {
  name: string;
  path: string;
  ext: string;
  base64: string;
}

export interface ElectronClipboardImageResult {
  base64: string;
  mime: string;
  name?: string;
}

export interface ElectronAPI {
  isElectron: boolean;
  platform: string;
  minimizeWindow: () => Promise<void>;
  toggleMaximizeWindow: () => Promise<boolean>;
  isWindowMaximized: () => Promise<boolean>;
  closeWindow: () => Promise<void>;
  onMaximizedChange: (cb: (isMax: boolean) => void) => () => void;
  openImageDialog: () => Promise<ElectronOpenFileResult | null>;
  saveImageDialog: (payload: {
    defaultName: string;
    ext: string;
    base64: string;
  }) => Promise<{ canceled: boolean; filePath?: string }>;
  readClipboardImage?: () => Promise<ElectronClipboardImageResult | null>;
  getPendingOpenFiles?: () => Promise<ElectronOpenFileResult[]>;
  onOpenFile?: (cb: (file: ElectronOpenFileResult) => void) => () => void;
  notifyRendererReady?: () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

export function isElectronEnv(): boolean {
  return Boolean(window.electronAPI?.isElectron);
}

export async function blobToCanvas(blob: Blob): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = url;
    });
    const c = document.createElement('canvas');
    c.width = Math.max(1, img.naturalWidth || img.width);
    c.height = Math.max(1, img.naturalHeight || img.height);
    c.getContext('2d')!.drawImage(img, 0, 0);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function dataTransferToImageBlob(dt: DataTransfer | null): Blob | null {
  if (!dt) return null;
  if (dt.files && dt.files.length > 0) {
    for (let i = 0; i < dt.files.length; i++) {
      const f = dt.files[i];
      if (f.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif|svg|ico|avif)$/i.test(f.name)) {
        return f;
      }
    }
  }
  if (dt.items && dt.items.length > 0) {
    for (let i = 0; i < dt.items.length; i++) {
      const item = dt.items[i];
      if (item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) return f;
      }
    }
  }
  return null;
}

export async function readExternalClipboardImage(): Promise<{
  canvas: HTMLCanvasElement;
  name: string;
} | null> {
  // 1. Electron native clipboard (handles Windows Explorer files + bitmaps)
  if (window.electronAPI?.readClipboardImage) {
    try {
      const res = await window.electronAPI.readClipboardImage();
      if (res && res.base64) {
        const binary = atob(res.base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        const blob = new Blob([bytes], { type: res.mime || 'image/png' });
        const canvas = await blobToCanvas(blob);
        return { canvas, name: res.name || 'Zwischenablage' };
      }
    } catch {
      // Fallback to web Clipboard API
    }
  }

  // 2. Web Async Clipboard API
  if (navigator.clipboard && 'read' in navigator.clipboard) {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith('image/'));
        if (imgType) {
          const blob = await item.getType(imgType);
          const canvas = await blobToCanvas(blob);
          return { canvas, name: 'Zwischenablage' };
        }
      }
    } catch {
      // Clipboard read permission denied or empty
    }
  }

  return null;
}

export async function openFileUnified(): Promise<{
  name: string;
  ext: string;
  blob: Blob;
} | null> {
  if (window.electronAPI?.openImageDialog) {
    const res = await window.electronAPI.openImageDialog();
    if (!res) return null;
    const binary = atob(res.base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return {
      name: res.name,
      ext: res.ext,
      blob: new Blob([bytes]),
    };
  }

  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept =
      'image/png,image/jpeg,image/webp,image/bmp,image/gif,image/svg+xml,image/x-icon,image/avif,.qdproj';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
      resolve({ name: file.name, ext, blob: file });
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

export async function saveBlobUnified(blob: Blob, defaultName: string, ext: string): Promise<boolean> {
  if (window.electronAPI?.saveImageDialog) {
    const arrayBuffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    const base64 = btoa(binary);
    const res = await window.electronAPI.saveImageDialog({ defaultName, ext, base64 });
    return !res.canceled;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = defaultName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return true;
}
