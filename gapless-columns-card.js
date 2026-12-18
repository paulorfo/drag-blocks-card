/*
 * Gapless Columns Card for Home Assistant
 * https://github.com/paulorfo/gapless-columns-card
 *
 * Lays out blocks of cards in columns with no blank gaps: each block goes under the column that
 * currently ends highest, so the first blocks stay at the top. With `layout_key` set, an
 * "Edit layout" button lets each Home Assistant user drag the blocks between columns
 * (mouse on a computer, hold-and-drag on a phone). The arrangement is saved per user.
 *
 * MIT License. No build step: this one file is the whole card.
 */
const GC_VERSION = '1.0.0';
const GC_TAG = 'gapless-columns-card';
const GC_STORE_PREFIX = 'gapless_columns_';
const GC_HOLD_MS = 350; // touch: how long to hold a tile before it can be dragged

const gcStateOf = (hass, entity) => (hass && entity && hass.states[entity] ? hass.states[entity].state : undefined);
const gcList = (v) => (v == null ? [] : [].concat(v));
// a block's name: the first card with a heading, title or name (heading cards, titles, Bubble separators...)
const gcFirstName = (cards) => {
  for (const q of cards || []) {
    const v = q && (q.heading || q.title || q.name);
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
};
const gcPretty = (id) => String(id).replace(/[_-]+/g, ' ').replace(/^\w/, (m) => m.toUpperCase());

class GaplessColumnsCard extends HTMLElement {
  /* ---------- Lovelace API ---------- */
  static getConfigElement() { return document.createElement(GC_TAG + '-editor'); }

  static getStubConfig(hass) {
    const pick = (domain, n) => Object.keys((hass && hass.states) || {}).filter((e) => e.startsWith(domain + '.')).slice(0, n);
    const ents = [...pick('light', 2), ...pick('switch', 2), ...pick('sensor', 4)].slice(0, 6);
    const tile = (e) => ({ type: 'tile', entity: e });
    const blocks = ents.length
      ? [
          { id: 'first', cards: [{ type: 'heading', heading: 'First block' }, ...ents.slice(0, 2).map(tile)] },
          { id: 'second', cards: [{ type: 'heading', heading: 'Second block' }, ...ents.slice(2, 4).map(tile)] },
          { id: 'third', cards: [{ type: 'heading', heading: 'Third block' }, ...ents.slice(4, 6).map(tile)] },
        ]
      : [
          { id: 'first', cards: [{ type: 'markdown', content: '## First block\nAny card works here.' }] },
          { id: 'second', cards: [{ type: 'markdown', content: '## Second block\nAdd cards under `cards:`.' }] },
        ];
    return { max_columns: 3, min_width: 320, layout_key: 'my_layout', blocks };
  }

  setConfig(config) {
    if (!config || !Array.isArray(config.blocks)) throw new Error('blocks: a list of { cards: [...] } is required');
    config.blocks.forEach((b, i) => {
      if (!b || typeof b !== 'object' || (b.cards != null && !Array.isArray(b.cards))) throw new Error(`blocks[${i}]: each block needs cards: [...]`);
    });
    if (config.layout_key != null && !/^[a-z0-9_]+$/i.test(String(config.layout_key))) throw new Error('layout_key: use letters, digits and _ only');
    this.cfg = config;
    if (this.made) { this.applyClasses(); this.layKey = null; this.loadLay(); this.build(); }
  }

  set hass(h) {
    this._h = h;
    this.loadLay();
    (this.cards || []).forEach((e) => { e.hass = h; });
    // re-place only when an entity the layout depends on changed
    const sig = (this.blocks || []).map((b) => [b.wide, b.pw && b.pw.entity].map((e) => (typeof e === 'string' ? gcStateOf(h, e) : '')).join('/')).join();
    if (sig !== this.sig) { this.sig = sig; this.soon(); }
  }
  get hass() { return this._h; }

  // Home Assistant sets preview while the dashboard is in edit mode and in the card editor:
  // every child card is shown (visibility conditions ignored) and Edit layout is hidden.
  set preview(v) {
    v = !!v; if (v === this._preview) return; this._preview = v;
    (this.cards || []).forEach((e) => { e.preview = v; });
    if (v) this.endEdit();
    this.soon();
  }
  get preview() { return !!this._preview; }

  getCardSize() { return Math.max(1, Math.round((this.offsetHeight || 600) / 50)); }
  getGridOptions() { return { columns: 'full', rows: 'auto' }; }

  /* ---------- DOM ---------- */
  connectedCallback() {
    if (this.made) { this.soon(); return; }
    this.made = true;
    this.attachShadow({ mode: 'open' }).innerHTML = `<style>
      :host{display:block;position:relative}
      .b{position:absolute;top:0;left:0;display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:var(--gc-card-gap,8px);align-content:start}
      #w.off{position:absolute;inset:0 0 auto 0;height:0;overflow:hidden;visibility:hidden}
      [hidden]{display:none!important}
      button{font:inherit;font-size:13px;color:var(--primary-text-color);background:var(--secondary-background-color);border:0;border-radius:10px;height:34px;padding:0 14px;cursor:pointer}
      button.on{background:var(--primary-color);color:var(--text-primary-color,#fff)}
      button:focus-visible{outline:2px solid var(--primary-color)}
      #pen{position:absolute;top:0;right:0;z-index:1;height:28px;padding:0 10px;background:none;opacity:.65;display:flex;align-items:center;gap:6px;--mdc-icon-size:16px}
      #pen:hover{opacity:1}
      #bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:12px;position:sticky;top:calc(var(--header-height,56px) + 8px);z-index:3;background:var(--card-background-color);border-radius:12px;padding:8px 8px 8px 14px}
      #bar .bb{display:flex;gap:8px;margin-left:auto}
      #bar span{flex:1 1 200px;font-size:13px;color:var(--secondary-text-color)}
      #cols{display:grid;align-items:stretch;user-select:none;-webkit-user-select:none}
      .c{display:flex;flex-direction:column;gap:8px;min-height:160px;border-radius:14px;padding:8px;border:1px dashed var(--divider-color)}
      .t{box-sizing:border-box;display:flex;align-items:center;gap:10px;padding:0 14px;border-radius:12px;background:var(--card-background-color);color:var(--primary-text-color);font-size:14px;cursor:grab;touch-action:pan-y;-webkit-touch-callout:none;transition:filter .15s,transform .15s;--mdc-icon-size:18px;overflow:hidden}
      .t.hold{filter:brightness(1.5);transform:scale(.98)}
      .t ha-icon{opacity:.5;flex:none}
      .t span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .t small{margin-left:auto;color:var(--secondary-text-color);white-space:nowrap}
      .t.ph{opacity:.35;outline:2px dashed var(--primary-color)}
      .t.gh{position:fixed;z-index:9;pointer-events:none;cursor:grabbing;box-shadow:0 8px 24px rgba(0,0,0,.45)}
      </style>
      <button id="pen" hidden title="Edit layout"><ha-icon icon="mdi:view-dashboard-edit-outline"></ha-icon><span>Edit layout</span></button>
      <div id="w"></div>
      <div id="ed" hidden><div id="bar"><span></span><div class="bb">
        <button data-a="auto" title="Forget the saved arrangement for this number of columns">Auto</button>
        <button data-a="cancel">Cancel</button><button data-a="save" class="on">Save</button></div></div><div id="cols"></div></div>`;
    this.wireEditor();
    this.applyClasses();
    this.ro = new ResizeObserver(() => this.soon());
    this.ro.observe(this);
    customElements.whenDefined('hui-card').then(() => this.build());
  }

  disconnectedCallback() { this.endEdit(); }

  // block_swipe: true adds .swiper, which hass-swipe-navigation ignores, so swipes here do not change views
  applyClasses() {
    const r = this.shadowRoot; if (!r) return;
    ['w', 'ed'].forEach((i) => r.getElementById(i).classList.toggle('swiper', !!this.cfg.block_swipe));
    const t = this.cfg.edit_button_text;
    r.querySelector('#pen span').textContent = t === '' ? '' : t || 'Edit layout';
  }

  build() {
    if (!this.cfg || !this.shadowRoot) return;
    const w = this.shadowRoot.getElementById('w');
    w.textContent = ''; this.cards = [];
    this.ro.disconnect(); this.ro.observe(this);
    this.blocks = this.cfg.blocks.map((b, k) => {
      const d = document.createElement('div'); d.className = 'b';
      for (const c of b.cards || []) {
        const e = document.createElement('hui-card');
        e.preview = this.preview; e.layout = 'grid'; e.config = c;
        if (this._h) e.hass = this._h;
        if (e.load) e.load();
        e.addEventListener('card-visibility-changed', () => this.soon());
        d.append(e); this.cards.push(e);
      }
      w.append(d); this.ro.observe(d);
      const first = gcFirstName(b.cards);
      return {
        d,
        id: String(b.id || first || 'block' + k),
        name: String(b.title || first || (b.id ? gcPretty(b.id) : 'Block ' + (k + 1))),
        wide: b.wide, wideState: b.wide_state, po: b.phone_order, pw: b.phone_order_when,
      };
    });
    this.sig = null; this.soon();
  }

  soon() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.place(); }); }

  // width and height of one card inside a block, the way a sections view would give it
  size(e) {
    const o = (e.getGridOptions && e.getGridOptions()) || (e.config && e.config.grid_options) || {}, c = o.columns, rw = o.rows;
    e.style.gridColumn = c === 'full' || c == null || +c >= 12 ? '1 / -1' : `span ${Math.max(1, Math.round(+c))}`;
    e.style.height = typeof rw === 'number' ? `${rw * 56 + (Math.ceil(rw) - 1) * 8}px` : '';
  }

  isWide(b, n) {
    if (n < 2 || !b.wide) return false;
    if (b.wide === true) return true;
    if (typeof b.wide !== 'string') return false;
    const want = b.wideState != null ? gcList(b.wideState).map(String) : ['on'];
    return want.includes(gcStateOf(this._h, b.wide));
  }

  columnCount(W) {
    const c = this.cfg, gx = c.column_gap ?? 32;
    return Math.max(1, Math.min(c.max_columns || 3, Math.floor((W + gx) / ((c.min_width || 320) + gx))));
  }

  place() {
    if (!this.blocks) return;
    const W = this.clientWidth; if (!W) return;
    const c = this.cfg, gx = c.column_gap ?? 32, gy = c.row_gap ?? 8, n = this.columnCount(W), cw = (W - gx * (n - 1)) / n, ed = this.editing;
    // the pencil: needs layout_key; on a computer only with a mouse, always with one column (phone)
    const pen = !!c.layout_key && !!this._h && !this.preview && (n === 1 || matchMedia('(any-pointer: fine)').matches);
    const col = Array(n).fill(pen ? 32 : 0);
    if (ed) { if (ed.n === n) return; this.endEdit(); } // the window changed its number of columns: leave without saving
    this.shadowRoot.getElementById('pen').hidden = !pen;
    this.n = n; this.cols = Array.from({ length: n }, () => []);
    this.cards.forEach((e) => this.size(e));
    // saved arrangement: full-width blocks first, then each column in its saved order, then blocks it does not know
    const sv = this.saved(n), at = new Map();
    if (sv) sv.forEach((ids, i) => ids.forEach((id) => { const b = this.blocks.find((q) => q.id === id); if (b && !at.has(b)) at.set(b, i); }));
    let L;
    if (n > 1) {
      const all = at.size ? [...at.keys(), ...this.blocks.filter((b) => !at.has(b))] : this.blocks;
      L = all.filter((b) => this.isWide(b, n)).concat(all.filter((b) => !this.isWide(b, n)));
    } else {
      // one column: the saved order (or phone_order), then a block whose phone_order_when matches moves to that position
      const pos = (v) => Math.max(0, Math.ceil(+v || 0));
      const insert = (list, moved, order) => { const r = list.filter((b) => !moved.includes(b)); moved.forEach((b) => r.splice(Math.min(r.length, pos(order(b))), 0, b)); return r; };
      let base;
      if (at.size) base = [...at.keys(), ...this.blocks.filter((b) => !at.has(b))];
      else { const withPo = this.blocks.filter((b) => b.po != null).sort((p, q) => pos(p.po) - pos(q.po)); base = insert(this.blocks, withPo, (b) => b.po); }
      this.base1 = base;
      const on = (b) => { const w = b.pw; return !!w && gcList(w.state).map(String).includes(gcStateOf(this._h, w.entity)); };
      L = insert(base, base.filter(on).sort((p, q) => pos(p.pw.order) - pos(q.pw.order)), (b) => b.pw.order);
    }
    for (const b of L) {
      const wide = this.isWide(b, n), i = at.has(b) ? at.get(b) : col.indexOf(Math.min(...col));
      this.cols[i].push(b);
      b.d.style.width = `${wide ? W : cw}px`;
      const h = b.h = b.d.offsetHeight;
      b.d.style.visibility = h ? '' : 'hidden';
      if (!h) continue;
      let x = 0, y;
      if (wide) { y = Math.max(...col); col.fill(y + h + gy); } else { x = i * (cw + gx); y = col[i]; col[i] = y + h + gy; }
      b.d.style.transform = `translate(${x}px,${y}px)`;
    }
    this.style.height = `${Math.max(0, Math.max(...col) - gy)}px`;
  }

  /* ---------- saved arrangement (per HA user, one per number of columns) ---------- */
  get key() { return GC_STORE_PREFIX + this.cfg.layout_key; }

  saved(n) {
    const v = this.cfg.layout_key && this.lay && this.lay[n];
    return Array.isArray(v) && v.length === n && v.every(Array.isArray) ? v : null;
  }

  // the browser copy avoids a jump while HA answers; HA's copy wins
  loadLay() {
    if (!this.cfg || !this.cfg.layout_key || !this._h || this.layKey === this.key) return;
    const key = this.layKey = this.key; this.touched = false;
    try { this.lay = JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { this.lay = {}; }
    this._h.connection.sendMessagePromise({ type: 'frontend/get_user_data', key })
      .then((r) => { if (this.key !== key || this.touched) return; this.lay = (r && r.value) || {}; this.cache(); this.soon(); })
      .catch(() => {});
  }

  cache() { try { localStorage.setItem(this.key, JSON.stringify(this.lay)); } catch (e) { /* private window: HA still has it */ } }

  async store(n, v) {
    const key = this.key; let cur = this.lay || {};
    try { const r = await this._h.connection.sendMessagePromise({ type: 'frontend/get_user_data', key }); cur = (r && r.value) || {}; } catch (e) { /* use what we have */ }
    const next = { ...cur };
    if (v) next[n] = v; else delete next[n];
    await this._h.connection.sendMessagePromise({ type: 'frontend/set_user_data', key, value: next });
    this.touched = true; this.lay = next; this.cache();
  }

  /* ---------- Edit layout: one tile per block, drag between columns ---------- */
  wireEditor() {
    const $ = (i) => this.shadowRoot.getElementById(i), cols = $('cols');
    let d = null, hold = null, raf = 0, at = [0, 0];
    $('pen').onclick = () => this.startEdit();
    $('bar').onclick = async (e) => {
      const a = e.target.dataset && e.target.dataset.a; if (!a || this.saving || !this.editing) return;
      if (a === 'cancel') return this.endEdit();
      const v = a === 'save' ? [...cols.children].map((c) => [...c.querySelectorAll('.t')].map((t) => t.dataset.id)) : null;
      this.saving = true;
      try { await this.store(this.editing.n, v); this.endEdit(); } catch (x) { $('bar').firstElementChild.textContent = 'Not saved: ' + (x.message || x.code || 'no answer from Home Assistant'); }
      this.saving = false;
    };
    const unhold = () => { if (!hold) return; clearTimeout(hold.tm); hold.t.classList.remove('hold'); hold = null; };
    const drop = () => { unhold(); cancelAnimationFrame(raf); raf = 0; if (!d) return; d.g.remove(); d.t.classList.remove('ph'); d = null; };
    this.dropTile = drop;
    const begin = (t, x, y, id) => {
      const r = t.getBoundingClientRect(), g = t.cloneNode(true);
      g.classList.remove('hold'); g.classList.add('gh'); g.style.width = r.width + 'px'; g.style.left = r.left + 'px'; g.style.top = r.top + 'px';
      this.shadowRoot.append(g);
      // a transformed ancestor (swipe or view animations) shifts position: fixed, so measure the shift once
      const q = g.getBoundingClientRect();
      t.classList.add('ph');
      d = { t, g, id, dx: x - r.left + (q.left - r.left), dy: y - r.top + (q.top - r.top) }; at = [x, y]; edge();
    };
    const move = (x, y) => {
      at = [x, y]; d.g.style.left = x - d.dx + 'px'; d.g.style.top = y - d.dy + 'px';
      const cs = [...cols.children], c = cs.find((k) => x < k.getBoundingClientRect().right + 8) || cs[cs.length - 1];
      const nx = [...c.children].find((k) => { if (k === d.t) return false; const r = k.getBoundingClientRect(); return y < r.top + r.height / 2; }) || null;
      if (d.t.parentNode !== c || (nx ? d.t.nextElementSibling !== nx : d.t !== c.lastElementChild)) c.insertBefore(d.t, nx);
    };
    // near the top or bottom of the screen the page scrolls by itself, so a block can go past what fits on screen
    const edge = () => {
      if (!d) return;
      const y = at[1], top = (parseFloat(getComputedStyle(this).getPropertyValue('--header-height')) || 56) + 70;
      const v = y < top ? -Math.min(18, (top - y) / 3) : y > innerHeight - 70 ? Math.min(18, (y - innerHeight + 70) / 3) : 0;
      if (v) { this.scroller().scrollBy(0, v); move(at[0], at[1]); }
      raf = requestAnimationFrame(edge);
    };
    cols.addEventListener('pointerdown', (e) => {
      const t = e.target.closest('.t'); if (!t || e.button || d || hold) return;
      if (e.pointerType === 'mouse') { e.preventDefault(); cols.setPointerCapture(e.pointerId); return begin(t, e.clientX, e.clientY, e.pointerId); }
      // touch and pen: hold first, so a quick swipe still scrolls the page
      t.classList.add('hold');
      hold = { t, x: e.clientX, y: e.clientY, tm: setTimeout(() => { const h = hold; hold = null; h.t.classList.remove('hold'); if (navigator.vibrate) navigator.vibrate(15); begin(h.t, h.x, h.y, 'touch'); }, GC_HOLD_MS) };
    });
    cols.addEventListener('pointermove', (e) => {
      if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) unhold(); else if (hold) { hold.x = e.clientX; hold.y = e.clientY; }
      if (d && e.pointerId === d.id) move(e.clientX, e.clientY);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((k) => cols.addEventListener(k, (e) => { if (e.pointerType === 'mouse') drop(); else unhold(); }));
    // touch: once the tile is picked up, the finger moves it instead of scrolling the page
    cols.addEventListener('touchmove', (e) => { if (!d) return; e.preventDefault(); const p = e.touches[0]; if (p) move(p.clientX, p.clientY); }, { passive: false });
    cols.addEventListener('touchend', () => drop());
    cols.addEventListener('touchcancel', () => drop());
    cols.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  scroller() {
    let n = this;
    while (n) {
      if (n instanceof Element && n !== this) { const o = getComputedStyle(n).overflowY; if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight) return n; }
      n = n.parentNode || n.host;
    }
    return document.scrollingElement || document.documentElement;
  }

  startEdit() {
    if (this.editing || !this.cols || this.preview) return;
    const $ = (i) => this.shadowRoot.getElementById(i), cols = $('cols'), gx = this.cfg.column_gap ?? 32;
    cols.textContent = ''; cols.style.gridTemplateColumns = `repeat(${this.n},minmax(0,1fr))`; cols.style.gap = `${gx / 2}px`;
    for (const list of this.n === 1 ? [this.base1 || []] : this.cols) {
      const c = document.createElement('div'); c.className = 'c';
      for (const b of list) {
        const t = document.createElement('div'); t.className = 't'; t.dataset.id = b.id;
        // each tile's height follows its block's height (one column: all the same)
        t.style.height = this.n === 1 ? '46px' : `${Math.max(40, Math.min(150, Math.round((b.h || 0) / 5)))}px`;
        const i = document.createElement('ha-icon'); i.setAttribute('icon', 'mdi:drag');
        const s = document.createElement('span'); s.textContent = b.name;
        t.append(i, s);
        if (!b.h) { const m = document.createElement('small'); m.textContent = 'hidden now'; t.append(m); }
        c.append(t);
      }
      cols.append(c);
    }
    $('bar').firstElementChild.textContent = this.n === 1
      ? 'Hold a block, then drag it.'
      : `Drag the blocks (${this.n} columns). Taller tile = taller block.`;
    this.editing = { n: this.n };
    $('pen').hidden = true; $('w').classList.add('off'); $('ed').hidden = false; this.style.height = '';
    this.esc = (e) => { if (e.key === 'Escape') this.endEdit(); };
    window.addEventListener('keydown', this.esc);
  }

  endEdit() {
    if (!this.editing) return;
    this.dropTile(); this.editing = null; window.removeEventListener('keydown', this.esc);
    this.shadowRoot.getElementById('ed').hidden = true; this.shadowRoot.getElementById('w').classList.remove('off');
    this.soon();
  }
}

/* ---------- visual editor: basic options as a form, blocks as YAML ---------- */
const GC_SCHEMA = [
  { type: 'grid', name: '', schema: [
    { name: 'max_columns', selector: { number: { min: 1, max: 6, mode: 'box' } } },
    { name: 'min_width', selector: { number: { min: 150, max: 1200, step: 10, mode: 'box', unit_of_measurement: 'px' } } },
    { name: 'column_gap', selector: { number: { min: 0, max: 64, mode: 'box', unit_of_measurement: 'px' } } },
    { name: 'row_gap', selector: { number: { min: 0, max: 64, mode: 'box', unit_of_measurement: 'px' } } },
  ] },
  { name: 'layout_key', selector: { text: {} } },
  { name: 'block_swipe', selector: { boolean: {} } },
  { name: 'blocks', selector: { object: {} } },
];
const GC_LABELS = {
  max_columns: 'Max columns',
  min_width: 'Min column width',
  column_gap: 'Column gap',
  row_gap: 'Row gap',
  layout_key: 'Layout key (turns on Edit layout)',
  block_swipe: 'Block swipe navigation over this card',
  blocks: 'Blocks (YAML: a list of { id, title, cards: [...] })',
};
const GC_HELPERS = {
  max_columns: 'Default 3', min_width: 'Default 320', column_gap: 'Default 32', row_gap: 'Default 8',
  layout_key: 'Letters, digits and _. Each user\'s arrangement is saved under this key. Leave it empty to turn dragging off.',
  blocks: 'Child cards are edited here as YAML; the visual editor cannot open cards inside this card.',
};

class GaplessColumnsCardEditor extends HTMLElement {
  setConfig(config) { this._config = config; this.render(); }
  set hass(h) { this._hass = h; if (this.form) this.form.hass = h; }
  connectedCallback() { this.render(); }
  render() {
    if (!this._config || !this.isConnected) return;
    if (!this.form) {
      this.form = document.createElement('ha-form');
      this.form.computeLabel = (s) => GC_LABELS[s.name] || s.name;
      this.form.computeHelper = (s) => GC_HELPERS[s.name];
      this.form.addEventListener('value-changed', (e) => {
        e.stopPropagation();
        const v = { ...e.detail.value };
        if (v.layout_key === '') delete v.layout_key;
        if (!v.block_swipe) delete v.block_swipe;
        if (!Array.isArray(v.blocks)) return; // incomplete YAML: wait for a valid list
        this._config = v;
        this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: v }, bubbles: true, composed: true }));
      });
      this.append(this.form);
    }
    this.form.hass = this._hass; this.form.schema = GC_SCHEMA; this.form.data = this._config;
  }
}

if (!customElements.get(GC_TAG)) customElements.define(GC_TAG, GaplessColumnsCard);
if (!customElements.get(GC_TAG + '-editor')) customElements.define(GC_TAG + '-editor', GaplessColumnsCardEditor);
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === GC_TAG)) {
  window.customCards.push({
    type: GC_TAG,
    name: 'Gapless Columns Card',
    description: 'Blocks of any cards in columns with no gaps; each user can drag them into place.',
    preview: false,
    documentationURL: 'https://github.com/paulorfo/gapless-columns-card',
  });
}
console.info(`%c GAPLESS-COLUMNS-CARD %c v${GC_VERSION} `, 'background:#3b82f6;color:#fff;border-radius:3px 0 0 3px', 'background:#e5e7eb;color:#111;border-radius:0 3px 3px 0');
