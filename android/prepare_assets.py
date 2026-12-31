from pathlib import Path
import sys
src=Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parent.parent
dest=Path(__file__).parent/'app/src/main/assets'
text=(src/'index.html').read_text(encoding='utf-8')
def replace_one(a,b):
    global text
    if text.count(a)!=1:
        raise RuntimeError(f'unexpected source count {text.count(a)} for {a[:80]}')
    text=text.replace(a,b,1)
replace_one('</head>','<link rel="stylesheet" href="android.css">\n</head>')
replace_one('<body>','<body class="android-app">')
if text.count('  <div id="chipEditBar"') == 1:
    replace_one('  <div id="chipEditBar"','  <div id="androidTools" aria-label="Touch controls"></div>\n  <div id="chipEditBar"')
elif text.count('  <div id="chipViewBar"') == 1:
    replace_one('  <div id="chipViewBar"','  <div id="androidTools" aria-label="Touch controls"></div>\n  <div id="chipViewBar"')
else:
    raise RuntimeError('could not find a chip inspector bar for the Android toolbar')
replace_one('</body>','<script src="android.js"></script>\n</body>')
# Explicit mobile selection mode wins over pin, wire and component hit tests.
# It reuses the board's live marquee, with touch-friendly intersection selection.
replace_one("function startDrag(e) {", """function restoreAndroidMarquee(d) {
  S.sel.clear(); S.selWires.clear();
  for (const id of d.oldSel) S.sel.add(id);
  for (const id of d.oldWires) S.selWires.add(id);
  updateProps();
}

function startDrag(e) {""")
replace_one("  const pin = hitPin(p.x, p.y);\n  if (pin) {\n    startRouting(pin, p, e);",
"""  if (e.button === 0 && document.body.classList.contains('android-select-mode')) {
    S.drag = {type:'marquee', androidBox:true, x0:p.x, y0:p.y, x1:p.x, y1:p.y,
      sx:e.offsetX, sy:e.offsetY, moved:false, additive:!!e.shiftKey,
      oldSel:new Set(S.sel), oldWires:new Set(S.selWires)};
    return;
  }
  const pin = hitPin(p.x, p.y);
  if (pin) {
    startRouting(pin, p, e);""")
replace_one("  if (!e.shiftKey) { S.sel.clear(); S.selWires.clear(); updateProps(); }\n  S.drag = { type:'marquee',",
"""  if (!e.shiftKey) { S.sel.clear(); S.selWires.clear(); updateProps(); }
  if(e.pointerType==='touch'||e.pointerType==='pen') {
    S.drag={type:'pan',sx:e.offsetX,sy:e.offsetY,cx:S.cam.x,cy:S.cam.y};
    return;
  }
  S.drag = { type:'marquee',""")
replace_one("    case 'marquee': {\n      d.x1 = p.x; d.y1 = p.y;",
"""    case 'marquee': {
      if (d.androidBox && !d.moved) {
        if (Math.hypot(e.offsetX-d.sx,e.offsetY-d.sy)<5) return;
        d.moved=true;
      }
      d.x1 = p.x; d.y1 = p.y;""")
replace_one("      if (!d.additive) { S.sel.clear(); S.selWires.clear(); }\n      for (const c of S.comps)",
"""      if (!d.additive || d.androidBox) { S.sel.clear(); S.selWires.clear(); }
      if (d.androidBox && d.additive) {
        for (const id of d.oldSel) S.sel.add(id);
        for (const id of d.oldWires) S.selWires.add(id);
      }
      for (const c of S.comps)""")
replace_one("        if (cx >= x0 && cx + g.w <= x1 && cy >= y0 && cy + g.h <= y1)",
"""        if (d.androidBox
            ? cx <= x1 && cx + g.w >= x0 && cy <= y1 && cy + g.h >= y0
            : cx >= x0 && cx + g.w <= x1 && cy >= y0 && cy + g.h <= y1)""")
replace_one("        if (pts && pts.length >= 2 &&\n            pts.every(q => q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1))",
"""        if ((d.androidBox && S.sel.has(w.from.comp) && S.sel.has(w.to.comp)) ||
            (pts && pts.length >= 2 &&
            pts.every(q => q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1)))""")
replace_one("  if (d.type === 'move') {\n    const paletteRect=",
"""  if (d.androidBox) {
    if (e.type === 'pointercancel') {
      restoreAndroidMarquee(d);
    } else {
      moveDrag(e); // Include the final touch position in the rectangle.
      if (!d.moved) {
        if (!d.additive) { S.sel.clear(); S.selWires.clear(); }
        const c = hitComp(p.x,p.y);
        const w = c ? null : hitWire(p.x,p.y);
        if (c) {
          if (d.additive && S.sel.has(c.id)) S.sel.delete(c.id);
          else S.sel.add(c.id);
        } else if (w) {
          if (d.additive && S.selWires.has(w.id)) S.selWires.delete(w.id);
          else S.selWires.add(w.id);
        }
      }
    }
    S.drag=null;
    updateProps();
    return;
  }

  if (d.type === 'move') {
    const paletteRect=""")
