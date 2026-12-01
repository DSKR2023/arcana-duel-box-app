# One ChatGPT image request in the SAME chat, in the user's already-open Edge, then download the result.
#   python art/gen_image.py <prompt.txt> <output_name>      -> art/_work/gen/<output_name>.png (+ _view.png)
# Safety: types only when (a) the user is idle, (b) the foreground window is that Edge window, (c) the address bar shows the
# chat id in art/chat_url.txt. If another window/person takes over, it waits and checks again; it never types blind.
import sys, os, time, glob, shutil, subprocess, ctypes
from ctypes import wintypes
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import edge_gui as g
from PIL import Image, ImageChops, ImageStat
sys.stdout.reconfigure(encoding='utf-8')
HERE = os.path.dirname(os.path.abspath(__file__))
CHAT_ID = open(os.path.join(HERE, 'chat_url.txt')).read().strip().rsplit('/', 1)[-1]
GEN = os.path.join(HERE, '_work', 'gen'); os.makedirs(GEN, exist_ok=True)
DL = os.path.expanduser('~/Downloads')
BTN = (1596, 932, 1636, 972)        # the round button right of the input box (voice icon when idle, stop square while generating)

def clip_get():
    r = subprocess.run(['powershell', '-NoProfile', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Clipboard -Raw'], capture_output=True)
    return r.stdout.decode('utf-8', 'replace').rstrip('\r\n')

def edge():
    ws = g.edge_windows()
    if not ws:
        raise SystemExit('ABORT: no Edge window')
    return ws[0][0]

def ready(h, idle=3.0):
    """wait until the user is idle and our Edge window is in front"""
    for _ in range(20):
        g.wait_idle(idle, 900)
        if g.u.GetForegroundWindow() != h and ours(h):
            g.keys('esc'); time.sleep(0.6)          # close Edge's own popup first
        if g.u.GetForegroundWindow() == h or g.focus(h):
            return
        time.sleep(3)
    raise SystemExit('ABORT: could not bring Edge to the front')

def ours(h):
    """True when the focus is on our Edge window, or on one of ITS OWN popups (download bubble: same process, empty title)."""
    f = g.u.GetForegroundWindow()
    if f == h:
        return True
    a, b = ctypes.wintypes.DWORD(), ctypes.wintypes.DWORD()
    g.u.GetWindowThreadProcessId(f, ctypes.byref(a)); g.u.GetWindowThreadProcessId(h, ctypes.byref(b))
    return a.value == b.value and g.title(f) == ''

def front(h):
    if not ours(h):
        raise SystemExit('ABORT: another window took the focus (yielding)')

def current_url(h):
    front(h); g.keys('ctrl', 'l'); time.sleep(0.4); g.keys('ctrl', 'c'); time.sleep(0.5)
    u = clip_get(); g.keys('esc'); time.sleep(0.2); g.keys('esc'); time.sleep(0.4)
    return u

def ensure_chat(h):
    """bring up the tab used for the pictures: the 3rd pinned ChatGPT tab first (another tab can hold a stale copy of the same chat)."""
    for x in (277, 208, 139):
        ready(h, 2.0); g.keys('esc'); time.sleep(0.5); g.click_win(h, x, 25); time.sleep(2.0)
        if CHAT_ID in current_url(h):
            return
    raise SystemExit('ABORT: the chat tab was not found')

def grab(h, box=None):
    p = os.path.join(HERE, '_work', '_poll.png'); g.shot_edge(p, h); im = Image.open(p).convert('RGB')
    return im.crop(box) if box else im

def same(a, b):
    return sum(ImageStat.Stat(ImageChops.difference(a, b)).mean) / 3 < 7

def main(prompt_file, name, attach=None, text_out=None):
    prompt = open(prompt_file, encoding='utf-8').read().strip()
    g.wait_idle(45, 900)            # start only when the user has clearly stepped away (45 s without mouse / keyboard)
    h = edge()
    saved = clip_get()
    try:
        ensure_chat(h)
        g.keys('esc'); time.sleep(0.8)                  # close an open image viewer, if any
        ready(h, 2.0)
        g.click_win(h, 560, 520); time.sleep(0.3); g.keys('end'); time.sleep(1.0)
        idle_btn = grab(h, BTN)
        ready(h, 2.0); front(h)
        if attach:                                      # '+' -> 'add photos and files' -> the Windows file dialog
            g.click_win(h, 734, 952); time.sleep(1.5); g.click_win(h, 836, 476); time.sleep(2.5)
            if g.title(g.u.GetForegroundWindow()) not in ('開く', 'Open'):
                raise SystemExit('ABORT: the file dialog did not open')
            g.paste(os.path.abspath(attach)); time.sleep(0.4); g.keys('enter'); time.sleep(6.0)
            front(h)
        else:
            g.click_win(h, 1000, 952); time.sleep(0.6)
        g.paste(prompt); time.sleep(1.2)
        front(h)
        if same(grab(h, BTN), idle_btn):
            raise SystemExit('ABORT: the text did not arrive in the input box')
        g.keys('enter'); t0 = time.time()
        time.sleep(45)
        while True:
            if time.time() - t0 > 420:
                raise SystemExit('ABORT: timed out waiting for the picture')
            if g.u.GetForegroundWindow() == h and same(grab(h, BTN), idle_btn):
                time.sleep(6)
                if same(grab(h, BTN), idle_btn):
                    break
            elif g.u.GetForegroundWindow() != h and g.idle_seconds() > 20:
                g.focus(h)
            time.sleep(8)
        print('generated in', int(time.time() - t0), 's')
        ready(h); g.click_win(h, 560, 520); time.sleep(0.3); g.keys('end'); time.sleep(2.0)
        shutil.copy(os.path.join(HERE, '_work', '_poll.png'), os.path.join(GEN, name + '_chat.png'))
        g.shot_edge(os.path.join(GEN, name + '_chat.png'), h)
        if text_out:
            ready(h, 2.0); g.set_clipboard('(waiting)'); time.sleep(0.3); g.click_win(h, 714, 797); time.sleep(1.5)
            ans = clip_get()
            if len(ans) < 100 or ans.strip() == prompt:
                raise SystemExit('ABORT: could not copy the answer (see %s_chat.png)' % name)
            open(text_out, 'w', encoding='utf-8').write(ans)
            print('answer saved', text_out, len(ans), 'chars')
        else:
            download(h, name)
    finally:
        if saved:
            g.set_clipboard(saved)

def download(h, name):
    before = set(glob.glob(DL + '/*'))
    ready(h, 2.0); g.click_win(h, 1000, 600); time.sleep(3.0)       # open the picture
    ready(h, 2.0); g.click_win(h, 1535, 133); time.sleep(5.0)       # download arrow
    new = [f for f in set(glob.glob(DL + '/*')) - before]
    if not new:                                             # pictures from a series show a menu first: 'download this picture'
        ready(h, 1.5); g.click_win(h, 1352, 197); time.sleep(6.0)
        new = [f for f in set(glob.glob(DL + '/*')) - before]
    if not any(f.lower().endswith('.png') for f in new):
        if any(f.endswith('.crdownload') for f in new):
            ready(h, 1.5); g.click_win(h, 1396, 252); time.sleep(4.0)   # Edge asks: 'save'
            new = [f for f in set(glob.glob(DL + '/*')) - before]
    front(h); g.keys('esc'); time.sleep(0.8); g.keys('esc'); time.sleep(0.8)
    pngs = sorted([f for f in new if f.lower().endswith('.png')], key=os.path.getmtime)
    if not pngs:
        raise SystemExit('ABORT: no picture was downloaded (see %s_chat.png)' % name)
    out = os.path.join(GEN, name + '.png'); shutil.copy(pngs[-1], out)
    im = Image.open(out); w = 1100
    im.convert('RGB').resize((w, int(w * im.height / im.width))).save(os.path.join(GEN, name + '_view.png'))
    print('saved', out, im.size)

def download_only(name):
    """the picture is already the last thing in the chat: only fetch it (no new request is sent)."""
    g.wait_idle(45, 900); h = edge(); saved = clip_get()
    try:
        ensure_chat(h); g.keys('esc'); time.sleep(0.8)
        ready(h, 2.0); g.click_win(h, 560, 520); time.sleep(0.3); g.keys('end'); time.sleep(2.0)
        g.shot_edge(os.path.join(GEN, name + '_chat.png'), h)
        download(h, name)
    finally:
        if saved:
            g.set_clipboard(saved)

if __name__ == '__main__':
    if sys.argv[1] == '--ask':                                   # --ask prompt.txt name attach.png answer.md
        main(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5])
    elif sys.argv[1] == '--download':
        download_only(sys.argv[2])
    else:
        main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
