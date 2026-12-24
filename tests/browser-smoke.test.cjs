const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const HTML_PATH = path.join(PUBLIC_DIR, 'bluelock.html');

function createClassList() {
  const set = new Set();
  return {
    add(...names) { names.forEach(n => { if (n) set.add(n); }); },
    remove(...names) { names.forEach(n => set.delete(n)); },
    contains(name) { return set.has(name); },
    toggle(name, force) {
      if (force === undefined) {
        if (set.has(name)) { set.delete(name); return false; }
        set.add(name); return true;
      }
      if (force) set.add(name); else set.delete(name);
      return !!force;
    },
    toArray() { return [...set]; }
  };
}

function createFakeCtx() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  return {
    save: noop,
    restore: noop,
    scale: noop,
    translate: noop,
    rotate: noop,
    clearRect: noop,
    fillRect: noop,
    strokeRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    ellipse: noop,
    quadraticCurveTo: noop,
    bezierCurveTo: noop,
    rect: noop,
    clip: noop,
    fill: noop,
    stroke: noop,
    fillText: noop,
    strokeText: noop,
    drawImage: noop,
    setLineDash: noop,
    createRadialGradient: () => grad,
    createLinearGradient: () => grad,
    measureText: (t) => ({ width: String(t || '').length * 8 }),
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'miter',
    lineCap: 'butt',
    shadowColor: '',
    shadowBlur: 0,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    lineDashOffset: 0
  };
}

