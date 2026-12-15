# Generates js/dragon_px.js (the Dragon pixel sprites). Usage: python3 tools/dragon_px_gen.py /tmp/spec.json js/dragon_px.js
import math, json, sys
from PIL import Image, ImageDraw
PAL = {'.':None,'k':'#1f0705','v':'#3d0b10','m':'#6e1518','n':'#a02a1c','o':'#d04e26','r':'#ff9440',
 'b':'#6a2410','c':'#b85424','d':'#f0a04a','h':'#f3e2b8','g':'#b89a6e','y':'#ffcf5a','w':'#fff4d0',
 's':'#5a160e','t':'#9a2c14','u':'#d0482a','e':'#ffe066',
 'A':'#5e1618','B':'#8a3a1a','S':'#5e1a10','G':'#8f7656','Y':'#b27022',
 'q':'#2b1712','x':'#47291d','z':'#6b4130','Q':'#1f110d'}
def pol(p, ang, L): a=math.radians(ang); return (p[0]+math.cos(a)*L, p[1]+math.sin(a)*L)
def lerp(a,b,t): return a+(b-a)*t
def quad(p0,c,p1,n=10): return [((1-t)**2*p0[0]+2*(1-t)*t*c[0]+t*t*p1[0], (1-t)**2*p0[1]+2*(1-t)*t*c[1]+t*t*p1[1]) for t in [i/n for i in range(n+1)]]
class G:
  def __init__(s,w,h): s.w,s.h=w,h; s.g=[['.']*w for _ in range(h)]
  def get(s,x,y): return s.g[y][x] if 0<=x<s.w and 0<=y<s.h else '.'
  def set(s,x,y,k):
    if 0<=x<s.w and 0<=y<s.h: s.g[y][x]=k
  def mask(s,draw):
    im=Image.new('L',(s.w,s.h),0); d=ImageDraw.Draw(im); draw(d); px=im.load()
    return [(x,y) for y in range(s.h) for x in range(s.w) if px[x,y]]
  # selective outline: each edge pixel takes a dark shade of the material it borders, so the
  # outline reads as shading rather than a black line
  OUT={'v':'A','m':'A','n':'A','o':'A','r':'A','b':'B','c':'B','d':'B','s':'S','t':'S','u':'S','k':'S',
       'h':'G','g':'G','y':'Y','e':'Y','w':'Y','q':'Q','x':'Q','z':'Q'}
  def outline(s,k=None,skip=()):
    add=[]
    for y in range(s.h):
      for x in range(s.w):
        if s.g[y][x]!='.': continue
        nb=[s.get(x+dx,y+dy) for dx,dy in ((1,0),(-1,0),(0,1),(0,-1))]
        nb=[n for n in nb if n!='.' and n not in G.OUT.values()]
        if nb:
          # prefer the darkest family present (membrane/scale over bone over horn/gold)
          for fam in 'vmnorstukqxzbcdhgyew':
            if fam in nb: add.append((x,y,G.OUT[fam])); break
    for x,y,c in add: s.set(x,y,c)
  def rows(s): return [''.join(r) for r in s.g]
def seg_pts(a,b):
  n=int(max(abs(b[0]-a[0]),abs(b[1]-a[1])))+1
  return [(round(lerp(a[0],b[0],i/n)),round(lerp(a[1],b[1],i/n))) for i in range(n+1)]
def dist_seg(p,a,b):
  ax,ay=a; bx,by=b; dx,dy=bx-ax,by-ay; l=dx*dx+dy*dy or 1
  t=max(0,min(1,((p[0]-ax)*dx+(p[1]-ay)*dy)/l)); return math.hypot(p[0]-ax-dx*t,p[1]-ay-dy*t)

