// Flag Atlas — "Create a Flag": location check → designer → details → submit for review.
import { SITE_NAME, $, $$, esc, state, api, getLoc, attachSearch, locFlag, toast, requireLogin, svgDataURL } from './common.js';

const FR = window.FlagRender;
const PALETTE = ['#ffffff', '#000000', '#c8102e', '#e4002b', '#ff6b00', '#f2c400', '#fcd116', '#009a44', '#006a4e', '#00843d', '#0072ce', '#1f3a68', '#012169', '#00a3e0', '#75aadb', '#7a1f3d', '#5b2c83', '#8d6e63', '#b8860b', '#d4af37', '#c0c0c0', '#6d6e71', '#ee2737', '#ffcd00'];
const BG_TYPES = [['solid', 'Solid'], ['h2', 'Bicolour'], ['h3', 'Triband'], ['v2', 'Vertical'], ['v3', 'Tricolour'], ['diag', 'Diagonal'], ['quarter', 'Quartered'], ['nordic', 'Nordic cross'], ['canton', 'Canton'], ['border', 'Bordure'], ['hoist', 'Hoist triangle']];
const SHAPE_DEFS = [['circle', 'Circle', { size: 140 }], ['ring', 'Ring', { size: 150 }], ['rect', 'Bar', { size: 200 }], ['triangle', 'Triangle', { size: 150 }], ['diamond', 'Lozenge', { size: 170 }], ['chevron', 'Chevron', { size: 200 }], ['cross', 'Cross', { size: 320, thickness: 60 }], ['saltire', 'Saltire', { size: 340, thickness: 50 }]];
const SYMBOL_DEFS = [['star', 'Star', { size: 110 }], ['star6', 'Six-point star', { size: 110 }], ['sun', 'Sun', { size: 140 }], ['crescent', 'Crescent', { size: 130 }]];

let ov, ctx;

export function openCreator(prefill, { onDone } = {}) {
  ov = $('#creator');
  ctx = { step: 1, loc: null, elig: null, design: FR.blank(), sel: null, undo: [], redo: [], tab: 'bg', onDone, title: '', description: '', inspiration: '' };
  ov.classList.remove('hidden');
  history.replaceState(null, '', '#/create');
  if (prefill) pickLocation(prefill); else drawStep1();
}
function close() {
  ov.classList.add('hidden'); ov.innerHTML = '';
  if (location.hash === '#/create') history.replaceState(null, '', '#/');
}
function head(title) {
  const s = ctx.step;
  return `<div class="ov-head"><span class="ov-t">${esc(title)}</span>
    <div class="cr-steps"><span class="${s === 1 ? 'on' : 'done'}">1 · Location</span><span class="${s === 2 ? 'on' : s > 2 ? 'done' : ''}">2 · Design</span><span class="${s === 3 ? 'on' : ''}">3 · Submit</span></div>
    <button class="icon-btn" data-x aria-label="Close">×</button></div>`;
}
function wireClose() { $('[data-x]', ov).onclick = () => { if (ctx.step === 2 && ctx.design.elements.length && !confirm('Discard this design?')) return; close(); }; }

