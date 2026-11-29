// Electron entry point: opens index.html in a desktop window (used by "npm start" and by the packaged exe)
const { app, BrowserWindow, Menu } = require('electron');
// P2P: let two PCs on the same network see each other's real IPs (Chromium hides them behind mDNS names by default)
app.commandLine.appendSwitch('disable-features', 'WebRtcHideLocalIpsWithMdns');
// BGM: allow audio to start without a prior click inside the window
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
function createWindow() {
  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({ width: 1280, height: 800, minWidth: 360, minHeight: 520, backgroundColor: '#0b1220', autoHideMenuBar: true, title: 'ARCANA DUEL BOX',
    webPreferences: { contextIsolation: true, sandbox: true } });
  win.loadFile('index.html');
}
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
