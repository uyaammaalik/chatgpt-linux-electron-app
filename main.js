const { app, BrowserWindow, Tray, Menu, ipcMain, shell, Notification } = require('electron');
const path = require('path');
const Store = require('electron-store').default;
const isDev = process.env.NODE_ENV === 'development';

const store = new Store({ name: 'settings' });

let win;
let tray;

function createWindow() {
  const bounds = store.get('windowBounds') || { width: 1200, height: 800 };
  win = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    title: 'ChatGPT',
    show: false,
    icon: path.join(__dirname, 'build', 'icons', '512x512.png'), // see build/icons
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  });

  // Prevent navigation away from chat.openai.com — open external links in the default browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    // allow internal links (if ever) but open others externally
    if (url.startsWith('https://chat.openai.com')) return { action: 'allow' };
    shell.openExternal(url);
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('https://chat.openai.com')) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  // Load ChatGPT web
  win.loadURL('https://chat.openai.com/');

  win.once('ready-to-show', () => win.show());

  win.on('close', () => {
    // Persist bounds
    try {
      store.set('windowBounds', win.getBounds());
    } catch (err) {
      console.error('Failed to save window bounds', err);
    }
  });

  // Remove menu in production; keep in dev
  if (!isDev) win.removeMenu();
  else win.webContents.openDevTools();
}

// Single instance
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    createWindow();

    // Tray
    const iconPath = path.join(__dirname, 'build', 'icons', '128x128.png');
    tray = new Tray(iconPath);
    const contextMenu = Menu.buildFromTemplate([
      { label: 'Open ChatGPT', click: () => { if (win) win.show(); else createWindow(); } },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() }
    ]);
    tray.setToolTip('ChatGPT');
    tray.setContextMenu(contextMenu);
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}

// Basic IPC (exposed via preload; safe narrow surface)
ipcMain.on('notify', (event, { title, body }) => {
  new Notification({ title, body }).show();
});