// ---------------- step 1: location
function drawStep1() {
  ctx.step = 1;
  const l = ctx.loc, e = ctx.elig;
  let status = '';
  if (l && e) {
    if (e.disputed) status = `<div class="elig no"><span>⛔</span><div><b>This is a disputed territory.</b><br>Community flags are not accepted for disputed areas.</div></div>`;
    else if (!e.eligible) status = `<div class="elig no"><span>⛔</span><div><b>This location already has an official flag.</b><br>Community submissions are not available for this location. ${esc(SITE_NAME)} never replaces official flags.</div></div>`;
    else status = `<div class="elig yes"><span>✓</span><div><b>This location does not currently have an official flag.</b><br>You can submit a community-designed flag for review.${e.hasApprovedCommunity ? ' A community flag is already approved here; a new approved design would replace it.' : ''}</div></div>`;
  } else if (l && !e) status = `<div class="elig info">Checking the atlas…</div>`;
  ov.innerHTML = head('Create a Flag') + `<div class="ov-body"><div class="cr-loc">
    <h2>Create a flag for…</h2>
    <p class="lead">Community flags can only be proposed for places that have <b>no official flag</b>. Approved designs are always labelled <i>Community-contributed</i> and never shown as official.</p>
    <div class="cr-search"><input id="cr-q" placeholder="Search a state, district, county…" autocomplete="off"><div class="search-results" id="cr-res"></div></div>
    ${l ? `<div class="cr-selected"><div class="p-kicker">Selected</div><div class="cs-name">${esc(l.name)}</div><div class="cs-meta">${esc(l.level)}${l.country ? ' · Country: ' + esc(l.country.name) : ''}</div>${status}</div>` : ''}
    <div class="cr-foot"><span class="src-mini">Tip: try “Chennai”, “Tamil Nadu” or “Maharashtra”.</span><button class="btn btn-ink" id="cr-next" ${l && e?.eligible ? '' : 'disabled'}>Start designing →</button></div>
  </div></div>`;
  wireClose();
  attachSearch($('#cr-q'), $('#cr-res'), (r) => pickLocation(r[0]), (r) => !r[0].startsWith('h:'));
  $('#cr-next').onclick = () => { ctx.step = 2; drawDesigner(); };
  setTimeout(() => $('#cr-q')?.focus(), 50);
}
async function pickLocation(id) {
  ctx.loc = await getLoc(id); ctx.elig = null;
  if (!ctx.loc) return toast('Unknown location');
  drawStep1();
  try { ctx.elig = await api('/api/eligibility?location_id=' + encodeURIComponent(id)); }
  catch { const f = locFlag(ctx.loc, null); ctx.elig = { eligible: f.status !== 'official' }; }
  drawStep1();
}

// ---------------- step 2: designer
function snapshot() { ctx.undo.push(JSON.stringify(ctx.design)); if (ctx.undo.length > 80) ctx.undo.shift(); ctx.redo = []; }
function undo() { if (!ctx.undo.length) return; ctx.redo.push(JSON.stringify(ctx.design)); ctx.design = JSON.parse(ctx.undo.pop()); ctx.sel = null; drawDesigner(); }
function redo() { if (!ctx.redo.length) return; ctx.undo.push(JSON.stringify(ctx.design)); ctx.design = JSON.parse(ctx.redo.pop()); ctx.sel = null; drawDesigner(); }
const selEl = () => ctx.design.elements.find((e) => e.id === ctx.sel);
const uid = () => Math.random().toString(36).slice(2, 9);

function bgThumb(type) {
  const d = { background: { type, colors: ctx.design.background.colors }, elements: [] };
  return FR.render(d, { width: 60, height: 40 });
}
function shapeThumb(type, extra) {
  const d = { background: { type: 'solid', colors: ['#f3f1ec'] }, elements: [{ type, x: 300, y: 200, size: (extra.size || 120) * 1.5, color: '#1c1b19', thickness: (extra.thickness || 60) * 1.3, text: 'Aa' }] };
  return FR.render(d, { width: 60, height: 40 });
}

