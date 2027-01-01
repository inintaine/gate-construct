/* Mobile-only controls. The original simulation, circuits, and level rules are unchanged. */
(() => {
  const M = (ru, en) => locale === 'ru' ? ru : en;
  const byId = id => document.getElementById(id);
  const bar = byId('androidTools');
  const mk = (id, ru, en, action, options = {}) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.textContent = M(ru,en);
    if (options.label) { b.title = M(...options.label); b.setAttribute('aria-label', b.title); }
    if (options.cls) b.className = options.cls;
    if (options.pressed !== undefined) b.setAttribute('aria-pressed', String(options.pressed));
    b.addEventListener('click', action);
    bar.appendChild(b);
    return b;
  };
  const set = (b, pressed) => b.setAttribute('aria-pressed', String(pressed));
  const usable = () => !S.inHome && !S.viewingChip && !document.querySelector('.modal-overlay');
  const zoom = (factor) => {
    const center = screenToWorld(viewW / 2, viewH / 2);
    S.cam.zoom = clamp(S.cam.zoom * factor, MIN_BOARD_ZOOM, MAX_BOARD_ZOOM);
    S.cam.x = center.x - viewW / (2 * S.cam.zoom);
    S.cam.y = center.y - viewH / (2 * S.cam.zoom);
  };
  const palette = mk('androidPalette','Элементы','Parts', () => {
    const hidden = document.body.classList.toggle('android-palette-hidden');
    set(palette, !hidden);
    resize();
    updateSidebarScrollbars();
  }, {pressed:true,cls:'android-primary'});
  const pan = mk('androidSelect','Выделение','Select', () => {
    if (!usable()) return;
    const on = document.body.classList.toggle('android-select-mode');
    if (on) {
      cancelRouting();
      S.hoverPin=null;
      toast(M('Протяни пальцем рамку по полю','Drag a box across the board'));
    } else if (S.drag && S.drag.androidBox) {
      restoreAndroidMarquee(S.drag);
      S.drag=null;
    }
    set(pan,on);
    pan.textContent = on ? M('Выделение ✓','Select ✓') : M('Выделение','Select');
    updateProps();
  }, {pressed:false,label:['Выделение рамкой','Box selection']});
  mk('androidFit','Вся схема','Fit', () => fitBoardView(), {label:['Показать всю схему','Fit entire circuit']});
  mk('androidZoomIn','＋','＋', () => zoom(1.25), {label:['Увеличить','Zoom in']});
  mk('androidZoomOut','−','−', () => zoom(.8), {label:['Уменьшить','Zoom out']});
  mk('androidUndo','↶','↶', () => {if(usable())undo()}, {label:['Отменить действие','Undo']});
  mk('androidRedo','↷','↷', () => {if(usable())redo()}, {label:['Повторить действие','Redo']});
  mk('androidCancelWire','Стоп','Cancel', () => {
    if (S.routing) { cancelRouting(); updateStatus(); }
  }, {label:['Отменить прокладку провода','Cancel wire routing']});
  const corners = mk('androidCorner','Углы','Corners', () => {
    const on = document.body.classList.toggle('android-route-angle');
    set(corners,on);
  }, {pressed:false,label:['Добавлять угол при касании поля во время прокладки провода','Add a wire corner when tapping the board']});
  mk('androidEdit','Редактор','Edit', () => {
    if (!usable()) return;
    if (S.sel.size !== 1) { toast(M('Выбери один элемент на поле','Select one component')); return; }
    const c = getComp([...S.sel][0]);
    if (c) openCompEditor(c);
  });
  mk('androidDelete','Удалить','Delete', () => {if(usable())deleteSelection()}, {cls:'android-danger'});
  mk('androidCopy','Копия','Copy', () => {if(usable())copySelection()});
  mk('androidPaste','Вставить','Paste', () => {if(usable())pasteClipboard()});
  const task = mk('androidTask','Задача','Task', () => {
    const hidden = document.body.classList.toggle('android-task-hidden');
    set(task,!hidden);
  }, {pressed:true});
  mk('androidHelp','?','?', () => {
    const text = M(
      '<p><b>Касание элемента</b> — выбрать. Касание входа переключает его бит. Перетаскивание двигает элемент.</p><p><b>Касание контакта</b> — начать провод. Коснись второго контакта или протяни провод до него. «Углы» добавляет точки маршрута. «Стоп провода» отменяет прокладку.</p><p><b>Перетащи пустое поле</b> для перемещения камеры. Двумя пальцами изменяй масштаб. Включи «Выделение» и протяни прямоугольник по полю, даже поверх элементов и проводов. Выделение работает при касании рамкой элемента. Выключи режим, чтобы двигать всю выделенную группу.</p><p>Коснись элемента в палитре, чтобы добавить его в центр, или перетащи его на поле. Палитру можно прокручивать вертикально.</p><p>В меню «Файл», «Такт» и «Ещё» находятся дополнительные команды. Нажми «Редактор», чтобы изменить выбранный элемент. В схемах справочника перетаскивай поле одним пальцем и меняй масштаб двумя. Схемы и прогресс сохраняются автоматически.</p>',
      '<p><b>Tap a component</b> to select it. Tap an input cell to toggle its bit. Drag a component to move it.</p><p><b>Tap a pin</b> to begin a wire. Tap the destination pin or drag to it. Enable Corners to add waypoints. Cancel wire stops routing.</p><p><b>Drag empty space</b> to pan. Pinch to zoom. Enable Select and drag a rectangle, even starting on components or wires. The rectangle selects any component it touches. Turn Select off to move the selected group.</p><p>Tap a palette item to add it in the center, or drag it to the board. Scroll the palette vertically.</p><p>Open File, Tick settings or More for additional commands. Use Edit to change the selected component. In the guide, drag with one finger and pinch with two to explore circuits. Circuits and level progress are saved automatically.</p>');
    const m = showModal('<div class="modal-head"><span>'+M('Управление на телефоне','Touch controls')+'</span><button>✕</button></div><div class="android-help">'+text+'</div>');
    m.overlay.querySelector('.modal-head button').onclick = m.close;
  }, {label:['Управление на телефоне','Touch controls']});

  // Group rarely used actions in tap-open menus. Move the original DOM nodes
  // so their existing event handlers, state, and IDs are preserved.
  const toolbar = byId('toolbar');
  const menuOverlay = document.createElement('div');
  menuOverlay.id = 'androidMenuOverlay';
  menuOverlay.hidden = true;
  document.body.appendChild(menuOverlay);
  let activeMenu = null;
  const closeMenu = () => {
    if (!activeMenu) return;
    if (menuOverlay.contains(document.activeElement)) document.activeElement.blur();
    activeMenu.panel.hidden = true;
    activeMenu.trigger.setAttribute('aria-expanded','false');
    menuOverlay.hidden = true;
    activeMenu = null;
  };
  const positionMenu = () => {
    if (!activeMenu) return;
    const rect = activeMenu.trigger.getBoundingClientRect();
    const panel = activeMenu.panel;
    const height = document.documentElement.clientHeight;
    const width = document.documentElement.clientWidth;
    const below = height - rect.bottom - 8;
    const above = rect.top - 8;
    const roomBelow = below >= 132 || below >= above;
    panel.style.maxHeight = Math.max(70,roomBelow?below:above)+'px';
    const panelWidth = panel.getBoundingClientRect().width;
    panel.style.left = Math.max(5,Math.min(rect.left,width-panelWidth-5))+'px';
    panel.style.top = (roomBelow ? rect.bottom+4 : Math.max(5,rect.top-panel.offsetHeight-4))+'px';
  };
  const openMenu = menu => {
    if (activeMenu === menu) { closeMenu(); return; }
    closeMenu();
    activeMenu = menu;
    menuOverlay.hidden = false;
    menu.panel.hidden = false;
    menu.trigger.setAttribute('aria-expanded','true');
    positionMenu();
    menu.panel.scrollTop = 0;
  };
  const createMenu = (id, host, ru, en, nodes, label) => {
    const trigger = document.createElement('button');
    trigger.id = id;
    trigger.type = 'button';
    trigger.className = 'android-menu-trigger';
    trigger.textContent = M(ru,en)+' ▾';
    trigger.setAttribute('aria-label',M(...label));
    trigger.setAttribute('aria-haspopup','dialog');
    trigger.setAttribute('aria-expanded','false');
    const panel = document.createElement('section');
    panel.className = 'android-menu-panel';
    panel.id = id+'Panel';
    panel.hidden = true;
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-label',M(...label));
    trigger.setAttribute('aria-controls',panel.id);
    const head = document.createElement('div');
    head.className = 'android-menu-head';
    const title = document.createElement('strong');
    title.textContent = M(...label);
    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.textContent = '×';
    dismiss.setAttribute('aria-label',M('Закрыть','Close'));
    dismiss.onclick = closeMenu;
    head.append(title,dismiss);
    panel.appendChild(head);
    const items = document.createElement('div');
    items.className = 'android-menu-items';
    for (const node of nodes) {
      if (!node) continue;
      items.appendChild(node);
    }
    panel.appendChild(items);
    panel.addEventListener('click',e=>{
      const button=e.target.closest('button');
      if (button && !button.disabled && button!==dismiss) closeMenu();
    });
    const menu={trigger,panel};
    trigger.onclick=()=>openMenu(menu);
    menuOverlay.appendChild(panel);
    host.appendChild(trigger);
    return menu;
  };
  menuOverlay.addEventListener('pointerdown',e=>{if(e.target===menuOverlay)closeMenu();});
  window.addEventListener('resize',positionMenu);
  document.addEventListener('keydown',e=>{if(activeMenu&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeMenu();}},true);
  const tickLabel=byId('tickPeriod').closest('label');
  createMenu('androidSimulationMenu',toolbar,'Такт','Tick settings',[tickLabel,byId('btnUnlimitedTicks'),byId('btnDebug')],['Настройки симуляции','Simulation settings']);
  createMenu('androidFileMenu',toolbar,'Файл','File',[
    byId('btnSave'),byId('btnLoad'),byId('btnExport'),byId('btnImport'),byId('btnCopyJSON'),byId('btnClear')
  ],['Файлы и схемы','Files and circuits']);
  // The fit action has its own always-visible touch button.
  byId('btnCenter').hidden=true;
  const moreMenu=createMenu('androidMoreMenu',bar,'Ещё','More',[
    byId('btnChip'),byId('androidCorner'),byId('androidDelete'),
    byId('androidCopy'),byId('androidPaste'),byId('androidHelp')
  ],['Дополнительные действия','More actions']);
  byId('androidHelp').textContent=M('Управление','Touch help');
  byId('btnHome').textContent=M('Главная','Home');
  byId('btnHome').setAttribute('aria-label',M('Главное меню','Main menu'));
  byId('btnCheckLevel').textContent=M('Проверить','Check');
  byId('btnCheckLevel').setAttribute('aria-label',M('Проверить схему','Check circuit'));
  const updateShortMode = () => {
    const button=byId('btnMode');
    const label=S.mode==='levels'?M('Уровни','Levels'):M('Песочница','Sandbox');
    if(button.textContent!==label)button.textContent=label;
    const aria=M('Переключить режим','Switch mode')+' — '+label;
    if(button.getAttribute('aria-label')!==aria)button.setAttribute('aria-label',aria);
  };
  corners.addEventListener('click',()=>{
    moreMenu.trigger.classList.toggle('android-active-tool',document.body.classList.contains('android-route-angle'));
  });
  updateShortMode();

  // Keep the task switch out of sandbox mode and fit the initial board to the phone.
  let previousMode = null;
  let previousHome = true;
  const updateMobileUI = () => {
    const levels = S.mode === 'levels';
    updateShortMode();
    task.style.display = levels ? '' : 'none';
    set(task,!document.body.classList.contains('android-task-hidden'));
    if (!S.inHome && (previousHome || S.mode !== previousMode)) {
      requestAnimationFrame(() => {resize(); fitBoardView();});
    }
    previousMode = S.mode;
    previousHome = S.inHome;
  };
  // Mode/home state is exposed by the original controller.
  const watcher = new MutationObserver(updateMobileUI);
  for (const id of ['homeScreen','levelSelectScreen','guideScreen','basicsScreen','btnMode']) {
    watcher.observe(byId(id),{attributes:true,childList:true});
  }
  updateMobileUI();

  // On narrow screens the level list starts collapsed and can be reopened on demand.
  if (!byId('levelBar').classList.contains('level-list-collapsed')) toggleLevelList();
  byId('levelSidebarList').addEventListener('click', event => {
    if (event.target.closest('button:not([disabled])') &&
        !byId('levelBar').classList.contains('level-list-collapsed')) toggleLevelList();
  });

  // Route exports through the Android Documents UI; the game still uses its own JSON format.
  if (window.GateConstructAndroid) {
    exportJSON = function() {
      GateConstructAndroid.exportJson(JSON.stringify(serialize(), null, 2));
    };
    // bindToolbar already bound the original callback. Replace the button with an equivalent.
    const old = byId('btnExport');
    const fresh = old.cloneNode(true);
    old.replaceWith(fresh);
    fresh.addEventListener('click', exportJSON);
  }

  window.gateConstructBack = () => {
    if (activeMenu) { closeMenu(); return true; }
    // Use each overlay's own close button whenever it exists.
    const modals = document.querySelectorAll('.modal-overlay');
    if (modals.length) {
      const button = modals[modals.length-1].querySelector('.modal-head button');
      if (button) button.click();
      return true;
    }
    if (S.routing) { cancelRouting(); updateStatus(); return true; }
    if (S.viewingChip) { exitChipView(); return true; }
    if (S.editingChip) {
      if (confirm(M('Отменить редактирование внутренней схемы?','Cancel the internal circuit edit?'))) cancelChipInternalEdit();
      return true;
    }
    if (byId('guideScreen').classList.contains('show') &&
        byId('articleDetail').style.display !== 'none') { closeArticle(); return true; }
    if (!byId('homeScreen').classList.contains('show')) {
      if (!S.inHome) save();
      showHome();
      return true;
    }
    return false;
  };
  window.gateConstructSuspend = () => {
    if (!S.inHome) save();
    return true;
  };
})();
