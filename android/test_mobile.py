from pathlib import Path
import json
import os
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
assets=root/'app/src/main/assets'
chrome=os.environ.get('GATE_CHROMIUM_EXECUTABLE')
outputs=root/'test-results'; outputs.mkdir(exist_ok=True)
CSP="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'"
url='https://appassets.androidplatform.net/assets/index.html'
errors=[]
with sync_playwright() as p:
    browser=p.chromium.launch(**({'executable_path':chrome} if chrome else {}),args=['--no-sandbox'])
    context=browser.new_context(viewport={'width':873,'height':393},device_scale_factor=2.5,is_mobile=True,has_touch=True)
    context.add_init_script('window.__nativeExports=[];window.__nativeCopies=[];window.GateConstructAndroid={exportJson:x=>__nativeExports.push(x),copyText:x=>__nativeCopies.push(x)};')
    def route(r):
        from urllib.parse import urlparse
        u=urlparse(r.request.url)
        path=assets/u.path.split('/')[-1]
        if u.hostname=='appassets.androidplatform.net' and path.is_file():
            ct={'.html':'text/html','.js':'application/javascript','.css':'text/css'}[path.suffix]
            r.fulfill(path=path,content_type=ct+'; charset=utf-8',headers={'Content-Security-Policy':CSP,'Cache-Control':'no-store'})
        else: r.fulfill(status=404,body='Not Found')
    context.route('**/*',route)
    page=context.new_page()
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(url+'?lang=ru')
    page.wait_for_timeout(300)
    assert page.locator('#homeScreen').is_visible()
    assert page.locator('#homeSandbox').inner_text().startswith('Песочница')
    page.screenshot(path=str(outputs/'menu.png'))
    # Sandbox and live offline simulation.
    page.locator('#homeSandbox').tap()
    page.wait_for_timeout(350)
    state=page.evaluate('({home:S.inHome,comps:S.comps.length,tick:S.tick,offline:!SERVER_EXPECTED,w:viewW,h:viewH})')
    print('Sandbox:',state)
    assert not state['home'] and state['offline'] and state['tick']>0 and state['comps']>=4
    assert state['w']>400 and state['h']>200
    page.screenshot(path=str(outputs/'sandbox.png'))
    # The complete visible toolbar should fit without horizontal scrolling.
    def check_layout():
        stats=page.evaluate('''() => ['toolbar','androidTools'].map(id=>{
          const el=document.getElementById(id);
          const visible=[...el.querySelectorAll('button')].filter(b=>b.getClientRects().length);
          return {id,client:el.clientWidth,scroll:el.scrollWidth,buttons:visible.length,
            allFit:visible.every(b=>{const r=b.getBoundingClientRect();return r.left>=-1&&r.right<=window.innerWidth+1})};
        })''')
        print('Toolbar layout:',page.viewport_size,stats)
        assert all(t['scroll']<=t['client']+1 and t['allFit'] for t in stats)
    for width,height in [(873,393),(740,340),(640,300),(560,300),(420,300)]:
        page.set_viewport_size({'width':width,'height':height})
        page.wait_for_timeout(70)
        check_layout()
        for menu in ['androidSimulationMenu','androidFileMenu','androidMoreMenu']:
            page.locator('#'+menu).tap()
            pane=page.locator('#'+menu+'Panel')
            assert pane.is_visible()
            rect=pane.bounding_box()
            assert rect['x']>=-1 and rect['x']+rect['width']<=width+1
            assert rect['y']>=-1 and rect['y']+rect['height']<=height+1
            assert page.evaluate('gateConstructBack()') is True
            assert not pane.is_visible()
    page.set_viewport_size({'width':873,'height':393})
    page.wait_for_timeout(150)
    page.locator('#androidFit').tap()
    page.screenshot(path=str(outputs/'sandbox-compact.png'))
    # Add a new element from the palette with a finger.
    old_count=state['comps']
    page.locator('#palette .item').first.tap()
    assert page.evaluate('S.comps.length')==old_count+1
    page.locator('#androidUndo').tap()
    assert page.evaluate('S.comps.length')==old_count
    # Export delegates the original JSON to the native bridge.
    page.locator('#androidFileMenu').tap()
    page.locator('#btnExport').tap()
    exported=json.loads(page.evaluate('__nativeExports.at(-1)'))
    assert exported['v']==5 and len(exported['comps'])==old_count
    # Enter the first level, import a test board and connect it with touchscreen taps.
    page.locator('#btnHome').tap()
    page.locator('#homeLevels').tap()
    page.locator('#levelGrid [data-level="0"]').tap()
    page.wait_for_timeout(200)
    print('Level:',page.evaluate('({mode:S.mode,home:S.inHome,task:LEVELS[selectedLevelIndex].name,progress:loadLevelProgress()})'))
    assert page.evaluate('S.mode==="levels"&&!S.inHome&&selectedLevelIndex===0')
    check_layout()
    page.locator('#androidPalette').tap()
    page.locator('#androidTask').tap()
    data={'v':5,'comps':[
        {'id':'c1','type':'in','gx':0,'gy':0,'width':1,'label':'A','value':0},
        {'id':'c2','type':'nand','gx':63,'gy':0},
        {'id':'c3','type':'out','gx':127,'gy':0,'width':1,'label':'Y'}],
        'wires':[],'lib':{},'base':{},'cam':{'x':0,'y':0,'zoom':1},'nextId':4}
    page.locator('#fileInput').set_input_files({'name':'test.json','mimeType':'application/json','buffer':json.dumps(data).encode()})
    page.wait_for_function('()=>S.comps.length===3&&S.comps[0].id==="c1"')
    page.locator('#androidFit').tap()
    page.wait_for_timeout(200)
    def pin(cid,out,i=0):
        return page.evaluate('''([cid,out,i])=>{
          const p=pinPos(getComp(cid),out,i),r=canvas.getBoundingClientRect();
          return [r.left+(p.x-S.cam.x)*S.cam.zoom,r.top+(p.y-S.cam.y)*S.cam.zoom];
        }''',[cid,out,i])
    def connect(from_id,to_id,p=0):
        a=pin(from_id,True); b=pin(to_id,False,p)
        page.touchscreen.tap(*a)
        print('after start',page.evaluate('S.routing&&[S.routing.from.comp.id,S.routing.from.pin]'),a,b)
        assert page.evaluate('!!S.routing')
        page.touchscreen.tap(*b)
        page.wait_for_timeout(100)
        print('wire count',page.evaluate('S.wires.length'))
    connect('c1','c2',0)
    connect('c1','c2',1)
    connect('c2','c3',0)
    assert page.evaluate('S.wires.length')==3
    page.wait_for_timeout(200)
    assert page.evaluate('getComp("c3")._in[0]')==1
    page.screenshot(path=str(outputs/'level.png'))
    # Box selection uses actual touch events, including drags starting on components and wires.
    cdp=context.new_cdp_session(page)
    def touch(kind,points):
        cdp.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[{'x':x,'y':y,'id':i,'radiusX':2,'radiusY':2} for x,y,i in points]})
    def box_positions():
        return page.evaluate('''()=>Object.fromEntries(S.comps.map(c=>{
          const g=geomOf(c),r=canvas.getBoundingClientRect(),z=S.cam.zoom;
          return [c.id,{x:r.left+(c.gx*GRID-S.cam.x)*z,y:r.top+(c.gy*GRID-S.cam.y)*z,w:g.w*z,h:g.h*z}];
        }))''')
    def coords():
        return page.evaluate('S.comps.map(c=>[c.id,c.gx,c.gy,c.value])')
    def selected():
        return page.evaluate('[...S.sel].sort()')
    def drag_touch(start,end,during=None):
        touch('touchStart',[(start[0],start[1],1)])
        for i in range(1,8):
            touch('touchMove',[(start[0]+(end[0]-start[0])*i/7,start[1]+(end[1]-start[1])*i/7,1)])
        if during: during()
        touch('touchEnd',[])
        page.wait_for_timeout(100)
    board_before=coords()
    page.locator('#androidSelect').tap()
    page.wait_for_timeout(100)
    assert page.locator('#androidSelect').get_attribute('aria-pressed')=='true'
    b=box_positions(); a,n,o=(b['c1'],b['c2'],b['c3'])
    def center(b):return (b['x']+b['w']/2,b['y']+b['h']/2)
    # Start on empty space, include the first two components, exclude the third.
    low=(a['x']-8,min(a['y'],n['y'])-10)
    high=(n['x']+n['w']+12,max(a['y']+a['h'],n['y']+n['h'])+10)
    def live_box():
        assert page.evaluate('S.drag.type==="marquee"&&S.drag.androidBox&&S.drag.moved')
        assert selected()==['c1','c2']
        page.screenshot(path=str(outputs/'box-selection-live.png'))
    drag_touch(low,high,live_box)
    assert selected()==['c1','c2']
    assert page.evaluate('S.selWires.size')==2
    assert coords()==board_before
    assert page.locator('#selectionPopup').inner_text().startswith('Выбрано: 2')
    # Start directly on the gate, drag backwards across the input.
    drag_touch(center(n),center(a))
    assert selected()==['c1','c2']
    assert coords()==board_before
    # In select mode a contact does not start a wire, nor does tapping toggle a bit.
    drag_touch(pin('c1',True),(n['x']+n['w']/2,n['y']+n['h']/2))
    assert selected()==['c2'] and page.evaluate('S.routing===null')
    page.touchscreen.tap(*center(a))
    page.wait_for_timeout(100)
    assert selected()==['c1'] and coords()==board_before
    # A rectangle starting on the wire and crossing the gate still selects the gate.
    p1,p2=pin('c1',True),pin('c2',False,0)
    drag_touch(((p1[0]+p2[0])/2,(p1[1]+p2[1])/2),center(n))
    assert selected()==['c2'] and page.evaluate('S.routing===null')
    # Interrupting a rectangle with a pinch or a cancellation restores previous selection.
    drag_touch(low,high)
    assert selected()==['c1','c2']
    touch('touchStart',[(low[0],low[1],1)])
    touch('touchMove',[(center(o)[0],center(o)[1],1)])
    touch('touchCancel',[])
    page.wait_for_timeout(100)
    assert selected()==['c1','c2'] and page.evaluate('S.drag===null')
    x,y=center(n); z0=page.evaluate('S.cam.zoom')
    touch('touchStart',[(x-24,y-25,1),(x+24,y-25,2)])
    touch('touchMove',[(x-46,y-25,1),(x+46,y-25,2)])
    touch('touchEnd',[])
    page.wait_for_timeout(100)
    assert selected()==['c1','c2'] and page.evaluate('S.cam.zoom')>z0
    page.locator('#androidFit').tap()
    page.wait_for_timeout(100)
    b=box_positions(); a,n,o=(b['c1'],b['c2'],b['c3'])
    # Copy the selected group using the menu, then move the entire group after disabling the mode.
    page.locator('#androidMoreMenu').tap()
    page.locator('#androidCopy').tap()
    page.wait_for_timeout(100)
    assert page.evaluate('clipboard.comps.length===2&&clipboard.wires.length===2')
    page.locator('#androidSelect').tap()
    page.wait_for_timeout(100)
    assert page.locator('#androidSelect').get_attribute('aria-pressed')=='false'
    assert selected()==['c1','c2']
    x,y=center(a)
    drag_touch((x,y),(x+15,y+35))
    board_after=coords()
    dx=board_after[0][1]-board_before[0][1];dy=board_after[0][2]-board_before[0][2]
    assert dx or dy
    assert board_after[1][1]-board_before[1][1]==dx and board_after[1][2]-board_before[1][2]==dy
    assert board_after[2]==board_before[2]
    assert page.evaluate('S.wires.length')==3
    page.locator('#androidUndo').tap()
    page.wait_for_timeout(100)
    assert coords()==board_before
    print('Box selection: live marquee, forward/reverse drags, pins and wires, tap, pinch, cancellation, copy, group move and undo passed')
    page.locator('#btnCheckLevel').tap()
    page.wait_for_timeout(150)
    assert page.evaluate('loadLevelProgress().completed')==1
    print('First level passed with three touch-made wires')
    # Save and reload, verify progress and language.
    page.reload()
    page.wait_for_timeout(100)
    assert page.locator('#homeScreen').is_visible()
    assert page.evaluate('loadLevelProgress().completed')==1
    page.locator('#homeGuide').tap()
    page.locator('#guideContent [data-topic="adder4"]').tap()
    assert page.locator('#articleCanvas').is_visible()
    article=page.locator('#articleCanvas')
    article.scroll_into_view_if_needed()
    page.wait_for_timeout(100)
    box=article.bounding_box()
    print('Article canvas bounds:',box)
    def image_state():
        return page.evaluate("document.getElementById('articleCanvas').toDataURL()")
    before=image_state()
    scroll_before=page.evaluate("document.getElementById('guideScreen').scrollTop")
    x=box['x']+box['width']*.44;y=box['y']+box['height']*.48
    touch('touchStart',[(x,y,1)])
    for i in range(1,7):touch('touchMove',[(x+i*12,y+i*4,1)])
    touch('touchEnd',[])
    page.wait_for_timeout(100)
    assert image_state()!=before, 'one-finger article pan did not redraw'
    assert page.evaluate("document.getElementById('guideScreen').scrollTop")==scroll_before, 'article scrolled during pan'
    assert page.locator('#articleZoomReset').inner_text()=='100%'
    page.locator('#articleZoomReset').tap()
    assert image_state()==before,'reset did not restore initial view'
    article.scroll_into_view_if_needed()
    box=article.bounding_box()
    x=box['x']+box['width']*.5;y=box['y']+box['height']*.48
    touch('touchStart',[(x-28,y,1),(x+28,y,2)])
    for i in range(1,7):touch('touchMove',[(x-28-i*5,y,1),(x+28+i*5,y,2)])
    touch('touchEnd',[])
    page.wait_for_timeout(100)
    z=int(page.locator('#articleZoomReset').inner_text().strip('%'))
    assert z>=190 and image_state()!=before, f'pinch did not zoom: {z}%'
    page.locator('#articleZoomReset').tap()
    assert image_state()==before
    print('Article pan and two-finger pinch verified:',z,'%')
    # Tapping an input must still toggle it; dragging over it must not.
    assert page.evaluate('gateConstructBack()') is True
    page.locator('#guideContent [data-topic="nand"]').tap()
    article.scroll_into_view_if_needed()
    page.wait_for_timeout(100)
    # Calculate the first input center in the original article camera.
    pin=page.evaluate('''()=>{
      const schema=SUPPLIED_ARTICLE_SCHEMES.nand,old=S.base,oldLib=S.lib;
      try{
        S.base={...ARTICLE_BASE,...schema.raw?.base,...schema.base};S.lib=articleLibrary(schema.raw);
        const comps=schema.raw?schema.raw.comps:schema.comps.map(([id,type,gx,gy,width=1,label=''])=>({id,type,gx,gy,width,label:label||(type==='nand'?'NAND':type.toUpperCase())}));
        const bounds=comps.map(c=>({x:c.gx*GRID,y:c.gy*GRID,...geomOf(c)}));
        const cv=document.getElementById('articleCanvas'),r=cv.getBoundingClientRect(),pad=32;
        const minX=Math.min(...bounds.map(r=>r.x)),maxX=Math.max(...bounds.map(r=>r.x+r.w));
        const minY=Math.min(...bounds.map(r=>r.y)),maxY=Math.max(...bounds.map(r=>r.y+r.h));
        const z=Math.min((cv.width-pad*2)/(maxX-minX),(cv.height-pad*2)/(maxY-minY));
        const cx=(minX+maxX)/2-cv.width/(2*z),cy=(minY+maxY)/2-cv.height/(2*z);
        const b=bounds[comps.findIndex(c=>c.type==='in')];
        return [r.left+cv.clientLeft+((b.x+b.w/2-cx)*z)*cv.clientWidth/cv.width,
                r.top+cv.clientTop+((b.y+b.h/2-cy)*z)*cv.clientHeight/cv.height];
      }finally{S.base=old;S.lib=oldLib}
    }''')
    before_nand=image_state()
    page.touchscreen.tap(*pin)
    page.wait_for_timeout(100)
    after_nand=image_state()
    assert after_nand!=before_nand,'article input tap did not toggle'
    page.touchscreen.tap(*pin)
    page.wait_for_timeout(100)
    assert image_state()==before_nand,'second tap did not return input to original state'
    touch('touchStart',[(pin[0],pin[1],1)])
    for i in range(1,5):touch('touchMove',[(pin[0]+i*14,pin[1]+i*2,1)])
    touch('touchEnd',[])
    page.wait_for_timeout(100)
    assert image_state()!=before_nand,'drag from input did not pan'
    page.locator('#articleZoomReset').tap()
    page.wait_for_timeout(100)
    assert image_state()==before_nand,'drag over input accidentally changed its value'
    print('Input tap and drag separation verified')
    assert page.evaluate('gateConstructBack()') is True
    assert page.locator('#guideContent').is_visible()
    assert page.evaluate('gateConstructBack()') is True
    page.locator('#homeLanguage').tap()
    page.wait_for_timeout(200)
    assert page.locator('#homeSandbox').inner_text().startswith('Sandbox')
    assert not errors, errors
    print('All mobile web tests passed. No page errors.')
    browser.close()