function drawDesigner() {
  ctx.step = 2;
  const d = ctx.design, s = selEl();
  const tab = ctx.tab;
  const nColors = { solid: 1, h2: 2, v2: 2, diag: 2, quarter: 2, nordic: 2, canton: 2, border: 2, hoist: 2, h3: 3, v3: 3 }[d.background.type];
  let pane = '';
  if (tab === 'bg') {
    pane = `<div class="dz-label">Pattern</div><div class="tiles">${BG_TYPES.map(([t, n]) => `<button class="tile ${d.background.type === t ? 'on' : ''}" data-bg="${t}" title="${n}">${bgThumb(t)}</button>`).join('')}</div>
      <div class="dz-label">Colours</div>${Array.from({ length: nColors }, (_, i) => `<div class="color-row"><input type="color" data-bgc="${i}" value="${d.background.colors[i]}"><span>${['First', 'Second', 'Third'][i]} colour</span></div><div class="swatches" style="margin-bottom:10px">${PALETTE.map((c) => `<button class="sw ${d.background.colors[i] === c ? 'on' : ''}" style="background:${c}" data-bgsw="${i}" data-c="${c}" title="${c}"></button>`).join('')}</div>`).join('')}`;
  } else if (tab === 'shapes') {
    pane = `<div class="dz-label">Shapes</div><div class="tiles">${SHAPE_DEFS.map(([t, n, ex]) => `<button class="tile" data-add="${t}" title="${n}">${shapeThumb(t, ex)}</button>`).join('')}</div><p class="dz-hint">Click to add, then drag on the canvas.</p>`;
  } else if (tab === 'symbols') {
    pane = `<div class="dz-label">Symbols</div><div class="tiles">${SYMBOL_DEFS.map(([t, n, ex]) => `<button class="tile" data-add="${t}" title="${n}">${shapeThumb(t, ex)}</button>`).join('')}</div>
      <div class="dz-label">Star arrangements</div><div class="prop-row"><button class="btn" data-preset="arc">Arc of 5 stars</button><button class="btn" data-preset="ring12">Ring of 12</button><button class="btn" data-preset="canton">Stars in canton</button></div>`;
  } else if (tab === 'text') {
    pane = `<div class="dz-label">Text</div><p class="dz-hint" style="margin-top:0">Use text sparingly; good flags read well from a distance.</p><div class="prop"><input type="text" id="dz-text" maxlength="40" placeholder="e.g. 1956"></div><button class="btn" id="dz-add-text">Add text</button>`;
  } else if (tab === 'upload') {
    pane = `<div class="dz-label">Upload artwork</div><label class="upload-drop">PNG, JPEG or WebP · up to 250 KB<br><b>Choose file…</b><input type="file" id="dz-up" accept="image/png,image/jpeg,image/webp" hidden></label><p class="dz-hint">Uploads must be your own work. Reviewers may reject designs that include copyrighted emblems.</p>`;
  } else if (tab === 'layers') {
    pane = `<div class="dz-label">Layers (top first)</div>${d.elements.length ? `<ul class="layers">${[...d.elements].reverse().map((e) => `<li data-pick="${e.id}" class="${e.id === ctx.sel ? 'on' : ''}"><i style="background:${e.color}"></i>${esc(e.type === 'text' ? '“' + e.text + '”' : e.type)}</li>`).join('')}</ul>` : '<p class="dz-hint">No elements yet.</p>'}`;
  }
  const props = s ? `<div class="dz-label">Selected · ${esc(s.type)}</div>
      ${s.type !== 'image' ? `<div class="prop"><label>Colour</label><div class="color-row"><input type="color" data-p="color" value="${s.color}"></div><div class="swatches">${PALETTE.map((c) => `<button class="sw ${s.color === c ? 'on' : ''}" style="background:${c}" data-psw="${c}"></button>`).join('')}</div></div>` : ''}
      <div class="prop"><label>Size <span data-v="size">${Math.round(s.size)}</span></label><input type="range" min="10" max="700" value="${s.size}" data-p="size"></div>
      <div class="prop"><label>Rotation <span data-v="rotation">${Math.round(s.rotation)}°</span></label><input type="range" min="-180" max="180" value="${s.rotation}" data-p="rotation"></div>
      ${s.thickness != null ? `<div class="prop"><label>Thickness <span data-v="thickness">${Math.round(s.thickness)}</span></label><input type="range" min="6" max="200" value="${s.thickness}" data-p="thickness"></div>` : ''}
      <div class="prop"><label>Opacity</label><input type="range" min="0.1" max="1" step="0.05" value="${s.opacity ?? 1}" data-p="opacity"></div>
      ${s.type === 'text' ? `<div class="prop"><label>Text</label><input type="text" value="${esc(s.text)}" data-p="text" maxlength="40"></div><div class="prop"><label>Font</label><select data-p="font">${Object.keys(FR.FONTS).map((f) => `<option ${s.font === f ? 'selected' : ''}>${f}</option>`).join('')}</select></div><div class="prop"><label><input type="checkbox" data-p="weight" ${s.weight === 'bold' ? 'checked' : ''}> Bold</label></div>` : ''}
      <div class="prop-row"><button class="btn" data-act="center">Centre</button><button class="btn" data-act="hoist">Hoist</button><button class="btn" data-act="front">Front</button><button class="btn" data-act="back">Back</button><button class="btn" data-act="dup">Duplicate</button><button class="btn btn-danger" data-act="del">Delete</button></div>`
    : `<div class="dz-label">Properties</div><p class="dz-hint">Select an element on the canvas to edit it. Arrow keys nudge it; Delete removes it.</p>
       <div class="dz-label">Design principles</div><ol class="dz-hint" style="padding-left:16px;margin:0"><li>Keep it simple enough for a child to draw from memory.</li><li>Use meaningful symbolism.</li><li>Use 2–3 basic colours.</li><li>No lettering or seals.</li><li>Be distinctive.</li></ol><p class="src-mini">After NAVA's <i>Good Flag, Bad Flag</i>.</p>`;

  ov.innerHTML = head(`Designing a flag for ${ctx.loc.name}`) + `<div class="designer">
    <div class="dz-tools"><div class="dz-tabs">${[['bg', 'Background'], ['shapes', 'Shapes'], ['symbols', 'Symbols'], ['text', 'Text'], ['upload', 'Upload'], ['layers', 'Layers']].map(([k, n]) => `<button class="${tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</div><div class="dz-pane">${pane}</div></div>
    <div class="dz-canvas">
      <div class="dz-bar"><button class="btn" data-act="undo" ${ctx.undo.length ? '' : 'disabled'}>↶ Undo</button><button class="btn" data-act="redo" ${ctx.redo.length ? '' : 'disabled'}>↷ Redo</button><button class="btn" data-act="clear">Clear</button></div>
      <div class="dz-stage" id="dz-stage"></div>
      <div class="dz-hint">3:2 · scalable SVG · ${d.elements.length} element${d.elements.length === 1 ? '' : 's'}</div>
      <div style="display:flex;gap:8px"><button class="btn" data-act="back1">← Location</button><button class="btn btn-ink" data-act="next">Preview &amp; submit →</button></div>
    </div>
    <div class="dz-props">${props}</div>
  </div>`;
  wireClose();
  renderCanvas();
  wireDesigner();
}

function renderCanvas() {
  const st = $('#dz-stage'); if (!st) return;
  st.innerHTML = FR.render(ctx.design);
  const svgEl = $('svg', st);
  svgEl.setAttribute('width', '100%'); svgEl.setAttribute('height', '100%');
  const s = selEl();
  if (s) {
    const node = $(`[data-id="${s.id}"]`, svgEl);
    if (node) {
      try {
        const bb = node.getBBox(); const m = node.getCTM(); const root = svgEl.getCTM().inverse();
        const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        const pts = [[bb.x, bb.y], [bb.x + bb.width, bb.y], [bb.x, bb.y + bb.height], [bb.x + bb.width, bb.y + bb.height]].map(([x, y]) => { const p = svgEl.createSVGPoint(); p.x = x; p.y = y; return p.matrixTransform(m).matrixTransform(root); });
        const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
        r.setAttribute('x', Math.min(...xs) - 4); r.setAttribute('y', Math.min(...ys) - 4);
        r.setAttribute('width', Math.max(...xs) - Math.min(...xs) + 8); r.setAttribute('height', Math.max(...ys) - Math.min(...ys) + 8);
        r.setAttribute('class', 'dz-sel'); svgEl.appendChild(r);
      } catch { }
    }
  }
  // dragging
  let drag = null;
  const toSvg = (e) => { const p = svgEl.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svgEl.getScreenCTM().inverse()); };
  svgEl.onpointerdown = (e) => {
    const node = e.target.closest('[data-id]');
    if (!node) { if (ctx.sel) { ctx.sel = null; drawDesigner(); } return; }
    const id = node.getAttribute('data-id');
    if (ctx.sel !== id) { ctx.sel = id; drawDesigner(); }
    const el = selEl(); const p = toSvg(e);
    drag = { dx: p.x - el.x, dy: p.y - el.y, moved: false };
    $('#dz-stage svg').setPointerCapture?.(e.pointerId);
    const sv = $('#dz-stage svg');
    sv.onpointermove = (ev) => {
      if (!drag) return; const q = toSvg(ev);
      if (!drag.moved) { snapshot(); drag.moved = true; }
      const el2 = selEl(); el2.x = Math.round(q.x - drag.dx); el2.y = Math.round(q.y - drag.dy);
      // snap to centre lines
      if (Math.abs(el2.x - 300) < 8) el2.x = 300; if (Math.abs(el2.y - 200) < 8) el2.y = 200; if (Math.abs(el2.x - 150) < 6) el2.x = 150;
      renderCanvasFast();
    };
    sv.onpointerup = () => { if (drag?.moved) drawDesigner(); drag = null; };
  };
}
function renderCanvasFast() {
  const st = $('#dz-stage'); const old = $('svg', st);
  const onDown = old.onpointerdown, onMove = old.onpointermove, onUp = old.onpointerup;
  const tmp = document.createElement('div'); tmp.innerHTML = FR.render(ctx.design);
  const n = $('svg', tmp); n.setAttribute('width', '100%'); n.setAttribute('height', '100%');
  old.innerHTML = n.innerHTML;
}

function addElement(type, extra = {}) {
  snapshot();
  const base = { id: uid(), type, x: 300, y: 200, size: 120, rotation: 0, color: '#ffffff', opacity: 1, ...extra };
  // pick a colour that contrasts with the background at the centre of the flag
  const bg = ctx.design.background;
  const centre = ['h3', 'v3', 'border'].includes(bg.type) ? (bg.type === 'border' ? bg.colors[0] : bg.colors[1]) : bg.colors[0];
  const lum = (h) => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
  if (!extra.color) base.color = lum(centre) > 0.6 ? (type === 'sun' || type === 'star' ? '#c8102e' : '#1c1b19') : (type === 'sun' ? '#f2c400' : '#ffffff');
  ctx.design.elements.push(base); ctx.sel = base.id; drawDesigner();
}
function preset(kind) {
  snapshot();
  const add = (o) => ctx.design.elements.push({ id: uid(), type: 'star', size: 50, rotation: 0, color: '#ffffff', opacity: 1, ...o });
  if (kind === 'arc') for (let i = 0; i < 5; i++) { const a = Math.PI * (0.15 + 0.7 * (i / 4)); add({ x: 300 - Math.cos(a) * 140, y: 230 - Math.sin(a) * 110, size: 52 }); }
  if (kind === 'ring12') for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; add({ x: 300 + Math.cos(a) * 110, y: 200 + Math.sin(a) * 110, size: 40, color: '#ffcc00' }); }
  if (kind === 'canton') for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) add({ x: 35 + c * 50 + (r % 2) * 25, y: 35 + r * 60, size: 34 });
  ctx.sel = null; drawDesigner();
}

function wireDesigner() {
  const d = ctx.design;
  $$('[data-tab]', ov).forEach((b) => (b.onclick = () => { ctx.tab = b.dataset.tab; drawDesigner(); }));
  $$('[data-bg]', ov).forEach((b) => (b.onclick = () => { snapshot(); d.background.type = b.dataset.bg; drawDesigner(); }));
  $$('[data-bgc]', ov).forEach((inp) => { inp.onfocus = () => snapshot(); inp.oninput = () => { d.background.colors[+inp.dataset.bgc] = inp.value; renderCanvas(); }; inp.onchange = () => drawDesigner(); });
  $$('[data-bgsw]', ov).forEach((b) => (b.onclick = () => { snapshot(); d.background.colors[+b.dataset.bgsw] = b.dataset.c; drawDesigner(); }));
  $$('[data-add]', ov).forEach((b) => (b.onclick = () => { const def = [...SHAPE_DEFS, ...SYMBOL_DEFS].find((x) => x[0] === b.dataset.add); addElement(def[0], { ...def[2] }); }));
  $$('[data-preset]', ov).forEach((b) => (b.onclick = () => preset(b.dataset.preset)));
  $$('[data-pick]', ov).forEach((li) => (li.onclick = () => { ctx.sel = li.dataset.pick; drawDesigner(); }));
  const at = $('#dz-add-text'); if (at) at.onclick = () => { const t = $('#dz-text').value.trim(); if (!t) return toast('Type some text first'); addElement('text', { text: t, size: 120, font: 'serif', weight: 'bold' }); };
  const up = $('#dz-up'); if (up) up.onchange = () => {
    const f = up.files[0]; if (!f) return;
    if (f.size > 250 * 1024) return toast('Image too large (max 250 KB)');
    const rd = new FileReader();
    rd.onload = () => { const img = new Image(); img.onload = () => addElement('image', { href: rd.result, aspect: img.width / img.height, size: 220 }); img.src = rd.result; };
    rd.readAsDataURL(f);
  };
  // properties
  const s = selEl();
  $$('[data-p]', ov).forEach((inp) => {
    inp.onfocus = () => snapshot();
    inp.onpointerdown = () => snapshot();
    inp.oninput = () => {
      const k = inp.dataset.p; const el = selEl(); if (!el) return;
      if (k === 'weight') el.weight = inp.checked ? 'bold' : 'normal';
      else if (k === 'text' || k === 'font' || k === 'color') el[k] = inp.value;
      else el[k] = +inp.value;
      const v = $(`[data-v="${k}"]`, ov); if (v) v.textContent = Math.round(+inp.value) + (k === 'rotation' ? '°' : '');
      renderCanvas();
    };
    inp.onchange = () => drawDesigner();
  });
  $$('[data-psw]', ov).forEach((b) => (b.onclick = () => { snapshot(); selEl().color = b.dataset.psw; drawDesigner(); }));
  $$('[data-act]', ov).forEach((b) => (b.onclick = () => {
    const a = b.dataset.act, el = selEl(), arr = d.elements;
    if (a === 'undo') return undo();
    if (a === 'redo') return redo();
    if (a === 'clear') { if (!arr.length) return; snapshot(); d.elements = []; ctx.sel = null; return drawDesigner(); }
    if (a === 'back1') return drawStep1();
    if (a === 'next') return drawStep3();
    if (!el) return;
    snapshot();
    const i = arr.indexOf(el);
    if (a === 'center') { el.x = 300; el.y = 200; }
    if (a === 'hoist') { el.x = 150; el.y = 200; }
    if (a === 'front') { arr.splice(i, 1); arr.push(el); }
    if (a === 'back') { arr.splice(i, 1); arr.unshift(el); }
    if (a === 'dup') { const c = { ...el, id: uid(), x: el.x + 30, y: el.y + 20 }; arr.push(c); ctx.sel = c.id; }
    if (a === 'del') { arr.splice(i, 1); ctx.sel = null; }
    drawDesigner();
  }));
  document.onkeydown = (e) => {
    if (ov.classList.contains('hidden') || ctx.step !== 2) return;
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    const el = selEl(); if (!el) return;
    const step = e.shiftKey ? 10 : 2;
    const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (mv) { e.preventDefault(); snapshot(); el.x += mv[0]; el.y += mv[1]; renderCanvas(); }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); snapshot(); d.elements.splice(d.elements.indexOf(el), 1); ctx.sel = null; drawDesigner(); }
  };
}

// ---------------- step 3: details + submit
function drawStep3() {
  ctx.step = 3;
  const svg = FR.render(ctx.design);
  const sizes = [[150, 100], [60, 40], [27, 18]];
  ov.innerHTML = head('Submit for review') + `<div class="cr-review">
    <div>
      <div class="p-kicker">Preview</div>
      <div style="outline:2px dashed var(--community);outline-offset:6px;margin:10px 6px 18px">${svg.replace('width="600" height="400"', 'width="100%" height="auto" style="display:block;box-shadow:0 0 0 1px rgba(0,0,0,.1),0 10px 30px rgba(0,0,0,.12)"')}</div>
      <span class="comm-tag">⚑ Community design · will never be presented as official</span>
      <div class="pv-sizes">${sizes.map(([w, h]) => `<figure>${FR.render(ctx.design, { width: w, height: h })}<figcaption>${w}px</figcaption></figure>`).join('')}<figure style="margin-left:auto;text-align:left;max-width:160px">How it reads at map size. Small sizes are the real test of a flag.</figure></div>
    </div>
    <div>
      <h2 class="cr-h2">${esc(ctx.loc.name)}</h2>
      <div class="cs-meta" style="color:var(--muted);margin-bottom:18px">${esc(ctx.loc.level)}${ctx.loc.country ? ' · ' + esc(ctx.loc.country.name) : ''}</div>
      <div class="field"><label>Title <small>(optional)</small></label><input id="f-title" maxlength="80" value="${esc(ctx.title)}" placeholder="e.g. Coastal Sun"></div>
      <div class="field"><label>Description <small>(what the elements represent)</small></label><textarea id="f-desc" maxlength="1200" placeholder="The blue field represents… the star stands for…">${esc(ctx.description)}</textarea></div>
      <div class="field"><label>Reason / inspiration <small>(optional)</small></label><textarea id="f-insp" maxlength="1200" placeholder="Local history, landscape, culture…">${esc(ctx.inspiration)}</textarea></div>
      <div class="note">Your submission is reviewed by ${esc(SITE_NAME)} reviewers. If approved, it appears on the map labelled <b>Community-contributed</b>. If the location later adopts an official flag, the official flag always takes precedence.</div>
      <div class="err" id="f-err" style="color:#a3261b;min-height:18px"></div>
      <div style="display:flex;justify-content:space-between;gap:8px"><button class="btn" id="f-back">← Back to designer</button><button class="btn btn-ink" id="f-submit">Submit for review</button></div>
    </div>
  </div>`;
  wireClose();
  const keep = () => { ctx.title = $('#f-title').value; ctx.description = $('#f-desc').value; ctx.inspiration = $('#f-insp').value; };
  $('#f-back').onclick = () => { keep(); drawDesigner(); };
  $('#f-submit').onclick = async () => {
    keep();
    if (ctx.description.trim().length < 10) return ($('#f-err').textContent = 'Please describe your design (at least 10 characters).');
    const u = await requireLogin('Sign in or create an account to submit your flag for review.');
    if (!u) return;
    $('#f-submit').disabled = true;
    try {
      const j = await api('/api/submissions', { body: { location_id: ctx.loc.id, design_data: ctx.design, title: ctx.title, description: ctx.description, inspiration: ctx.inspiration } });
      drawDone(j.submission);
    } catch (e) { $('#f-err').textContent = e.message; $('#f-submit').disabled = false; }
  };
}
function drawDone(sub) {
  ov.innerHTML = head('Submitted') + `<div class="ov-body"><div class="cr-loc" style="text-align:center">
    <div style="max-width:320px;margin:0 auto 22px">${sub.preview_svg.replace('width="300" height="200"', 'width="100%" height="auto" style="display:block;box-shadow:0 0 0 1px rgba(0,0,0,.1)"')}</div>
    <h2>Thank you</h2><p class="lead">“${esc(sub.title)}” for <b>${esc(sub.location_name)}</b> is now <b>pending review</b>. Submission ID <code>${esc(sub.id)}</code>.</p>
    <div style="display:flex;gap:8px;justify-content:center"><button class="btn" id="d-new">Create another</button><button class="btn btn-ink" id="d-map">Back to the atlas</button></div>
    ${state.user?.role === 'admin' ? '<p class="src-mini" style="margin-top:18px">You are a reviewer. Open <b>Review</b> in the top bar to approve it.</p>' : ''}
  </div></div>`;
  wireClose();
  $('#d-new').onclick = () => openCreator(null, { onDone: ctx.onDone });
  $('#d-map').onclick = () => { close(); ctx.onDone && ctx.onDone(); };
  ctx.onDone && ctx.onDone();
}