replace_one("  if (pointers.size === 2) {\n    S.drag = null;",
"""  if (pointers.size === 2) {
    if (S.drag && S.drag.androidBox) restoreAndroidMarquee(S.drag);
    S.drag = null;""")
replace_one("  if (S.viewingChip) return;\n  if (S.routing) { cancelRouting(); return; }\n  const p = screenToWorld(e.offsetX, e.offsetY);",
"""  if (S.viewingChip || document.body.classList.contains('android-select-mode')) return;
  if (S.routing) { cancelRouting(); return; }
  const p = screenToWorld(e.offsetX, e.offsetY);""")
replace_one("  ctx.fillStyle = 'rgba(255,200,87,0.07)';\n  ctx.fillRect(x, y, w, h);\n  ctx.strokeStyle = C.accent;\n  ctx.lineWidth = 1;\n  ctx.setLineDash([4, 4]);",
"""  if (d.androidBox && !d.moved) return;
  ctx.fillStyle = d.androidBox ? 'rgba(255,200,87,0.16)' : 'rgba(255,200,87,0.07)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = C.accent;
  ctx.lineWidth = d.androidBox ? 1.5/S.cam.zoom : 1;
  ctx.setLineDash(d.androidBox ? [5/S.cam.zoom,4/S.cam.zoom] : [4, 4]);""")
# Tapping another contact completes a wire; corners use the on-screen toggle.
replace_one('handleRouteClick(screenToWorld(e.offsetX, e.offsetY), e.shiftKey);',
            "handleRouteClick(screenToWorld(e.offsetX, e.offsetY), e.shiftKey || document.body.classList.contains('android-route-angle'));")
# Panning through chip inspection without a mouse.
replace_one("      if (c && c.type === 'chip') viewChipInside(c.id);",
"""      if (c && c.type === 'chip') viewChipInside(c.id);
      else if(e.pointerType==='touch') S.drag={type:'pan',sx:e.offsetX,sy:e.offsetY,cx:S.cam.x,cy:S.cam.y};""")
# Article circuit gestures: tap an input, drag to pan, pinch about the finger midpoint.
start=text.index("  canvas.onpointerdown=e=>{if(e.button!==1)return;e.preventDefault();panPointer=e.pointerId;")
end=text.index("\n}",start)
original=text[start:end]
click=original[original.index("  canvas.onclick=e=>"):].strip()
prefix="canvas.onclick=e=>{if(e.button!==0)return;const r=canvas.getBoundingClientRect(),sx=(e.clientX-r.left)*canvas.width/r.width,sy=(e.clientY-r.top)*canvas.height/r.height,"
assert click.startswith(prefix) and click.endswith("};")
activate="  function activateArticleInput(clientX,clientY){const {x:sx,y:sy}=articlePoint(clientX,clientY),"+click[len(prefix):-1]
touch=(Path(__file__).parent/'article-touch-patch.js').read_text(encoding='utf-8')
text=text[:start]+touch+activate+"\n  canvas.onclick=e=>{if(e.button===0&&performance.now()>=ignoreArticleClickUntil)activateArticleInput(e.clientX,e.clientY);};"+text[end:]
replace_one('Колесо мыши тоже масштабирует','Перемещение одним пальцем · масштаб двумя')
# Native clipboard fallback for copying selected JSON.
replace_one('  try {\n    if (navigator.clipboard && navigator.clipboard.writeText) {\n      await navigator.clipboard.writeText(json);',
"""  if(window.GateConstructAndroid) {
    GateConstructAndroid.copyText(json);
    toast(tr("JSON схемы скопирован"));
    return;
  }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(json);""")
# Use the touch-specific reminder in the status bar.
replace_one('Провод: клик по пину — завершить, Shift+клик — угол, ПКМ/Esc — отмена',
            'Провод: коснись контакта для соединения · Углы · Стоп провода')
text=text.replace('ПКМ по элементу — редактор','Коснись элемента и нажми «Редактор»')
# Avoid an oversized context menu on long-press.
dest.mkdir(parents=True,exist_ok=True)
(dest/'index.html').write_text(text,encoding='utf-8')
import shutil
shutil.copyfile(src/'i18n.js',dest/'i18n.js')
shutil.copyfile(src/'article-schemes.json',dest/'article-schemes.json')

with (dest/'i18n.js').open('a',encoding='utf-8') as f:
    f.write('\nObject.assign(ENGLISH_UI,{\n' +
            '  "Провод: коснись контакта для соединения · Углы · Стоп провода": "Wire: tap a pin to connect · Corners · Cancel wire",\n' +
            '  "Коснись элемента и нажми «Редактор»": "Tap a component and press Edit",\n' +
            '  "Перемещение одним пальцем · масштаб двумя": "Drag with one finger · pinch to zoom"\n' +
            '});\n')

