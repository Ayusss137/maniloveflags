/* Flag Atlas — shared flag design renderer (browser + Node).
 * A design is plain JSON; it is validated and rendered to SVG here, so the server never
 * trusts client-provided SVG markup. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FlagRender = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const W = 600, H = 400;
  const HEX = /^#[0-9a-fA-F]{6}$/;
  const SHAPES = ['circle', 'ring', 'star', 'star6', 'rect', 'triangle', 'diamond', 'cross', 'saltire', 'crescent', 'sun', 'chevron', 'text', 'image'];
  const BACKGROUNDS = ['solid', 'h2', 'h3', 'v2', 'v3', 'diag', 'quarter', 'nordic', 'canton', 'border', 'hoist'];
  const FONTS = { serif: "Georgia, 'Times New Roman', serif", sans: "Helvetica, Arial, sans-serif", mono: "'Courier New', monospace" };

  const num = (v, d, lo, hi) => { v = Number(v); if (!isFinite(v)) v = d; return Math.min(hi, Math.max(lo, v)); };
  const col = (c, d) => (typeof c === 'string' && HEX.test(c) ? c.toLowerCase() : d);
  const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

  function sanitize(design) {
    const d = design && typeof design === 'object' ? design : {};
    const bg = d.background || {};
    const type = BACKGROUNDS.includes(bg.type) ? bg.type : 'solid';
    const colors = Array.isArray(bg.colors) ? bg.colors.slice(0, 4).map((c, i) => col(c, ['#1f3a68', '#ffffff', '#c8102e', '#f2c400'][i])) : ['#1f3a68'];
    while (colors.length < 4) colors.push(['#1f3a68', '#ffffff', '#c8102e', '#f2c400'][colors.length]);
    const elements = (Array.isArray(d.elements) ? d.elements : []).slice(0, 40).filter((e) => e && SHAPES.includes(e.type)).map((e) => {
      const o = {
        id: String(e.id || Math.random().toString(36).slice(2, 9)).replace(/[^\w-]/g, '').slice(0, 16),
        type: e.type,
        x: num(e.x, W / 2, -200, W + 200), y: num(e.y, H / 2, -200, H + 200),
        size: num(e.size, 80, 4, 900), rotation: num(e.rotation, 0, -360, 360),
        color: col(e.color, '#ffffff'), opacity: num(e.opacity, 1, 0.05, 1),
      };
      if (e.type === 'text') { o.text = String(e.text || '').slice(0, 40); o.font = FONTS[e.font] ? e.font : 'serif'; o.weight = e.weight === 'bold' ? 'bold' : 'normal'; }
      if (e.type === 'image') {
        const href = String(e.href || '');
        o.href = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(href) && href.length < 400000 ? href : '';
        o.aspect = num(e.aspect, 1, 0.1, 10);
      }
      if (e.type === 'cross' || e.type === 'saltire') o.thickness = num(e.thickness, 60, 4, 300);
      return o;
    });
    return { version: 1, ratio: '3:2', background: { type, colors }, elements };
  }

  function starPath(cx, cy, r, points, inner) {
    let p = '';
    for (let i = 0; i < points * 2; i++) {
      const rr = i % 2 === 0 ? r : r * inner;
      const a = -Math.PI / 2 + (i * Math.PI) / points;
      p += (i ? 'L' : 'M') + (cx + rr * Math.cos(a)).toFixed(2) + ',' + (cy + rr * Math.sin(a)).toFixed(2);
    }
    return p + 'Z';
  }

  function background(bg) {
    const [a, b, c, d] = bg.colors;
    switch (bg.type) {
      case 'h2': return `<rect width="${W}" height="${H / 2}" fill="${a}"/><rect y="${H / 2}" width="${W}" height="${H / 2}" fill="${b}"/>`;
      case 'h3': return `<rect width="${W}" height="${H}" fill="${b}"/><rect width="${W}" height="${H / 3}" fill="${a}"/><rect y="${(2 * H) / 3}" width="${W}" height="${H / 3}" fill="${c}"/>`;
      case 'v2': return `<rect width="${W / 2}" height="${H}" fill="${a}"/><rect x="${W / 2}" width="${W / 2}" height="${H}" fill="${b}"/>`;
      case 'v3': return `<rect width="${W}" height="${H}" fill="${b}"/><rect width="${W / 3}" height="${H}" fill="${a}"/><rect x="${(2 * W) / 3}" width="${W / 3}" height="${H}" fill="${c}"/>`;
      case 'diag': return `<rect width="${W}" height="${H}" fill="${a}"/><path d="M${W},0L${W},${H}L0,${H}Z" fill="${b}"/>`;
      case 'quarter': return `<rect width="${W / 2}" height="${H / 2}" fill="${a}"/><rect x="${W / 2}" width="${W / 2}" height="${H / 2}" fill="${b}"/><rect y="${H / 2}" width="${W / 2}" height="${H / 2}" fill="${b}"/><rect x="${W / 2}" y="${H / 2}" width="${W / 2}" height="${H / 2}" fill="${a}"/>`;
      case 'nordic': return `<rect width="${W}" height="${H}" fill="${a}"/><rect x="165" width="70" height="${H}" fill="${b}"/><rect y="165" width="${W}" height="70" fill="${b}"/>`;
      case 'canton': return `<rect width="${W}" height="${H}" fill="${a}"/><rect width="${W * 0.4}" height="${H / 2}" fill="${b}"/>`;
      case 'border': return `<rect width="${W}" height="${H}" fill="${b}"/><rect x="40" y="40" width="${W - 80}" height="${H - 80}" fill="${a}"/>`;
      case 'hoist': return `<rect width="${W}" height="${H}" fill="${a}"/><path d="M0,0L${W * 0.45},${H / 2}L0,${H}Z" fill="${b}"/>`;
      default: return `<rect width="${W}" height="${H}" fill="${a}"/>`;
    }
  }

  function element(e) {
    const s = e.size, r = s / 2;
    const t = `transform="translate(${e.x.toFixed(1)},${e.y.toFixed(1)}) rotate(${e.rotation})"`;
    const f = `fill="${e.color}" fill-opacity="${e.opacity}"`;
    const id = `data-id="${e.id}"`;
    switch (e.type) {
      case 'circle': return `<circle ${id} ${t} r="${r}" ${f}/>`;
      case 'ring': return `<circle ${id} ${t} r="${r * 0.85}" fill="none" stroke="${e.color}" stroke-opacity="${e.opacity}" stroke-width="${r * 0.3}"/>`;
      case 'star': return `<path ${id} ${t} d="${starPath(0, 0, r, 5, 0.382)}" ${f}/>`;
      case 'star6': return `<path ${id} ${t} d="${starPath(0, 0, r, 6, 0.55)}" ${f}/>`;
      case 'sun': {
        let p = ''; for (let i = 0; i < 24; i++) { const a = (i * Math.PI) / 12; const rr = i % 2 ? r * 0.62 : r; p += (i ? 'L' : 'M') + (rr * Math.cos(a)).toFixed(2) + ',' + (rr * Math.sin(a)).toFixed(2); }
        return `<g ${id} ${t}><path d="${p}Z" ${f}/></g>`;
      }
      case 'rect': return `<rect ${id} ${t} x="${-s / 2}" y="${-s / 4}" width="${s}" height="${s / 2}" ${f}/>`;
      case 'triangle': return `<path ${id} ${t} d="M0,${-r}L${r * 0.866},${r / 2}L${-r * 0.866},${r / 2}Z" ${f}/>`;
      case 'diamond': return `<path ${id} ${t} d="M0,${-r}L${r * 0.75},0L0,${r}L${-r * 0.75},0Z" ${f}/>`;
      case 'chevron': return `<path ${id} ${t} d="M${-r},${-r}L0,0L${-r},${r}L${-r * 0.55},${r}L${r * 0.45},0L${-r * 0.55},${-r}Z" ${f}/>`;
      case 'crescent': { const ix = (r * 0.6893).toFixed(2), iy = (r * 0.7245).toFixed(2); return `<path ${id} ${t} d="M${ix},${-iy}A${r},${r} 0 1 0 ${ix},${iy}A${r * 0.8},${r * 0.8} 0 1 1 ${ix},${-iy}Z" ${f}/>`; }
      case 'cross': { const k = e.thickness; return `<g ${id} ${t} ${f}><rect x="${-s}" y="${-k / 2}" width="${s * 2}" height="${k}"/><rect x="${-k / 2}" y="${-s}" width="${k}" height="${s * 2}"/></g>`; }
      case 'saltire': { const k = e.thickness; return `<g ${id} transform="translate(${e.x},${e.y}) rotate(${e.rotation})" ${f}><rect x="${-s * 1.2}" y="${-k / 2}" width="${s * 2.4}" height="${k}" transform="rotate(33.7)"/><rect x="${-s * 1.2}" y="${-k / 2}" width="${s * 2.4}" height="${k}" transform="rotate(-33.7)"/></g>`; }
      case 'text': return `<text ${id} ${t} text-anchor="middle" dominant-baseline="central" font-family="${FONTS[e.font]}" font-weight="${e.weight}" font-size="${s * 0.5}" ${f}>${esc(e.text)}</text>`;
      case 'image': if (!e.href) return ''; { const w = s, h = s / e.aspect; return `<image ${id} ${t} x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" opacity="${e.opacity}" href="${e.href}" preserveAspectRatio="xMidYMid meet"/>`; }
    }
    return '';
  }

  function render(design, opts) {
    const d = sanitize(design);
    const o = opts || {};
    const inner = background(d.background) + d.elements.map(element).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${o.width || W}" height="${o.height || H}"><defs><clipPath id="fa-clip"><rect width="${W}" height="${H}"/></clipPath></defs><g clip-path="url(#fa-clip)">${inner}</g></svg>`;
  }

  function blank() {
    return { version: 1, ratio: '3:2', background: { type: 'h3', colors: ['#1f3a68', '#ffffff', '#c8102e', '#f2c400'] }, elements: [] };
  }

  return { W, H, sanitize, render, blank, SHAPES, BACKGROUNDS, FONTS, starPath };
});
