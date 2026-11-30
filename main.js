// Electron entry point: opens index.html in a desktop window (used by "npm start" and by the packaged exe)
// Invite links for the desktop app look like  arcanaduel://j/K7QM2XJ9PA : the browser asks "open ARCANA DUEL BOX?", this app starts
// (or comes to the front) and joins that room by itself.
const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');
// P2P: let two PCs on the same network see each other's real IPs (Chromium hides them behind mDNS names by default)
app.commandLine.appendSwitch('disable-features', 'WebRtcHideLocalIpsWithMdns');
// BGM: allow audio to start without a prior click inside the window
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

// voices: copy new files from the voice folder into voice/ while the app runs (the game re-reads the list every ~20 s)
try { require('./tools/voice_sync').watch(); } catch (e) { /* no voice folder here: the game just stays silent */ }

const PROTO = 'arcanaduel';
let win = null, pendingRoom = null;
const roomFrom = (list) => {
  for (const a of list || []) {
    const m = /^arcanaduel:\/\/j\/([A-Za-z0-9]{6,16})\/?$/i.exec(String(a).trim());
    if (m) return m[1].toUpperCase();
  }
  return null;
};
// register the arcanaduel:// link type for this user (Windows registry / macOS); harmless to repeat
try {
  if (process.defaultApp) { if (process.argv.length >= 2) app.setAsDefaultProtocolClient(PROTO, process.execPath, [path.resolve(process.argv[1])]); }
  else app.setAsDefaultProtocolClient(PROTO);
} catch (e) { /* not fatal: links just won't open the app */ }

function joinRoom(room) {        // the page reads #j=ROOM (see joinFromHash in js/app.js)
  if (!win) { pendingRoom = room; return; }
  win.webContents.executeJavaScript('location.hash=' + JSON.stringify('#j=' + room)).catch(() => {});
}
function createWindow() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({ width: 1280, height: 800, minWidth: 360, minHeight: 520, backgroundColor: '#0b1220', autoHideMenuBar: true, title: 'ARCANA DUEL BOX',
    webPreferences: { contextIsolation: true, sandbox: true } });
  win.on('closed', () => { win = null; });
  // links to web pages (e.g. the download page of a newer version) open in the normal browser
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//i.test(url)) { shell.openExternal(url); return { action: 'deny' }; } return { action: 'allow' }; });
  if (pendingRoom) { win.loadFile('index.html', { hash: 'j=' + pendingRoom }); pendingRoom = null; }
  else win.loadFile('index.html');
}

// one window only: a second launch (e.g. from an invite link) hands its link to the running window
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (e, argv) => {
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
    const r = roomFrom(argv); if (r) joinRoom(r);
  });
  app.on('open-url', (e, url) => { e.preventDefault(); const r = roomFrom([url]); if (r) joinRoom(r); });   // macOS
  app.whenReady().then(() => { pendingRoom = roomFrom(process.argv); createWindow(); });
  app.on('window-all-closed', () => app.quit());
}
