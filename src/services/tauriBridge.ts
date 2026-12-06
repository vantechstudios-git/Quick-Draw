import type {
  ElectronAPI,
  ElectronClipboardImageResult,
  ElectronOpenFileResult,
} from '../utils/electronBridge';

type UnlistenFn = () => void;

interface TauriEvent<T> {
  event: string;
  id: number;
  payload: T;
}

interface TauriGlobal {
  core?: {
    invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
  };
  event?: {
    listen: <T = unknown>(
      event: string,
      handler: (event: TauriEvent<T>) => void
    ) => Promise<UnlistenFn>;
  };
}

interface TauriInternals {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
  transformCallback?: <T = unknown>(callback: (response: T) => void, once?: boolean) => number;
  unregisterCallback?: (id: number) => void;
}

declare global {
  interface Window {
    __TAURI__?: TauriGlobal;
    __TAURI_INTERNALS__?: TauriInternals;
  }
}

export function isTauriEnv(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.__TAURI_INTERNALS__ || window.__TAURI__)
  );
}

function detectNodeStylePlatform(): string {
  const navPlatform = (navigator.platform || navigator.userAgent || '').toLowerCase();
  if (navPlatform.includes('win')) return 'win32';
  if (navPlatform.includes('mac')) return 'darwin';
  return 'linux';
}

async function tauriInvoke<T = unknown>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (window.__TAURI__?.core?.invoke) {
    return window.__TAURI__.core.invoke<T>(cmd, args);
  }
  if (window.__TAURI_INTERNALS__?.invoke) {
    return window.__TAURI_INTERNALS__.invoke<T>(cmd, args);
  }
  throw new Error(`Tauri runtime unavailable for command: ${cmd}`);
}

async function tauriListen<T = unknown>(
  eventName: string,
  handler: (payload: T) => void
): Promise<UnlistenFn> {
  if (window.__TAURI__?.event?.listen) {
    return window.__TAURI__.event.listen<T>(eventName, (ev) => {
      handler(ev.payload);
    });
  }

  const internals = window.__TAURI_INTERNALS__;
  if (internals?.invoke && internals.transformCallback) {
    const cbId = internals.transformCallback<TauriEvent<T>>((ev) => {
      handler(ev.payload);
    });
    const eventId = await internals.invoke<number>('plugin:event|listen', {
      event: eventName,
      target: { kind: 'Any' },
      handler: cbId,
    });
    return () => {
      internals.unregisterCallback?.(cbId);
      void internals.invoke('plugin:event|unlisten', {
        event: eventName,
        eventId,
      });
    };
  }

  return () => {};
}

export function installTauriBridge(): void {
  if (typeof window === 'undefined') return;
  if (window.electronAPI) return;
  if (!isTauriEnv()) return;

  const maxSubscribers = new Set<(isMax: boolean) => void>();
  const openFileSubscribers = new Set<(file: ElectronOpenFileResult) => void>();

  const maxListenerReady = tauriListen<boolean>('window:maximized-change', (isMax) => {
    for (const cb of maxSubscribers) {
      cb(isMax);
    }
  }).catch(() => {});

  const openFileListenerReady = tauriListen<ElectronOpenFileResult>('app:open-file', (file) => {
    for (const cb of openFileSubscribers) {
      cb(file);
    }
  }).catch(() => {});

  const api: ElectronAPI = {
    isElectron: true,
    platform: detectNodeStylePlatform(),

    minimizeWindow: () => tauriInvoke<void>('window_minimize'),

    toggleMaximizeWindow: () => tauriInvoke<boolean>('window_toggle_maximize'),

    isWindowMaximized: () => tauriInvoke<boolean>('window_is_maximized'),

    closeWindow: () => tauriInvoke<void>('window_close'),

    onMaximizedChange: (callback) => {
      maxSubscribers.add(callback);
      void maxListenerReady;
      return () => {
        maxSubscribers.delete(callback);
      };
    },

    openImageDialog: () => tauriInvoke<ElectronOpenFileResult | null>('dialog_open_image'),

    saveImageDialog: (payload) =>
      tauriInvoke<{ canceled: boolean; filePath?: string }>('dialog_save_image', {
        defaultName: payload.defaultName,
        ext: payload.ext,
        base64: payload.base64,
      }),

    readClipboardImage: () => tauriInvoke<ElectronClipboardImageResult | null>('clipboard_read_image'),

    getPendingOpenFiles: () => tauriInvoke<ElectronOpenFileResult[]>('app_get_pending_open_files'),

    onOpenFile: (callback) => {
      openFileSubscribers.add(callback);
      return () => {
        openFileSubscribers.delete(callback);
      };
    },

    notifyRendererReady: () => {
      void openFileListenerReady.finally(() => {
        void tauriInvoke<void>('app_renderer_ready');
      });
    },
  };

  window.electronAPI = api;
}
