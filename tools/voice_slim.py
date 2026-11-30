# Makes slim copies of the voice files for the Web / phone build (speech does not need 44.1kHz / 128kbps).
#   python tools/voice_slim.py <voice dir (source)> <output dir> [--rate 24000]
# Converts each mp3 to mono 24kHz mp3 (about 1/3 of the size). Results are cached in dist/_voice_slim_cache (or --cache <dir>)
# so only new / changed files are converted. Anything that fails to convert is copied as it is.
# The files in the source voice dir are never modified. Needs: pip install soundfile librosa  (optional; build_web.js skips this if missing)
import sys, os, io, shutil, json, hashlib
import soundfile as sf
import librosa

src, out = sys.argv[1], sys.argv[2]
rate = 24000
if '--rate' in sys.argv:
    rate = int(sys.argv[sys.argv.index('--rate') + 1])
cache = sys.argv[sys.argv.index('--cache') + 1] if '--cache' in sys.argv else os.path.join(os.path.dirname(os.path.abspath(src)), 'dist', '_voice_slim_cache')
os.makedirs(cache, exist_ok=True)
os.makedirs(out, exist_ok=True)
before = after = conv = hit = fallback = 0
keep = set()
for f in sorted(os.listdir(src)):
    p = os.path.join(src, f)
    if not os.path.isfile(p):
        continue
    if not f.lower().endswith('.mp3'):
        shutil.copyfile(p, os.path.join(out, f))   # manifest.js / manifest.json / other formats
        continue
    sz = os.path.getsize(p)
    before += sz
    tag = hashlib.sha1((f + str(sz) + str(int(os.path.getmtime(p))) + str(rate)).encode()).hexdigest()[:10]
    cf = os.path.join(cache, f[:-4] + '.' + tag + '.mp3')
    keep.add(os.path.basename(cf))
    if not os.path.exists(cf):
        try:
            d, s = sf.read(p)
            if d.ndim > 1:
                d = d.mean(axis=1)
            if s != rate:
                d = librosa.resample(d, orig_sr=s, target_sr=rate)
            b = io.BytesIO()
            sf.write(b, d, rate, format='MP3')
            data = b.getvalue()
            if len(data) >= sz:          # not smaller: keep the original
                data = open(p, 'rb').read()
            open(cf, 'wb').write(data)
            conv += 1
        except Exception as e:
            shutil.copyfile(p, cf)
            fallback += 1
    else:
        hit += 1
    shutil.copyfile(cf, os.path.join(out, f))
    after += os.path.getsize(cf)
for f in os.listdir(cache):               # drop cache entries of files that no longer exist
    if f not in keep:
        os.remove(os.path.join(cache, f))
print('[voice-slim] %d files: %.1f MB -> %.1f MB  (converted %d, cached %d, copied as-is %d)' % (
    len(keep), before / 1048576, after / 1048576, conv, hit, fallback))
