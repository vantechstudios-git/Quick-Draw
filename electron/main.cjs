const { app, BrowserWindow, ipcMain, dialog, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');

const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  let mainWindow = null;
  let pendingFilesToOpen = [];
  let isRendererReady = false;

  const ALLOWED_EXTS = new Set([
    'png',
    'jpg',
    'jpeg',
    'webp',
    'bmp',
    'gif',
    'svg',
    'ico',
    'avif',
    'qdproj',
  ]);

  function tryReadFilePayload(filePath) {
    if (!filePath) return null;
    const clean = filePath.replace(/^"|"$/g, '').replace(/\0/g, '').trim();
    if (!clean) return null;
    try {
      if (!fs.existsSync(clean)) return null;
      const stat = fs.statSync(clean);
      if (!stat.isFile()) return null;
    } catch {
      return null;
    }
    const ext = path.extname(clean).toLowerCase().replace('.', '');
    if (!ALLOWED_EXTS.has(ext)) return null;

    try {
      const buf = fs.readFileSync(clean);
      return {
        name: path.basename(clean),
        path: clean,
        ext,
        base64: buf.toString('base64'),
      };
    } catch {
      return null;
    }
  }

  function extractFilesFromArgs(argv, workingDir) {
    const files = [];
    if (!Array.isArray(argv)) return files;
    for (const arg of argv) {
      if (!arg || typeof arg !== 'string') continue;
      const trimmed = arg.replace(/^"|"$/g, '').trim();
      if (!trimmed || trimmed.startsWith('-')) continue;
      const lower = trimmed.toLowerCase();
      if (
        trimmed === '.' ||
        lower === 'electron' ||
        lower.endsWith('electron.exe') ||
        lower.endsWith('quick draw.exe') ||
        lower.endsWith('quickdraw.exe') ||
        lower.endsWith('main.cjs')
      ) {
        continue;
      }
      const fullPath = path.isAbsolute(trimmed)
        ? trimmed
        : workingDir
          ? path.resolve(workingDir, trimmed)
          : path.resolve(trimmed);
      const payload = tryReadFilePayload(fullPath);
      if (payload) {
        files.push(payload);
      }
    }
    return files;
  }

  function sendOrQueueFile(filePayload) {
    if (!filePayload) return;
    if (isRendererReady && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('app:open-file', filePayload);
    } else {
      pendingFilesToOpen.push(filePayload);
    }
  }

  function resolveWindowIcon() {
    const iconFile = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
    const candidates = [
      path.join(__dirname, 'icons', iconFile),
      path.join(__dirname, '../dist', iconFile),
      path.join(__dirname, '../public', iconFile),
    ];
    return candidates.find((p) => fs.existsSync(p));
  }

  function createWindow() {
    const iconPath = resolveWindowIcon();
    mainWindow = new BrowserWindow({
      width: 1440,
      height: 900,
      minWidth: 960,
      minHeight: 620,
      frame: false,
      autoHideMenuBar: true,
      backgroundColor: '#141414',
      ...(iconPath ? { icon: iconPath } : {}),
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    });

    mainWindow.setMenuBarVisibility(false);

    const devUrl = process.env.ELECTRON_START_URL;
    if (devUrl) {
      mainWindow.loadURL(devUrl);
    } else if (!app.isPackaged && fs.existsSync(path.join(__dirname, '../dist/index.html'))) {
      mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
    } else if (!app.isPackaged) {
      mainWindow.loadURL('http://localhost:3000');
    } else {
      mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
    }

    mainWindow.on('maximize', () => {
      mainWindow?.webContents.send('window:maximized-change', true);
    });
    mainWindow.on('unmaximize', () => {
      mainWindow?.webContents.send('window:maximized-change', false);
    });

    mainWindow.on('closed', () => {
      mainWindow = null;
      isRendererReady = false;
    });
  }

  // Handle second instance launch: bring current window to front and open files as tabs
  app.on('second-instance', (_event, commandLine, workingDirectory) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
    const files = extractFilesFromArgs(commandLine, workingDirectory);
    for (const f of files) {
      sendOrQueueFile(f);
    }
  });

  // Handle macOS file open events
  app.on('open-file', (event, filePath) => {
    event.preventDefault();
    const payload = tryReadFilePayload(filePath);
    if (payload) {
      sendOrQueueFile(payload);
    }
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    const initialFiles = extractFilesFromArgs(process.argv, process.cwd());
    for (const f of initialFiles) {
      sendOrQueueFile(f);
    }

    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  // Pending open files query and renderer ready handshake
  ipcMain.handle('app:get-pending-open-files', () => {
    const list = [...pendingFilesToOpen];
    pendingFilesToOpen = [];
    return list;
  });

  ipcMain.on('app:renderer-ready', () => {
    isRendererReady = true;
    if (mainWindow && !mainWindow.isDestroyed() && pendingFilesToOpen.length > 0) {
      const list = [...pendingFilesToOpen];
      pendingFilesToOpen = [];
      for (const f of list) {
        mainWindow.webContents.send('app:open-file', f);
      }
    }
  });

  // Window Controls
  ipcMain.handle('window:minimize', () => {
    mainWindow?.minimize();
  });

  ipcMain.handle('window:toggle-maximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    } else {
      mainWindow.maximize();
      return true;
    }
  });

  ipcMain.handle('window:is-maximized', () => {
    return mainWindow ? mainWindow.isMaximized() : false;
  });

  ipcMain.handle('window:close', () => {
    mainWindow?.close();
  });

  // Native File Open Dialog
  ipcMain.handle('dialog:open-image', async () => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Bild oder Quick Draw Projekt öffnen',
      properties: ['openFile'],
      filters: [
        {
          name: 'Bilder & Quick Draw Projekte',
          extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'svg', 'ico', 'avif', 'qdproj'],
        },
        { name: 'Alle Dateien', extensions: ['*'] },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) return null;

    const filePath = result.filePaths[0];
    return tryReadFilePayload(filePath);
  });

  // Native File Save Dialog
  ipcMain.handle('dialog:save-image', async (_event, payload) => {
    if (!mainWindow) return { canceled: true };
    const { defaultName, ext, base64 } = payload;

    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Bild speichern / exportieren',
      defaultPath: defaultName || `quick-draw-export.${ext || 'png'}`,
      filters: [
        { name: `${(ext || 'png').toUpperCase()} Datei`, extensions: [ext || 'png'] },
        { name: 'Alle Dateien', extensions: ['*'] },
      ],
    });

    if (result.canceled || !result.filePath) {
      return { canceled: true };
    }

    const buffer = Buffer.from(base64, 'base64');
    fs.writeFileSync(result.filePath, buffer);
    return { canceled: false, filePath: result.filePath };
  });

  // Native Clipboard Image & Explorer File Reader
  const IMAGE_MIME_BY_EXT = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    bmp: 'image/bmp',
    gif: 'image/gif',
    svg: 'image/svg+xml',
    ico: 'image/x-icon',
    avif: 'image/avif',
  };

  function tryReadClipboardImagePath(filePath) {
    if (!filePath) return null;
    const clean = filePath.replace(/\0/g, '').trim();
    if (!clean || !fs.existsSync(clean)) return null;
    const ext = path.extname(clean).toLowerCase().replace('.', '');
    const mime = IMAGE_MIME_BY_EXT[ext];
    if (!mime) return null;
    const buf = fs.readFileSync(clean);
    return {
      base64: buf.toString('base64'),
      mime,
      name: path.basename(clean),
    };
  }

  ipcMain.handle('clipboard:read-image', () => {
    try {
      // 1. Windows Explorer copied file (FileNameW)
      const fileNameW = clipboard.readBuffer('FileNameW');
      if (fileNameW && fileNameW.length > 0) {
        const decoded = fileNameW.toString('utf16le').split('\0')[0];
        const fileResult = tryReadClipboardImagePath(decoded);
        if (fileResult) return fileResult;
      }

      // 2. Windows DROPFILES (CF_HDROP) fallback
      const hdrop = clipboard.readBuffer('CF_HDROP');
      if (hdrop && hdrop.length > 20) {
        const offset = hdrop.readUInt32LE(0);
        const isWide = hdrop.readUInt32LE(16) !== 0;
        if (offset < hdrop.length) {
          const raw = hdrop.subarray(offset);
          const decoded = isWide
            ? raw.toString('utf16le').split('\0')[0]
            : raw.toString('utf8').split('\0')[0];
          const fileResult = tryReadClipboardImagePath(decoded);
          if (fileResult) return fileResult;
        }
      }

      // 3. Linux / macOS file URI list
      const uriList = clipboard.read('text/uri-list');
      if (uriList) {
        const firstUri = uriList.split(/\r?\n/).find((l) => l.startsWith('file://'));
        if (firstUri) {
          const filePath = decodeURIComponent(
            firstUri.replace(/^file:\/\/\/?/, process.platform === 'win32' ? '' : '/')
          );
          const fileResult = tryReadClipboardImagePath(filePath);
          if (fileResult) return fileResult;
        }
      }

      // 4. Native Bitmap Image (Screenshots, Copy Image from Browser, etc.)
      const img = clipboard.readImage();
      if (img && !img.isEmpty()) {
        return {
          base64: img.toPNG().toString('base64'),
          mime: 'image/png',
          name: 'Zwischenablage.png',
        };
      }
    } catch {
      // Fallback cleanly to null
    }
    return null;
  });
}
