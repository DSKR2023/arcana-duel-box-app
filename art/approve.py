# Accept a generated picture: shrink it into assets/slides/<id>.webp, put it first in that game's slideshow, record the review.
#   python art/approve.py <name in art/_work/gen> <gameId> "<caption>" "<review notes>"
import sys, os, json, re
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
name, gid, cap, note = sys.argv[1:5]
src = os.path.join(HERE, '_work', 'gen', name + '.png')
os.makedirs(os.path.join(HERE, '_approved'), exist_ok=True)
Image.open(src).save(os.path.join(HERE, '_approved', gid + '_kv.png'))
rel = 'assets/slides/%s.webp' % gid
im = Image.open(src).convert('RGB'); w = 1100
im.resize((w, int(round(w * im.height / im.width))), Image.LANCZOS).save(os.path.join(ROOT, rel), 'WEBP', quality=80, method=6)
mp = os.path.join(ROOT, 'assets', 'slides', 'manifest.js')
s = open(mp, encoding='utf-8').read()
head = s[:s.index('(typeof window')]
body = s[s.index('ADB_SLIDES = {') + len('ADB_SLIDES = {'): s.rindex('};')]
entries = dict(re.findall(r'^\s*([a-z]+):\s*(\[.*\]),?\s*$', body, re.M))
entries[gid] = '[ {src:%s, cap:%s} ]' % (json.dumps(rel), json.dumps(cap, ensure_ascii=False))
out = head + "(typeof window !== 'undefined' ? window : self).ADB_SLIDES = {\n" + ',\n'.join('  %s: %s' % kv for kv in entries.items()) + '\n};\n'
open(mp, 'w', encoding='utf-8').write(out)
log = os.path.join(HERE, '_approved', 'LOG.md')
with open(log, 'a', encoding='utf-8') as f:
    f.write('\n## %s  ->  %s\n- %s\n' % (gid, rel, note))
old = os.path.join(ROOT, 'assets', 'slides', 'slide_1.webp')
if gid == 'slide' and os.path.exists(old):
    os.remove(old)
print('approved', rel, os.path.getsize(os.path.join(ROOT, rel)) // 1024, 'KB | slideshow entries:', ', '.join(entries))