# ---------------- WING (right wing, shoulder anchor at S) ----------------
W_W,W_H=50,48; S=(4,44)
def wing(spread, beat=0.0):
  g=G(W_W,W_H)
  t=spread
  ea=lerp(-70,-30,t)+beat*30; wa=lerp(-96,-80,t)+beat*40
  E=pol(S,ea,8); Wr=pol(E,wa,lerp(16,21,t))
  fa=[lerp(a0,a1,t)+beat*28 for a0,a1 in ((92,-25),(98,12),(104,45),(110,76))]
  fl=[lerp(l0,l1,t) for l0,l1 in ((15,26),(17,30),(15,23),(12,17))]
  T=[pol(Wr,a,l) for a,l in zip(fa,fl)]
  B=(S[0]+3,S[1]+3)
  edge=[]; prev=T[0]
  for i,nx in enumerate(T[1:]+[B]):
    mid=((prev[0]+nx[0])/2,(prev[1]+nx[1])/2)
    sag=0.42 if nx is not B else 0.3
    c=(lerp(mid[0],Wr[0],sag),lerp(mid[1],Wr[1],sag))
    edge+=quad(prev,c,nx,8)[1:]; prev=nx
  poly=[S,E,Wr,T[0]]+edge
  mem=g.mask(lambda d:d.polygon(poly,fill=1))
  bones=[(Wr,Ti) for Ti in T]
  for x,y in mem:
    p=(x+.5,y+.5)
    # which panel: nearest pair of fingers by angle from wrist
    ang=math.degrees(math.atan2(p[1]-Wr[1],p[0]-Wr[0]))
    panel=sum(1 for a in fa if ang>a)
    r=math.hypot(p[0]-Wr[0],p[1]-Wr[1])/ (max(fl)+2)
    lvl= 1 if r<0.38 else 2 if r<0.72 else 3
    # dither at band boundaries
    if abs(r-0.38)<0.04 or abs(r-0.72)<0.04: lvl = lvl if (x+y)%2 else lvl-1
    if panel%2==1: lvl-=1
    # shadow on the side of each finger facing away from the light (top-left)
    for a,b in bones:
      if dist_seg(p,a,b)<1.6 and (p[1]-a[1])*(b[0]-a[0])-(p[0]-a[0])*(b[1]-a[1])>0: lvl=min(lvl,1); break
    g.set(x,y,'vmno'[max(0,min(3,lvl))])
  # backlit rim one pixel inside the trailing edge
  for x,y in mem:
    if g.get(x,y) in 'vmno' and any(g.get(x+dx,y+dy)=='.' for dx,dy in ((1,0),(-1,0),(0,1),(0,-1))):
      p=(x+.5,y+.5)
      if min(dist_seg(p,S,E),dist_seg(p,E,Wr),dist_seg(p,Wr,T[0]))>1.5: g.set(x,y,'o' if (x+y)%3 else 'r')
  # fingers: 1px bone with a light core, joints brighter
  for Ti in T:
    pts=seg_pts(Wr,Ti)
    for i,(x,y) in enumerate(pts): g.set(x,y,'c' if i<len(pts)*0.75 else 'b')
    mid=pts[len(pts)//2]; g.set(*mid,'d')
  # arm: 2px thick humerus and forearm, lit on top
  for a,b in ((S,E),(E,Wr)):
    dx,dy=b[0]-a[0],b[1]-a[1]; l=math.hypot(dx,dy); nx,ny=dy/l,-dx/l   # normal toward the light (left/up)
    if nx>0: nx,ny=-nx,-ny
    for x,y in seg_pts(a,b):
      g.set(x,y,'c'); g.set(round(x+nx),round(y+ny),'d')
  # wrist knuckle and a hooked thumb claw
  wx,wy=round(Wr[0]),round(Wr[1])
  for dx,dy,k in ((0,0,'d'),(1,0,'c'),(0,1,'c'),(1,1,'b'),(-1,0,'c')): g.set(wx+dx,wy+dy,k)
  tc=[(wx-1,wy-1,'h'),(wx-1,wy-2,'h'),(wx-2,wy-3,'h'),(wx-3,wy-3,'g'),(wx,wy-1,'g')]
  for x,y,k in tc: g.set(x,y,k)
  # small claws at the finger tips of the two leading fingers
  for Ti in T[:2]:
    x,y=round(Ti[0]),round(Ti[1]); g.set(x,y,'h'); g.set(x+1,y,'g')
  # shoulder joint
  for dx,dy,k in ((0,0,'c'),(1,0,'c'),(0,-1,'d'),(1,-1,'d'),(0,1,'b'),(1,1,'b')): g.set(S[0]+dx,S[1]+dy,k)
  g.outline()
  return g

# ---------------- CLAW (foreleg pointing +x, palm anchor) ----------------
def claw(curl):
  g=G(36,26); cy=13
  leg=g.mask(lambda d:d.polygon([(0,cy-4),(8,cy-5),(16,cy-5),(19,cy-3),(19,cy+3),(16,cy+5),(8,cy+5),(0,cy+3)],fill=1))
  for x,y in leg:
    k='t'
    if y<=cy-3: k='u'
    if y>=cy+3: k='s'
    g.set(x,y,k)
  # gold armour plates along the top of the leg
  for px in (3,7,11,15):
    for dx,dy in ((0,0),(1,0),(1,-1),(2,0)): g.set(px+dx,cy-3+dy,'y')
    g.set(px+1,cy-1,'u')
  # palm
  P=(21,cy)
  for x,y in g.mask(lambda d:d.ellipse([P[0]-4,P[1]-4,P[0]+4,P[1]+4],fill=1)):
    g.set(x,y,'u' if y<P[1]-1 else 't' if y<P[1]+2 else 's')
  # three forward fingers (2px) and a short thumb, each tipped with a hand-placed talon hook
  open_hook=[(1,0,'h'),(2,0,'h'),(3,0,'h'),(4,1,'h'),(4,2,'g'),(3,1,'g')]
  shut_hook=[(1,0,'h'),(2,1,'h'),(2,2,'h'),(1,3,'g'),(1,2,'g')]
  hook=open_hook if curl<0.5 else shut_hook
  for fa,L in ((-30,7),(0,8),(30,7)):
    a=pol(P,fa,3); b=pol(P,fa,3+L*(1-0.3*curl))
    for x,y in seg_pts(a,b): g.set(x,y,'u'); g.set(x,y+1,'s')
    bx,by=round(b[0]),round(b[1])
    for dx,dy,k in hook: g.set(bx+dx,by+dy,k)
  t=pol(P,-75,6); tx,ty=round(t[0]),round(t[1])
  for x,y in seg_pts(pol(P,-75,3),t): g.set(x,y,'u')
  for dx,dy,k in ((0,-1,'h'),(1,-2,'h'),(2,-2,'g')): g.set(tx+dx,ty+dy,k)
  g.outline()
  return g

# ---------------- HEAD (facing +x) ----------------
def head(jaw):
  g=G(40,30); ox,oy=8,12   # hinge region
  # horns sweeping back
  for x,y in g.mask(lambda d:d.polygon([(10,9),(4,4),(0,2),(5,7),(9,11)],fill=1)): g.set(x,y,'h')
  for x,y in g.mask(lambda d:d.polygon([(13,8),(9,2),(5,0),(8,4),(11,9)],fill=1)): g.set(x,y,'h' if x>7 else 'g')
  # lower jaw, rotated open about the hinge
  J=math.radians(jaw*32)
  def rot(p): x,y=p[0]-ox,p[1]-oy; return (ox+x*math.cos(J)-y*math.sin(J), oy+x*math.sin(J)+y*math.cos(J))
  lj=[rot(p) for p in [(8,15),(32,15),(35,16),(33,18),(10,20),(7,18)]]
  for x,y in g.mask(lambda d:d.polygon(lj,fill=1)): g.set(x,y,'s' if y>lj[0][1]+2+ (x-8)*math.tan(J) else 't')
  # mouth glow when open
  if jaw>0.2:
    m=g.mask(lambda d:d.polygon([(11,14),(33,14),rot((33,15)),rot((11,15))],fill=1))
    for x,y in m: g.set(x,y,'w' if x<14 else 'e' if x<17 else 'r' if x<21 else 'v')
  # lower teeth
  for tx in (14,18,22,26,30):
    q=rot((tx,14.2)); g.set(round(q[0]),round(q[1]),'h')
  # skull and snout
  sk=[(6,12),(8,7),(14,5),(22,7),(32,10),(37,12),(36,15),(10,15),(6,14)]
  for x,y in g.mask(lambda d:d.polygon(sk,fill=1)):
    k='t'
    if y<=8 or (y<=9 and x>16 and x<30): k='u'
    if y>=14: k='s'
    g.set(x,y,k)
  # upper teeth
  for tx in (13,17,21,25,29,33): g.set(tx,16 if jaw>0.2 else 15,'h')
  # gold brow ridge, cheek scales, nostril, eye
  for x in range(12,20): g.set(x,7 if x<17 else 8,'y')
  for x,y in ((26,10),(28,10),(30,11),(10,13),(12,13)): g.set(x,y,'y')
  g.set(35,12,'s')
  for x,y,k in ((15,9,'e'),(16,9,'e'),(17,9,'w'),(16,10,'k'),(15,10,'e')): g.set(x,y,k)
  # crest spines along the back of the neck
  for x,y in ((5,11),(4,12),(3,13),(5,13)): g.set(x,y,'y')
  g.outline()
  return g

# ---------------- BODY SEGMENTS (unrotated, plated) ----------------
def seg(r):
  n=int(r*2+5); g=G(n,n+3); c=(n/2-0.5,n/2+1.5)
  for x,y in g.mask(lambda d:d.ellipse([c[0]-r,c[1]-r,c[0]+r,c[1]+r],fill=1)):
    dy=(y-c[1])/r; dx=(x-c[0])/r
    k='s' if dy>0.45 else 't' if dy>-0.2 else 'u'
    if dy>0.5 and abs(dx)<0.45: k='d'          # pale belly plate
    g.set(x,y,k)
  # gold scale glint and a dorsal spine
  g.set(round(c[0]-r*0.35),round(c[1]-r*0.45),'d')
  sx=round(c[0]); top=round(c[1]-r)
  for i in range(max(1,int(r*0.35))): g.set(sx,top-1-i,'h')
  g.set(sx+1,top-1,'g')
  g.outline()
  return g

# ---------------- CRATER (magma pool in a cracked rock rim, 4 bubbling frames) ----------------
import random
def crater(fr):
  W,H=76,22; g=G(W,H); cx,cy=38,12; rx,ry=28,5.2
  rnd=random.Random(7)
  def hsh(x,y,k): return random.Random(x*7919+y*104729+k*31).random()
  # rubble and the raised rock lip around the pool
  for y in range(H):
    for x in range(W):
      d=((x+.5-cx)/(rx+4))**2+((y+.5-cy)/(ry+3.2))**2
      if d<=1.0 and y>=cy-ry-3:
        lit = y < cy-1
        g.set(x,y,'z' if lit and hsh(x,y,1)<0.5 else 'x' if lit else 'q')
  # jagged cracks glowing out across the ground on both sides
  for side in (-1,1):
    for k,(len_,y0) in enumerate(((13,cy),(9,cy+3))):
      x=cx+side*(rx+1); y=y0
      for i in range(len_):
        g.set(x,y,'r' if i<len_*0.35 else 'o' if i<len_*0.7 else 'n')
        x+=side
        r=hsh(i,k,side+9)
        if r<0.3 and y<H-2: y+=1
        elif r>0.8 and y>cy-2: y-=1
  # the molten pool: white-hot core cooling through gold and orange to a dark crusted edge
  sh=fr*0.7
  for y in range(H):
    for x in range(W):
      dx=(x+.5-cx)/rx; dy=(y+.5-cy)/ry; d=dx*dx+dy*dy
      if d>1: continue
      n=math.sin(x*0.55+sh*2.0+y*1.3)*0.08+math.sin(x*0.23-sh*1.4)*0.06
      v=d+n
      k='w' if v<0.05 else 'e' if v<0.22 else 'y' if v<0.45 else 'r' if v<0.72 else 'o' if v<0.9 else 'n'
      g.set(x,y,k)
  # floating crust plates drifting across the surface
  for j in range(5):
    px=int(cx-rx*0.75+((j*13+fr*2)%int(rx*1.5))); py=cy-2+(j%3)*2
    if ((px+.5-cx)/rx)**2+((py+.5-cy)/ry)**2<0.7:
      for dx,dy in ((0,0),(1,0),(2,0),(1,-1)): 
        if g.get(px+dx,py+dy) not in '.': g.set(px+dx,py+dy,'x' if dy else 'q')
  # bubbles welling up and popping, different per frame
  for j in range(3):
    ph=(fr+j*1.4)%4/4
    bx=int(cx-18+j*17+(fr%2)); by=cy-int(1+ph*2)
    if ph<0.75:
      r=1 if ph<0.4 else 2
      for ax in range(-r,r+1): g.set(bx+ax,by-r,'e')
      g.set(bx-r-0,by,'e'); g.set(bx+r,by,'e'); g.set(bx,by-r,'w')
    else:
      for dx,dy in ((-2,-1),(2,-1),(0,-3),(-1,-2),(1,-2)): g.set(bx+dx,by+dy,'r')
  g.outline()
  return g

sprites={}
for i,(sp,bt) in enumerate(((0.0,0),(0.45,0.15),(0.8,0),(1.0,0))):
  sprites['wing%d'%i]=wing(sp,bt)
sprites['claw0']=claw(0.0); sprites['claw1']=claw(1.0)
sprites['head0']=head(0); sprites['head1']=head(1)
for nm,r in (('segL',5.5),('segM',4),('segS',2.6)): sprites[nm]=seg(r)
for i in range(4): sprites['crater%d'%i]=crater(i)
spec={'palette':dict(PAL),'sprites':{k:{'frames':[v.rows()]} for k,v in sprites.items()}}
json.dump(spec,open(sys.argv[1],'w'))

# ---------------- emit js/dragon_px.js ----------------
if len(sys.argv)>2:
  pal={k:v for k,v in PAL.items() if v}
  out=["'use strict';",
"/* =========================================================================",
"   Dragon pixel sprites (generated by a script, then reviewed as previews).",
"   Wings follow real wing anatomy: a short upper arm, a long forearm up to",
"   the wrist and its hooked thumb claw, then four finger bones fanning out",
"   (the second is longest) with the membrane stretched between them and",
"   scalloped between the tips. Shaded in four membrane tones, lit from the",
"   top left, with a backlit rim along the trailing edge and a dark outline.",
"   Every sprite is drawn on the pixel grid with smoothing off. Rotations are",
"   resampled pixel by pixel (no blur) and cached in 32 steps.",
"   ========================================================================= */",
"const DPX = (() => {",
"  const PAL = "+json.dumps(pal)+";",
"  const SRC = {"]
  for k,v in sprites.items(): out.append("    %s: %s,"%(k,json.dumps(v.rows())))
  out+=["  };",
"  const cache = {};",
"  const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];",
"  function build(name) {",
"    const rows = SRC[name], h = rows.length, w = rows[0].length;",
"    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;",
"    const x = cv.getContext('2d'), id = x.createImageData(w, h);",
"    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const ch = rows[j][i], col = PAL[ch]; if (!col) continue; const c = rgb(col), o = (j * w + i) * 4; id.data[o] = c[0]; id.data[o + 1] = c[1]; id.data[o + 2] = c[2]; id.data[o + 3] = 255; }",
"    x.putImageData(id, 0, 0);",
"    return { cv, w, h, rows };",
"  }",
"  const get = n => cache[n] || (cache[n] = build(n));",
"  // nearest-neighbour rotation about an anchor, at art resolution, so the result stays on the pixel grid",
"  function rotated(name, ax, ay, step) {",
"    const key = name + '@' + ax + ',' + ay + '#' + step;",
"    if (cache[key]) return cache[key];",
"    const s = get(name), ang = step / 32 * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);",
"    const R = Math.ceil(Math.hypot(Math.max(ax, s.w - ax), Math.max(ay, s.h - ay))) + 1, D = R * 2;",
"    const cv = document.createElement('canvas'); cv.width = D; cv.height = D;",
"    const x = cv.getContext('2d'), id = x.createImageData(D, D);",
"    const src = s.cv.getContext('2d').getImageData(0, 0, s.w, s.h).data;",
"    for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) {",
"      const dx = i + 0.5 - R, dy = j + 0.5 - R, sx = Math.floor(ax + dx * ca + dy * sa), sy = Math.floor(ay - dx * sa + dy * ca);",
"      if (sx < 0 || sy < 0 || sx >= s.w || sy >= s.h) continue;",
"      const so = (sy * s.w + sx) * 4; if (!src[so + 3]) continue;",
"      const o = (j * D + i) * 4; id.data[o] = src[so]; id.data[o + 1] = src[so + 1]; id.data[o + 2] = src[so + 2]; id.data[o + 3] = 255;",
"    }",
"    x.putImageData(id, 0, 0);",
"    return (cache[key] = { cv, ax: R, ay: R });",
"  }",
"  // draw sprite `name` so its art pixel (ax, ay) lands on (x, y); px = world units per art pixel",
"  function draw(c, name, x, y, ax, ay, px, o = {}) {",
"    const fx = o.flipX ? -1 : 1, fy = o.flipY ? -1 : 1;",
"    c.save(); c.imageSmoothingEnabled = false; if (o.alpha != null) c.globalAlpha *= o.alpha;",
"    c.translate(Math.round(x), Math.round(y)); c.scale(fx, fy);",
"    if (o.ang) {",
"      // o.ang is the world direction of the sprite's +x axis; undo the flips to get the local rotation",
"      const a = fx > 0 ? (fy > 0 ? o.ang : -o.ang) : (fy > 0 ? Math.PI - o.ang : o.ang + Math.PI); const step = ((Math.round(a / (Math.PI * 2) * 32) % 32) + 32) % 32;",
"      const r = rotated(name, ax, ay, step); c.drawImage(r.cv, -r.ax * px, -r.ay * px, r.cv.width * px, r.cv.height * px);",
"    } else { const s = get(name); c.drawImage(s.cv, -ax * px, -ay * px, s.w * px, s.h * px); }",
"    c.restore();",
"  }",
"  return { draw, get, names: Object.keys(SRC) };",
"})();",""]
  open(sys.argv[2],'w').write('\n'.join(out))