function createFakeElement(tag, id, doc) {
  const listeners = new Map();
  const children = [];
  const classList = createClassList();
  const styleProps = new Map();
  let _innerHTML = '';
  let _className = '';

  const style = new Proxy({
    setProperty(k, v) { styleProps.set(k, v); },
    getPropertyValue(k) { return styleProps.get(k) || ''; }
  }, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return styleProps.get(prop) || '';
    },
    set(target, prop, val) {
      styleProps.set(prop, val);
      return true;
    }
  });

  const el = {
    tagName: String(tag || 'div').toUpperCase(),
    id: id || '',
    dataset: {},
    style,
    classList,
    children,
    textContent: '',
    value: '',
    src: '',
    title: '',
    tabIndex: 0,
    disabled: false,
    type: '',
    width: 1280,
    height: 720,
    offsetWidth: 100,
    offsetHeight: 40,
    parentNode: null,
    get className() { return _className; },
    set className(val) {
      _className = String(val || '');
      const cur = classList.toArray();
      cur.forEach(c => classList.remove(c));
      _className.split(/\s+/).filter(Boolean).forEach(c => classList.add(c));
    },
    get innerHTML() { return _innerHTML; },
    set innerHTML(val) {
      _innerHTML = String(val || '');
      if (_innerHTML === '') children.length = 0;
    },
    get options() { return children; },
    appendChild(child) {
      if (child) {
        child.parentNode = el;
        children.push(child);
      }
      return child;
    },
    remove() {
      if (el.parentNode && el.parentNode.children) {
        const idx = el.parentNode.children.indexOf(el);
        if (idx >= 0) el.parentNode.children.splice(idx, 1);
      }
    },
    setAttribute(k, v) {
      if (k === 'class') el.className = v;
      else if (k === 'id') el.id = v;
      else if (k.startsWith('data-')) {
        const dk = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        el.dataset[dk] = String(v);
      }
    },
    getAttribute(k) {
      if (k === 'class') return el.className;
      if (k === 'id') return el.id;
      return null;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    },
    dispatchEvent(evt) {
      const e = Object.assign({
        target: el,
        currentTarget: el,
        preventDefault() {},
        stopPropagation() {}
      }, evt);
      const list = listeners.get(e.type) || [];
      for (const fn of list) fn.call(el, e);
      if (e.type === 'click' && typeof el.onclick === 'function') el.onclick.call(el, e);
      if (e.type === 'change' && typeof el.onchange === 'function') el.onchange.call(el, e);
      return true;
    },
    click() { el.dispatchEvent({ type: 'click' }); },
    getBoundingClientRect() { return { left: 0, top: 0, width: el.width || 300, height: el.height || 400 }; },
    setPointerCapture() {},
    getContext() { return createFakeCtx(); },
    querySelector(sel) {
      return el.querySelectorAll(sel)[0] || null;
    },
    querySelectorAll(sel) {
      const results = [];
      const matchSimple = (node, s) => {
        if (s.startsWith('#')) return node.id === s.slice(1);
        if (s.startsWith('.')) return node.classList && node.classList.contains(s.slice(1));
        return node.tagName === s.toUpperCase();
      };
      const parts = sel.trim().split(/\s+/);
      const matchNode = (node, part) => {
        const tokens = part.match(/([#.][A-Za-z0-9_-]+|[A-Za-z0-9_-]+)/g) || [];
        return tokens.every(tk => matchSimple(node, tk));
      };
      const walk = (node, ancestors) => {
        for (const ch of node.children || []) {
          const allAnc = ancestors.concat([ch]);
          if (parts.length === 1) {
            if (matchNode(ch, parts[0])) results.push(ch);
          } else if (parts.length === 2) {
            if (matchNode(ch, parts[1]) && ancestors.some(a => matchNode(a, parts[0]))) {
              results.push(ch);
            }
          }
          walk(ch, allAnc);
        }
      };
      walk(el, [el]);
      return results;
    }
  };

  if (id && doc) doc._byId.set(id, el);
  return el;
}

function createStorage() {
  const m = new Map();
  return {
    getItem(k) { return m.has(k) ? m.get(k) : null; },
    setItem(k, v) { m.set(k, String(v)); },
    removeItem(k) { m.delete(k); },
    clear() { m.clear(); }
  };
}

function createHarness() {
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const scriptSrcs = [...html.matchAll(/<script src="\.\/([^"]+)"><\/script>/g)]
    .map(m => m[1].split('?')[0]);

  const byId = new Map();
  const docListeners = new Map();
  const winListeners = new Map();
  const intervals = [];
  const timeouts = [];
  const rafQueue = [];
  let nowMs = 1000;

  const doc = {
    _byId: byId,
    hidden: false,
    visibilityState: 'visible',
    body: null,
    createElement(tag) { return createFakeElement(tag, '', doc); },
    getElementById(id) { return byId.get(id) || null; },
    querySelector(sel) { return doc.body.querySelector(sel); },
    querySelectorAll(sel) { return doc.body.querySelectorAll(sel); },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = docListeners.get(type);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    },
    dispatchEvent(evt) {
      const list = docListeners.get(evt.type) || [];
      for (const fn of list) fn.call(doc, evt);
    }
  };
  doc.body = createFakeElement('body', '', doc);

  // Register every id="..." present in public/bluelock.html
  for (const m of html.matchAll(/<([a-zA-Z0-9]+)[^>]*\sid="([^"]+)"/g)) {
    const el = createFakeElement(m[1], m[2], doc);
    doc.body.appendChild(el);
  }
  const mm = doc.getElementById('minimap');
  if (mm) { mm.width = 180; mm.height = 100; }

  // Populate option-pills for matchPills, diffPills, durPills
  const addPills = (groupId, items, attr) => {
    const group = doc.getElementById(groupId);
    if (!group) return;
    for (const [val, active] of items) {
      const btn = createFakeElement('button', '', doc);
      btn.className = active ? 'option-pill active' : 'option-pill';
      btn.dataset[attr] = val;
      group.appendChild(btn);
    }
  };
  addPills('matchPills', [['japan', true], ['pxg', false]], 'match');
  addPills('diffPills', [['easy', false], ['normal', true], ['hard', false], ['legendary', false]], 'diff');
  addPills('durPills', [['90', false], ['180', true], ['300', false]], 'dur');

  // Ensure #endScreen contains .end-btn and #pauseScreen contains .pause-title
  const endScreen = doc.getElementById('endScreen');
  if (endScreen) {
    const btn = createFakeElement('button', '', doc);
    btn.className = 'end-btn';
    endScreen.appendChild(btn);
  }
  const pauseScreen = doc.getElementById('pauseScreen');
  if (pauseScreen) {
    const title = createFakeElement('div', '', doc);
    title.className = 'pause-title';
    pauseScreen.appendChild(title);
  }

  class FakeImage {
    constructor() {
      this._src = '';
      this.complete = true;
      this.naturalWidth = 64;
      this.naturalHeight = 64;
      this.onload = null;
    }
    get src() { return this._src; }
    set src(v) {
      this._src = v;
      if (typeof this.onload === 'function') this.onload();
    }
  }

  const localStorage = createStorage();
  const sessionStorage = createStorage();

  const ctxObj = {
    console,
    Math,
    Date,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    TypeError,
    RangeError,
    JSON,
    Map,
    Set,
    WeakMap,
    Promise,
    Uint8Array,
    ArrayBuffer,
    DataView,
    parseInt,
    parseFloat,
    isFinite,
    isNaN,
    encodeURIComponent,
    decodeURIComponent,
    navigator: { maxTouchPoints: 0, userAgent: 'node-smoke' },
    location: { reload() {}, href: 'http://localhost:3000/bluelock.html', origin: 'http://localhost:3000' },
    document: doc,
    Image: FakeImage,
    localStorage,
    sessionStorage,
    innerWidth: 1280,
    innerHeight: 720,
    performance: { now: () => nowMs },
    requestAnimationFrame(fn) {
      rafQueue.push(fn);
      return rafQueue.length;
    },
    cancelAnimationFrame() {},
    setTimeout(fn) {
      const id = timeouts.length + 1;
      timeouts.push({ id, fn });
      return id;
    },
    clearTimeout() {},
    setInterval(fn) {
      const id = intervals.length + 1;
      intervals.push({ id, fn });
      return id;
    },
    clearInterval() {},
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = winListeners.get(type);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    },
    dispatchEvent(evt) {
      const e = Object.assign({
        target: ctxObj,
        currentTarget: ctxObj,
        preventDefault() {},
        stopPropagation() {}
      }, evt);
      const list = winListeners.get(e.type) || [];
      for (const fn of list) fn.call(ctxObj, e);
      return true;
    },
    BroadcastChannel: class FakeBroadcastChannel {
      constructor() {}
      postMessage() {}
      close() {}
    }
  };
  ctxObj.window = ctxObj;
  ctxObj.globalThis = ctxObj;
  ctxObj.self = ctxObj;

  const vmCtx = vm.createContext(ctxObj);

  // Load every script from public/bluelock.html in exact HTML order
  for (const rel of scriptSrcs) {
    if (rel.includes('vendor/peerjs')) continue;
    const full = path.join(PUBLIC_DIR, rel);
    assert.ok(fs.existsSync(full), 'Missing script referenced by bluelock.html: ' + rel);
    const code = fs.readFileSync(full, 'utf8');
    vm.runInContext(code, vmCtx, { filename: rel });
  }

  function stepFrames(count, dtMs = 16.67) {
    for (let i = 0; i < count; i++) {
      nowMs += dtMs;
      const pending = rafQueue.splice(0);
      for (const fn of pending) fn(nowMs);
    }
  }

  function destroy() {
    intervals.length = 0;
    timeouts.length = 0;
    rafQueue.length = 0;
  }

  return { ctxObj, doc, localStorage, sessionStorage, stepFrames, destroy, scriptSrcs };
}

