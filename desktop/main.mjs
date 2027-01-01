import { app, BrowserWindow, dialog } from 'electron';
import path from 'node:path';
import { startServer } from '../server.mjs';

let server = null;
let shutdownStarted = false;

async function openGameWindow() {
  server = await startServer({
    host: '127.0.0.1',
    // Keep the origin stable so Chromium localStorage survives app restarts.
    // The .bat launcher uses 4177, so the desktop build has its own port.
    port: 4178,
    dataDirectory: path.join(app.getPath('userData'), 'data'),
  });

  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 980,
    minHeight: 640,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0d141a',
    title: 'Gate Construct',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.once('ready-to-show', () => window.show());
  await window.loadURL(server.url);
}

app.setAppUserModelId('com.gateconstruct.desktop');

app.whenReady().then(openGameWindow).catch(async error => {
  await dialog.showMessageBox({
    type: 'error',
    title: 'Gate Construct',
    message: 'Gate Construct could not start.',
    detail: error?.stack || String(error),
  });
  app.quit();
});

app.on('window-all-closed', () => app.quit());

app.on('before-quit', event => {
  if (!server || shutdownStarted) return;
  event.preventDefault();
  shutdownStarted = true;
  server.close().finally(() => {
    server = null;
    app.quit();
  });
});

