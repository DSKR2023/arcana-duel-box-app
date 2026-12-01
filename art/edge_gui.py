# Small helpers to drive the user's ALREADY OPEN Edge window by screen control (no debug port exists on a normal Edge profile).
# Rules (agreed with the user): bring the window to the front when needed; never fight the user or another project for the keyboard/mouse:
# if the user's input was seen recently (idle < MIN_IDLE s) wait; if input appears during an action, stop and wait again.
# Windows only (ctypes + Pillow). usage: from edge_gui import *
import ctypes, time, os, subprocess, json
from ctypes import wintypes
from PIL import ImageGrab
try: ctypes.windll.shcore.SetProcessDpiAwareness(2)   # physical pixels everywhere (screenshots and clicks agree)
except Exception: pass
u = ctypes.windll.user32
k = ctypes.windll.kernel32
MIN_IDLE = 3.0
HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.path.join(HERE, '_work'); os.makedirs(WORK, exist_ok=True)

class LASTINPUTINFO(ctypes.Structure):
    _fields_ = [('cbSize', wintypes.UINT), ('dwTime', wintypes.DWORD)]

def idle_seconds():
    li = LASTINPUTINFO(); li.cbSize = ctypes.sizeof(li)
    u.GetLastInputInfo(ctypes.byref(li))
    return (k.GetTickCount() - li.dwTime) / 1000.0

def wait_idle(min_idle=MIN_IDLE, timeout=600):
    """Wait until the user has not touched the mouse/keyboard for min_idle seconds."""
    t0 = time.time()
    while idle_seconds() < min_idle:
        if time.time() - t0 > timeout: raise TimeoutError('the user keeps using the PC')
        time.sleep(0.5)

def windows(substr=None, cls='Chrome_WidgetWin_1'):
    out = []
    @ctypes.WINFUNCTYPE(ctypes.c_bool, wintypes.HWND, wintypes.LPARAM)
    def cb(h, l):
        if u.IsWindowVisible(h):
            n = u.GetWindowTextLengthW(h)
            if n:
                b = ctypes.create_unicode_buffer(n + 1); u.GetWindowTextW(h, b, n + 1)
                c = ctypes.create_unicode_buffer(64); u.GetClassNameW(h, c, 64)
                if (cls is None or c.value == cls) and (substr is None or substr in b.value):
                    out.append((h, b.value))
        return True
    u.EnumWindows(cb, 0)
    return out

def edge_windows():
    return [(h, t) for h, t in windows() if t.endswith('Microsoft​ Edge') or t.endswith('Microsoft Edge')]

def title(h):
    n = u.GetWindowTextLengthW(h); b = ctypes.create_unicode_buffer(n + 1); u.GetWindowTextW(h, b, n + 1); return b.value

def rect(h):
    r = wintypes.RECT(); u.GetWindowRect(h, ctypes.byref(r)); return (r.left, r.top, r.right, r.bottom)

def focus(h):
    if u.IsIconic(h): u.ShowWindow(h, 9)      # SW_RESTORE
    u.keybd_event(0x12, 0, 0, 0); u.keybd_event(0x12, 0, 2, 0)   # a tap on ALT lets SetForegroundWindow succeed
    u.SetForegroundWindow(h); time.sleep(0.4)
    return u.GetForegroundWindow() == h

def shot(path, h=None):
    box = rect(h) if h else None
    im = ImageGrab.grab(bbox=box, all_screens=True); im.save(path); return im.size

def click(x, y, right=False, double=False):
    u.SetCursorPos(int(x), int(y)); time.sleep(0.08)
    d, up = (0x08, 0x10) if right else (0x02, 0x04)
    for _ in range(2 if double else 1):
        u.mouse_event(d, 0, 0, 0, 0); u.mouse_event(up, 0, 0, 0, 0); time.sleep(0.06)

VK = {'ctrl': 0x11, 'shift': 0x10, 'alt': 0x12, 'enter': 0x0D, 'tab': 0x09, 'esc': 0x1B, 'end': 0x23, 'home': 0x24, 'pgdn': 0x22, 'pgup': 0x21, 'f6': 0x75}
def keys(*combo):
    ks = [VK[c] if c in VK else ord(c.upper()) for c in combo]
    for v in ks: u.keybd_event(v, 0, 0, 0); time.sleep(0.03)
    for v in reversed(ks): u.keybd_event(v, 0, 2, 0); time.sleep(0.03)

def set_clipboard(text):
    p = os.path.join(WORK, '_clip.txt'); open(p, 'w', encoding='utf-8').write(text)
    subprocess.run(['powershell', '-NoProfile', '-Command', f"Set-Clipboard -Value (Get-Content -Raw -Encoding UTF8 '{p}')"], check=True)

def paste(text):
    set_clipboard(text); time.sleep(0.2); keys('ctrl', 'v'); time.sleep(0.4)

def user_moved(since_tick):
    """True if the user touched the mouse/keyboard after our last action (compare GetLastInputInfo)."""
    li = LASTINPUTINFO(); li.cbSize = ctypes.sizeof(li); u.GetLastInputInfo(ctypes.byref(li)); return li.dwTime != since_tick

ORIGIN_X = u.GetSystemMetrics(76)   # left edge of the virtual screen (negative when a monitor sits left of the main one)
def click_img(x, y, **kw):
    """click at a coordinate read from a screenshot made with shot() without a window (full virtual screen)."""
    click(x + ORIGIN_X, y, **kw)
def shot_edge(path, h):
    """screenshot of the window area only (file coordinates = window coordinates; use click_win)."""
    r = rect(h); full = ImageGrab.grab(all_screens=True)
    ox = u.GetSystemMetrics(76); oy = u.GetSystemMetrics(77)
    box = (max(0, r[0] - ox), max(0, r[1] - oy), min(full.width, r[2] - ox), min(full.height, r[3] - oy))
    full.crop(box).save(path); return box
def click_win(h, x, y, **kw):
    r = rect(h); click(r[0] + x, r[1] + y, **kw)