test('bluelock.html scripts boot cleanly, launch japan/pxg matches, render all VFX, replays, story & modals', (t) => {
  const h = createHarness();
  t.after(() => h.destroy());

  const { ctxObj, doc, stepFrames } = h;

  // Verify no recursive simRng bug exists in main.js source
  const mainSrc = fs.readFileSync(path.join(PUBLIC_DIR, 'game', 'main.js'), 'utf8');
  assert.doesNotMatch(mainSrc, /const\s+simRng\s*=\s*\(\)\s*=>\s*simRng\s*\(/, 'simRng must not recurse into itself');

  // 1. Initial menu renders 8 hero cards for japan
  const cardsContainer = doc.getElementById('heroCardsContainer');
  assert.equal(cardsContainer.children.length, 8, 'japan match should render 8 hero cards');
  assert.equal(doc.getElementById('matchVs').textContent, 'BLUE LOCK vs SELECCIÓN JAPÓN');

  // 2. Switch match pill to PXG and verify 8 PXG cards render
  const pxgPill = doc.getElementById('matchPills').children[1];
  pxgPill.click();
  assert.equal(cardsContainer.children.length, 8, 'pxg match should render 8 hero cards');
  assert.equal(doc.getElementById('matchVs').textContent, 'BASTARD MÜNCHEN vs PXG');

  // Switch back to japan and launch Isagi
  const japanPill = doc.getElementById('matchPills').children[0];
  japanPill.click();
  const isagiCard = cardsContainer.children.find(c => c.dataset.hero === 'isagi');
  assert.ok(isagiCard, 'isagi card must exist');
  isagiCard.click();

  assert.equal(doc.getElementById('startScreen').style.display, 'none');
  assert.equal(doc.getElementById('hud').style.display, 'flex');

  // 3. Run 60 live simulation + render frames (covers animate, simulate, renderFrame, AI, Ball, Player, field, minimap)
  stepFrames(60, 16.67);

  // 4. Exercise keyboard inputs on window (movement, pass, shoot charge/release, ability, tackle, switch)
  ctxObj.dispatchEvent({ type: 'keydown', code: 'KeyD', key: 'd' });
  ctxObj.dispatchEvent({ type: 'keydown', code: 'KeyE', key: 'e' });
  stepFrames(15, 16.67);
  ctxObj.dispatchEvent({ type: 'keydown', code: 'KeyF', key: 'f' });
  stepFrames(10, 16.67);
  ctxObj.dispatchEvent({ type: 'keydown', code: 'Space', key: ' ' });
  stepFrames(10, 16.67);
  ctxObj.dispatchEvent({ type: 'keydown', code: 'ShiftLeft', key: 'Shift', repeat: false });
  stepFrames(5, 16.67);
  ctxObj.dispatchEvent({ type: 'keyup', code: 'ShiftLeft', key: 'Shift' });
  ctxObj.dispatchEvent({ type: 'keydown', code: 'KeyQ', key: 'q' });
  ctxObj.dispatchEvent({ type: 'keyup', code: 'KeyD', key: 'd' });
  stepFrames(10, 16.67);

  // 5. Exercise ALL VFX render paths in render/vfx.js via BLVfx directly against the live runtime
  const { vfx: vfxSprites } = ctxObj.BLSprites.createSprites({ Image: ctxObj.Image, document: doc });
  const fakeG = {
    players: [
      { x: 400, y: 300, team: 'blue', size: 1, charKey: 'barou', facingAngle: 0, activeTimer: 2, isAwakened: true, isControlImmune: () => false },
      { x: 500, y: 320, team: 'red', size: 1, charKey: 'isagi', facingAngle: Math.PI, activeTimer: 0, isAwakened: false, isControlImmune: () => false }
    ],
    ball: { x: 420, y: 300, z: 10, state: 'shot' },
    particles: [{ x: 400, y: 300, vx: 1, vy: 1, life: 0.5, maxLife: 1, color: '#00d9ff', size: 4 }],
    trails: [{ x: 400, y: 300, z: 10, life: 0.4, maxLife: 0.5, color: '#00d9ff' }],
    illusions: [{ x: 410, y: 310, vx: 1, vy: 0, life: 0.8, maxLife: 1 }],
    yukimiyaGhosts: [{ x: 420, y: 310, vx: 0, vy: 0, life: 0.8, maxLife: 1, size: 1, color: '#ffb347' }],
    hioriSnowfields: [{ x: 430, y: 300, radius: 140, life: 1.5, maxLife: 2.0, team: 'blue', hit: new Set() }],
    kuronaBlackHoles: [{ x: 440, y: 300, radius: 160, life: 1.5, maxLife: 2.0, team: 'blue', hit: new Set(), spin: 0 }],
    karasuCrow: { x: 450, y: 300, life: 1.5, maxLife: 2.0, team: 'blue', player: null },
    nagiSkull: { x: 420, y: 300, z: 10, life: 0.8, maxLife: 1.0 }
  };
  const vfx = ctxObj.BLVfx.createVfxRenderer({
    constants: ctxObj.BLConstants,
    math: ctxObj.BLMath,
    G: fakeG,
    ctx: createFakeCtx(),
    camera: { x: 0, y: 0 },
    viewport: { w: 1280, h: 720, scale: 1 },
    vfxSprites,
    visualRng: ctxObj.BLRng.visualRng
  });
  vfx.spawnParticles(400, 300, '#ff00ff', 10);
  vfx.updateParticles(1 / 60);
  vfx.drawParticles();
  vfx.updateHioriSnowfields(1 / 60);
  vfx.drawHioriSnowfields();
  vfx.updateKuronaBlackHoles(1 / 60);
  vfx.drawKuronaBlackHoles();
  vfx.updateKarasuCrow(1 / 60);
  vfx.drawKarasuCrow();
  vfx.updateBarouLionAura(1 / 60);
  vfx.drawBarouLionAura();
  vfx.drawNagiSkull();

  // 6. Pause and resume
  ctxObj.dispatchEvent({ type: 'keydown', code: 'Escape', key: 'Escape' });
  assert.ok(doc.getElementById('pauseScreen').classList.contains('show'), 'Escape should open pause screen');
  doc.getElementById('resumeBtn').click();
  assert.ok(!doc.getElementById('pauseScreen').classList.contains('show'), 'Resume button should close pause screen');

  // 7. Formation editor open -> save -> reset -> close
  doc.getElementById('formationBtn').click();
  assert.ok(doc.getElementById('formationModal').classList.contains('show'), 'Formation modal should open');
  doc.getElementById('formationSaveBtn').click();
  doc.getElementById('formationResetBtn').click();
  doc.getElementById('formationCloseBtn').click();
  assert.ok(!doc.getElementById('formationModal').classList.contains('show'), 'Formation modal should close');

  // 8. Story screen open -> launch chapter 1 (3v3) -> verify running
  doc.getElementById('storyBtn').click();
  assert.ok(doc.getElementById('storyScreen').classList.contains('show'), 'Story screen should open');
  const chCards = doc.getElementById('storyChapters').children;
  assert.equal(chCards.length, 6, 'Story screen should render 6 chapters');
  chCards[0].click();
  stepFrames(30, 16.67);

  // 9. Lobby modal opens cleanly
  doc.getElementById('multiplayerBtn').click();
  assert.ok(doc.getElementById('roomModal').classList.contains('show'), '1v1 room modal should open');

  // 10. Unlock all story chapters and test Chapter 6 lineup modal + confirm
  h.localStorage.setItem('bluelockStoryProgress', JSON.stringify({
    completed: ['second3v3', 'second2v2', 'second3v3b', 'second4v4', 'second5v5']
  }));
  doc.getElementById('storyBtn').click();
  const chCardsUnlocked = doc.getElementById('storyChapters').children;
  assert.equal(chCardsUnlocked.length, 6);
  chCardsUnlocked[5].click();
  assert.ok(doc.getElementById('lineupModal').classList.contains('show'), 'Chapter 6 lineup modal should open');
  doc.getElementById('lineupConfirmBtn').click();
  assert.ok(!doc.getElementById('lineupModal').classList.contains('show'), 'Lineup confirm should close modal');
  stepFrames(30, 16.67);
});
