"""Generate scalable launcher resources matching Gate Construct's NAND sprite."""
from pathlib import Path
import os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

res=Path(__file__).parent/'app/src/main/res'
drawable=res/'drawable'
adaptive=res/'drawable-v26'
adaptive.mkdir(exist_ok=True)
font=TTFont(os.environ.get('GATE_ICON_FONT','/usr/share/fonts/opentype/urw-base35/NimbusMonoPS-Bold.otf'))
glyphs=font.getGlyphSet()
cmap=font.getBestCmap()
names=[cmap[ord(c)] for c in 'NAND']
# Fit the exact glyph outlines into the gate just like the game's fitted Courier text.
boxes=[];x=0
for name in names:
    bounds=BoundsPen(glyphs)
    glyphs[name].draw(TransformPen(bounds,(1,0,0,1,x,0)))
    boxes.append(bounds.bounds)
    x+=glyphs[name].width
minx=min(b[0] for b in boxes); maxx=max(b[2] for b in boxes)
miny=min(b[1] for b in boxes); maxy=max(b[3] for b in boxes)
scale=min(39/(maxx-minx),15/(maxy-miny))
left=54-(minx+maxx)*scale/2
baseline=54+(miny+maxy)*scale/2
paths=[];x=0
for name in names:
    pen=SVGPathPen(glyphs,ntos=lambda v:f'{v:.3f}'.rstrip('0').rstrip('.') or '0')
    glyphs[name].draw(TransformPen(pen,(scale,0,0,-scale,left+x*scale,baseline)))
    paths.append(pen.getCommands());x+=glyphs[name].width

def rect(x,y,w,h):
    return f'M{x},{y}h{w}v{h}h{-w}z'

def path(d,fill=None,stroke=None,sw=None):
    a=[f'android:pathData="{d}"']
    if fill: a.append(f'android:fillColor="{fill}"')
    if stroke: a.extend([f'android:strokeColor="{stroke}"',f'android:strokeWidth="{sw}"'])
    return '    <path '+' '.join(a)+'/>' 

def vector(shapes):
    return '<vector xmlns:android="http://schemas.android.com/apk/res/android"\n    android:width="108dp" android:height="108dp"\n    android:viewportWidth="108" android:viewportHeight="108">\n'+'\n'.join(shapes)+'\n</vector>\n'

grid=[path(rect(0,0,108,108),'#0b0f14')]
minor=' '.join(f'M0,{i}h108 M{i},0v108' for i in range(9,108,9) if i%18)
major=' '.join(f'M0,{i}h108 M{i},0v108' for i in range(18,108,18))
grid += [path(minor,stroke='#111922',sw='.55'),path(major,stroke='#1c2936',sw='.85')]
# The gate, contacts, and active output use the actual in-game palette.
gate=[path(rect(30.5,35.5,47,37),'#1b2430','#3a4a5e',1.65)]
for x,y,active in [(25,44.5,False),(25,63.5,False),(83,54,True)]:
    gate.append(path(rect(x-5.3,y-5.3,10.6,10.6),'#070b10'))
    gate.append(path(rect(x-4.1,y-4.1,8.2,8.2),'#1b2430','#33465c',1))
    gate.append(path(rect(x-3.1,y-3.1,6.2,6.2),'#ff5b5b' if active else '#33465c'))
gate.append(path(' '.join(paths),'#f3f6fa'))
(drawable/'ic_launcher.xml').write_text(vector(grid+gate))
(drawable/'ic_launcher_background.xml').write_text(vector(grid))
(drawable/'ic_launcher_foreground.xml').write_text(vector(gate))
(adaptive/'ic_launcher.xml').write_text('<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@drawable/ic_launcher_background"/>\n    <foreground android:drawable="@drawable/ic_launcher_foreground"/>\n</adaptive-icon>\n')
