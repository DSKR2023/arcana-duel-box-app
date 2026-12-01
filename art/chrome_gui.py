# helpers to open / find Chrome windows (used with edge_gui)
import subprocess, os, time
from ctypes import wintypes
import ctypes
from edge_gui import *
EXE = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
def chrome_windows():
    out = subprocess.run(['tasklist', '/FI', 'IMAGENAME eq chrome.exe', '/FO', 'CSV', '/NH'], capture_output=True, text=True, errors='ignore').stdout
    ids = {int(l.split('","')[1]) for l in out.splitlines() if l.startswith('"chrome.exe')}
    res = []
    for h, t in windows(cls='Chrome_WidgetWin_1'):
        p = wintypes.DWORD(); u.GetWindowThreadProcessId(h, ctypes.byref(p))
        if p.value in ids:
            res.append((h, t))
    return res
def open_url(url, profile):
    subprocess.Popen([EXE, '--profile-directory=' + profile, '--new-window', url]); time.sleep(9)
