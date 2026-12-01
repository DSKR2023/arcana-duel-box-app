# Makes "closer microphone" copies of voices that sound like they were spoken in a room. The ORIGINAL files are never changed.
#   python tools/voice_clean.py <voice source folder> [--out dist/_voice_clean] [--force]
# tools/voice_clean.json = {"シオン":{"strength":1.0},"ギア":{"strength":0.35}}  (character folder -> how strong, 0..1; delete an entry to switch it off)
# Steps per file: late-reverb suppression (spectral), a gentle expander for the tail between words, a small "boxiness" EQ cut with a
# little presence, and level matching toward the other characters. voice_sync.js uses the cleaned copy when it exists.
# Needs numpy, scipy, soundfile (pip). If they are missing, the originals are used.
import sys, os, json
import numpy as np
import soundfile as sf
from scipy.signal import stft, istft, lfilter, butter, sosfilt
from scipy.ndimage import uniform_filter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
VERSION = 2          # raise this to re-process everything after changing the method


def peaking(x, sr, f0, gain_db, q):
    a = 10 ** (gain_db / 40.0); w = 2 * np.pi * f0 / sr; al = np.sin(w) / (2 * q); c = np.cos(w)
    b = [1 + al * a, -2 * c, 1 - al * a]; den = [1 + al / a, -2 * c, 1 - al / a]
    return lfilter(np.array(b) / den[0], np.array(den) / den[0], x)


def speech_level(x, sr):
    n = int(sr * 0.02); m = len(x) // n
    if m < 3:
        return -20.0
    e = np.sqrt((x[:m * n].reshape(m, n) ** 2).mean(1)) + 1e-9
    db = 20 * np.log10(e); loud = db > np.percentile(db, 95) - 20
    return float(20 * np.log10(np.sqrt((e[loud] ** 2).mean())))


def dereverb(x, sr, s):
    nper, hop = 1024, 256
    _, _, X = stft(x, sr, nperseg=nper, noverlap=nper - hop)
    P = np.abs(X) ** 2
    Ps = lfilter([0.4], [1, -0.6], P, axis=1)                    # short time smoothing
    t60, td = 0.40, 0.045                                        # assumed room decay, and where "late" starts
    D = max(1, int(round(td * sr / hop)))
    decay = 10 ** (-6.0 * td / t60)
    R = np.zeros_like(P)
    R[:, D:] = decay * Ps[:, :-D]
    G = 1.0 - (1.4 * s) * R / (P + 1e-12)
    floor = 10 ** (-(14.0 * s) / 20.0)
    G = np.sqrt(np.clip(G, floor ** 2, 1.0))
    G = uniform_filter(G, size=(3, 3))                           # no "musical noise"
    _, y = istft(X * G, sr, nperseg=nper, noverlap=nper - hop)
    return y[:len(x)] if len(y) >= len(x) else np.pad(y, (0, len(x) - len(y)))


def expander(x, sr, s):
    n = max(1, int(sr * 0.005)); m = int(np.ceil(len(x) / n))
    pad = np.pad(x, (0, m * n - len(x)))
    e = np.sqrt((pad.reshape(m, n) ** 2).mean(1)) + 1e-9
    db = 20 * np.log10(e); thr = np.percentile(db, 95) - 32.0
    red = np.clip((thr - db) * 0.6, 0, 12.0 * s)                 # dB of reduction under the threshold
    g = np.empty_like(red); cur = 0.0
    for i, r in enumerate(red):                                  # opens fast (speech), closes slowly (no clicks)
        k = 0.7 if r < cur else 0.12
        cur += (r - cur) * k; g[i] = cur
    gain = 10 ** (-np.interp(np.arange(len(x)), np.arange(m) * n + n / 2, g) / 20.0)
    return x * gain


def clean(x, sr, s):
    lvl = speech_level(x, sr)
    y = sosfilt(butter(2, 70, 'highpass', fs=sr, output='sos'), x)
    y = dereverb(y, sr, s)
    y = expander(y, sr, s)
    y = peaking(y, sr, 380.0, -3.0 * s, 1.1)                     # boxy room colour
    y = peaking(y, sr, 3500.0, 2.0 * s, 0.8)                     # presence ("closer")
    target = lvl + max(0.0, -19.0 - lvl) * s                     # quiet voices are lifted toward the others
    y = y * 10 ** ((target - speech_level(y, sr)) / 20.0)
    peak = np.max(np.abs(y)) + 1e-9
    lim = 10 ** (-1.0 / 20.0)
    if peak > lim:                                               # soft limit only the top of the waveform
        knee = 0.7 * lim
        over = np.abs(y) > knee
        y[over] = np.sign(y[over]) * (knee + (lim - knee) * np.tanh((np.abs(y[over]) - knee) / (lim - knee)))
    return y


def run(src, out, force=False, quiet=False):
    cfg_path = os.path.join(HERE, 'voice_clean.json')
    if not os.path.exists(cfg_path):
        return 0
    cfg = json.load(open(cfg_path, encoding='utf-8'))
    done = kept = failed = 0
    os.makedirs(out, exist_ok=True)
    meta_path = os.path.join(out, '_settings.json')
    try:
        meta = json.load(open(meta_path, encoding='utf-8'))
    except Exception:
        meta = {}
    wanted = set()
    new_meta = {}
    for ch, c in cfg.items():
        s = float(c.get('strength', 0))
        base = os.path.join(src, ch)
        if s <= 0 or not os.path.isdir(base):
            continue
        tag = 'v%d-s%.2f' % (VERSION, s)
        new_meta[ch] = tag
        changed = meta.get(ch) != tag            # method or strength changed: process this character again
        for dirpath, _, files in os.walk(base):
            for f in files:
                if not f.lower().endswith(('.mp3', '.wav', '.ogg', '.flac')):
                    continue
                p = os.path.join(dirpath, f)
                rel = os.path.relpath(p, src)
                q = os.path.join(out, rel)       # a mirror of the source folder
                wanted.add(os.path.normcase(os.path.abspath(q)))
                if not force and not changed and os.path.exists(q) and os.path.getmtime(q) >= os.path.getmtime(p):
                    kept += 1
                    continue
                try:
                    x, sr = sf.read(p, always_2d=True)
                    y = clean(x.mean(axis=1), sr, s)
                    os.makedirs(os.path.dirname(q), exist_ok=True)
                    if os.path.splitext(q)[1].lower() == '.mp3':
                        sf.write(q, y, sr, format='MP3', compression_level=0.2, bitrate_mode='VARIABLE')
                    else:
                        sf.write(q, y, sr)
                    done += 1
                except Exception as e:
                    failed += 1
                    print('[voice-clean] failed: %s (%s)' % (rel, e))
    # remove cached files whose source (or setting) is gone
    for dirpath, _, files in os.walk(out):
        for f in files:
            q = os.path.normcase(os.path.abspath(os.path.join(dirpath, f)))
            if f != '_settings.json' and q not in wanted:
                os.remove(q)
    json.dump(new_meta, open(meta_path, 'w', encoding='utf-8'), ensure_ascii=False)
    if done or failed or not quiet:
        print('[voice-clean] processed %d, up to date %d, failed %d' % (done, kept, failed))
    return done


if __name__ == '__main__':
    a = sys.argv[1:]
    if not a:
        sys.exit('usage: python tools/voice_clean.py <voice source folder> [--out dir] [--force]')
    out = a[a.index('--out') + 1] if '--out' in a else os.path.join(ROOT, 'dist', '_voice_clean')
    run(a[0], out, force='--force' in a, quiet='--quiet' in a)
