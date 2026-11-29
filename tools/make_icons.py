# Makes the PWA icons in icons/ from the character art.  usage: python tools/make_icons.py   (needs Pillow)
import os
from PIL import Image, ImageDraw, ImageFilter
root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
BG=(11,18,32);GOLD=(201,162,74);GOLD2=(232,201,120)
def face(name,size):
    im=Image.open(os.path.join(root,'assets',name+'_normal.webp')).convert('RGBA')
    bb=im.getchannel('A').point(lambda v:255 if v>40 else 0).getbbox()
    w=bb[2]-bb[0];h=bb[3]-bb[1];side=int(max(w*0.62,h*0.2));cx=(bb[0]+bb[2])//2;top=bb[1]-int(side*0.05)
    box=(cx-side//2,top,cx+side//2,top+side);crop=im.crop(box).resize((size,size),Image.LANCZOS)
    m=Image.new('L',(size,size),0);ImageDraw.Draw(m).ellipse((0,0,size-1,size-1),fill=255);out=Image.new('RGBA',(size,size),(0,0,0,0))
    bgc=Image.new('RGBA',(size,size),(24,38,66,255));bgc.alpha_composite(crop);out.paste(bgc,(0,0),m)
    d=ImageDraw.Draw(out);d.ellipse((1,1,size-2,size-2),outline=GOLD2,width=max(2,size//40));return out
def make(size,safe):
    S=size*4;img=Image.new('RGBA',(S,S),BG+(255,));d=ImageDraw.Draw(img)
    # soft glow + double gold frame
    g=Image.new('RGBA',(S,S),(0,0,0,0));ImageDraw.Draw(g).ellipse((S*.1,S*.1,S*.9,S*.9),fill=(201,162,74,70));img.alpha_composite(g.filter(ImageFilter.GaussianBlur(S//12)))
    inner=safe*S;off=(S-inner)/2   # the 4 faces live inside the safe zone (maskable icons are cropped to a circle/rounded square)
    cell=inner/2.18;gap=inner-2*cell
    for i,n in enumerate(['chrono','nox','gear','sion']):
        x=off+(i%2)*(cell+gap);y=off+(i//2)*(cell+gap);f=face(n,int(cell));img.alpha_composite(f,(int(x),int(y)))
    # ornament: small gold diamond in the centre
    c=S/2;r=S*0.045;d.polygon([(c,c-r),(c+r,c),(c,c+r),(c-r,c)],fill=GOLD2,outline=BG,width=max(2,S//200))
    fr=S*0.035
    if safe>0.7:d.rounded_rectangle((fr,fr,S-fr,S-fr),radius=S*0.16,outline=GOLD,width=max(4,S//90))
    return img.resize((size,size),Image.LANCZOS)
os.makedirs(os.path.join(root,'icons'),exist_ok=True)
for name,size,safe in [('icon-192.png',192,0.84),('icon-512.png',512,0.84),('icon-maskable-512.png',512,0.62),('apple-touch-icon.png',180,0.84),('favicon-32.png',32,0.9)]:
    make(size,safe).convert('RGB' if name.startswith('apple') else 'RGBA').save(os.path.join(root,'icons',name),optimize=True);print('wrote icons/'+name)
