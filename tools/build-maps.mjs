// The PNG link previews in maps/ are rendered from these SVGs with any SVG renderer at 1200x630.
// Builds the two Ontario speed-limit maps as plain SVG files. No dependencies.
//   node tools/build-maps.mjs                 -> writes maps/*.svg
//   node tools/build-maps.mjs <dir>           -> also writes the 1200x630 link-preview SVG of the
//                                                110 km/h map to <dir> (rendered to PNG separately)
// Facts: Ontario Regulation 619 as consolidated to Nov 30, 2026, checked Dec 2, 2026.
// To change a limit, edit the number after a point in HIGHWAYS: it is the limit on the leg that
// starts at that point and runs to the next point. 110 = green, 100 or lower = amber and dashed.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------- DATA
// [lon, lat, limit on the leg that starts here]; the last point of a highway has no limit.
const HIGHWAYS = {
  '401': [
    [-83.07, 42.25, 100], [-82.93, 42.24, 110], [-82.55, 42.29, 110], [-82.2, 42.35, 110],
    [-81.85, 42.57, 110], [-81.55, 42.78, 110], [-81.25, 42.91, 110], [-80.72, 43.11, 110], [-80.32, 43.40, 110],
    [-79.88, 43.55, 110], [-79.65, 43.63, 110], [-79.57, 43.68, 100], [-79.50, 43.72, 100],
    [-79.33, 43.77, 110], [-79.02, 43.86, 110], [-78.85, 43.89, 110], [-78.6, 43.93, 110],
    [-78.17, 43.99, 110], [-77.38, 44.19, 110], [-76.5, 44.27, 110], [-75.70, 44.60, 110],
    [-75.50, 44.73, 110], [-74.73, 45.04, 110], [-74.47, 45.19, 100], [-74.36, 45.21],
  ],
  QEW: [
    [-79.55, 43.62, 100], [-79.60, 43.56, 100], [-79.66, 43.50, 110], [-79.83, 43.35, 100],
    [-79.79, 43.30, 100], [-79.71, 43.235, 110], [-79.23, 43.18, 110], [-79.12, 43.14, 100],
    [-79.12, 43.05, 110], [-78.95, 42.92, 100], [-78.90, 42.90],
  ],
  '400': [
    [-79.50, 43.72, 100], [-79.51, 43.73, 110], [-79.54, 43.95, 110], [-79.69, 44.38, 110],
    [-79.8, 44.75, 110], [-80.03, 45.35, 110], [-80.08, 45.45],
  ],
  '402': [[-82.37, 42.98, 110], [-81.35, 42.87]],
  '403': [
    [-80.72, 43.12, 110], [-80.30, 43.17, 100], [-80.18, 43.17, 110], [-80.02, 43.22, 100],
    [-79.90, 43.27, 100], [-79.83, 43.35],
  ],
  '403b': [[-79.65, 43.63, 110], [-79.66, 43.50]],
  '404': [[-79.33, 43.77, 110], [-79.39, 44.13, 100], [-79.40, 44.18]],
  '406': [[-79.27, 43.17, 100], [-79.255, 43.13, 110], [-79.245, 43.03, 100], [-79.24, 43.01]],
  '407': [
    [-79.83, 43.35, 100], [-79.80, 43.55, 100], [-79.70, 43.70, 100], [-79.50, 43.79, 100],
    [-79.33, 43.85, 100], [-79.09, 43.92, 110], [-78.62, 44.02],
  ],
  '412': [[-78.97, 43.87, 110], [-78.98, 43.95]],
  '418': [[-78.74, 43.92, 110], [-78.75, 44.0]],
  '115': [[-78.61, 43.97, 110], [-78.37, 44.28]],
  '416': [[-75.50, 44.73, 110], [-75.65, 45.0, 110], [-75.76, 45.29, 100], [-75.79, 45.34]],
  '417': [
    [-74.42, 45.54, 110], [-74.75, 45.57, 110], [-75.1, 45.47, 110], [-75.56, 45.42, 100],
    [-75.84, 45.33, 110], [-76.1, 45.36, 110], [-76.36, 45.42],
  ],
  '7': [[-75.94, 45.28, 110], [-76.11, 45.14]],
  '11': [[-79.34, 45.57, 110], [-79.36, 45.80]],
  '69': [[-80.6, 45.98, 110], [-80.86, 46.38]],
  '410': [[-79.65, 43.63, 100], [-79.79, 43.75]],
  '427': [[-79.55, 43.62, 100], [-79.65, 43.82]],
};

// ---------------------------------------------------------------- STYLE
const C = {
  bg: '#020504', ink: '#f7fff9', muted: '#b9cfc2', soft: '#7f9488',
  green: '#39f285', amber: '#ffb936', water: '#0a1a22', waterText: '#4f7b86', casing: '#020504',
};
const FONT = 'system-ui, Arial, sans-serif';
const DISCLAIMER = 'Simplified, not to scale. Checked December 2, 2026. The posted sign always wins.';
const colour = (limit) => (limit >= 110 ? C.green : C.amber);

// ---------------------------------------------------------------- HELPERS
const COS = Math.cos((44 * Math.PI) / 180);
const f = (n) => Math.round(n * 10) / 10;

// A panel maps lon/lat into a pixel rectangle with one uniform scale. align: 'l' | 'r' | 'c'.
function makePanel({ x, y, w, h, lon, lat, align = 'c' }) {
  const ux = (lon[1] - lon[0]) * COS, uy = lat[1] - lat[0];
  const s = Math.min(w / ux, h / uy);
  const ox = align === 'r' ? x + w - ux * s : align === 'l' ? x : x + (w - ux * s) / 2;
  const oy = y + (h - uy * s) / 2;
  return { s, w: ux * s, h: uy * s, ox, oy,
    p: ([lo, la]) => [ox + (lo - lon[0]) * COS * s, oy + (lat[1] - la) * s] };
}

// Smooth the points with a Catmull-Rom spline; keep the limit of each leg. Returns runs.
function runs(pts, P) {
  const q = pts.map((a) => P.p(a));
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = q[Math.max(i - 1, 0)], p1 = q[i], p2 = q[i + 1], p3 = q[Math.min(i + 2, q.length - 1)];
    const n = 10, leg = [];
    for (let k = (i === 0 ? 0 : 1); k <= n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      leg.push([0, 1].map((c) => 0.5 * ((2 * p1[c]) + (-p0[c] + p2[c]) * t +
        (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)));
    }
    const lim = pts[i][2] >= 110 ? 110 : 100;
    const last = out[out.length - 1];
    if (last && last.lim === lim) last.pts.push(...leg);
    else out.push({ lim, pts: [...(last ? [last.pts[last.pts.length - 1]] : []), ...leg] });
  }
  return out;
}

const path = (pts) => 'M' + pts.map((p) => `${f(p[0])} ${f(p[1])}`).join('L');

// Draw one highway: dark casing under, then colour. Amber also gets dashes.
function drawHighway(id, P, wd) {
  let s = '';
  const rs = runs(HIGHWAYS[id], P);
  for (const r of rs) s += `<path d="${path(r.pts)}" fill="none" stroke="${C.casing}" stroke-width="${f(wd + 5)}" stroke-linejoin="round"/>`;
  for (const r of rs) {
    const dash = r.lim < 110 ? ` stroke-dasharray="${f(wd * 1.6)} ${f(wd * 0.9)}"` : '';
    s += `<path d="${path(r.pts)}" fill="none" stroke="${colour(r.lim)}" stroke-width="${wd}"${dash} stroke-linejoin="round"/>`;
  }
  return s;
}

const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
function text(x, y, t, size, { fill = C.ink, anchor = 'start', weight = 400, halo = true, style = '' } = {}) {
  const h = halo ? ` stroke="${C.bg}" stroke-width="${f(size * 0.28)}" stroke-linejoin="round" paint-order="stroke"` : '';
  return `<text x="${f(x)}" y="${f(y)}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${style}${h}>${esc(t)}</text>`;
}
function cities(list, P, size, dot) {
  let s = '';
  for (const c of list) {
    const [x, y] = P.p([c.lon, c.lat]);
    s += `<circle cx="${f(x)}" cy="${f(y)}" r="${dot}" fill="${C.ink}" stroke="${C.bg}" stroke-width="3"/>`;
    s += text(x + (c.dx ?? 0), y + (c.dy ?? 0), c.n, size, { anchor: c.a ?? 'middle', weight: 600 });
  }
  return s;
}
// Highway shield: dark rounded box, border in the road's colour, number in white.
function shield(P, lon, lat, num, size, col, dx = 0, dy = 0) {
  const [x0, y0] = P.p([lon, lat]);
  const x = x0 + dx, y = y0 + dy;
  const w = size * (0.62 * num.length + 0.9), h = size * 1.35;
  return `<rect x="${f(x - w / 2)}" y="${f(y - h / 2)}" width="${f(w)}" height="${f(h)}" rx="${f(h * 0.3)}" fill="${C.bg}" stroke="${col}" stroke-width="${f(size * 0.13)}"/>` +
    `<text x="${f(x)}" y="${f(y + size * 0.36)}" font-size="${size}" font-weight="700" fill="${C.ink}" text-anchor="middle">${num}</text>`;
}
function legend(x, y, size, rowGap, lenW) {
  const rows = [[110, '110 km/h'], [100, '100 km/h or lower']];
  let s = '';
  rows.forEach(([lim, label], i) => {
    const yy = y + i * rowGap;
    const dash = lim < 110 ? ` stroke-dasharray="${f(size * 0.55)} ${f(size * 0.3)}"` : '';
    s += `<line x1="${x}" y1="${yy}" x2="${x + lenW}" y2="${yy}" stroke="${colour(lim)}" stroke-width="${f(size * 0.36)}"${dash}/>`;
    s += text(x + lenW + size * 0.5, yy + size * 0.35, label, size, { halo: false });
  });
  return s;
}
function water(label, x, y, size, rot = 0) {
  return `<text x="${f(x)}" y="${f(y)}" font-size="${size}" font-style="italic" fill="${C.waterText}" text-anchor="middle" opacity="0.8"${rot ? ` transform="rotate(${rot} ${f(x)} ${f(y)})"` : ''}>${label}</text>`;
}
function frame(w, h, title, desc, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" font-family="${FONT}" role="img" aria-labelledby="t d">\n` +
    `<title id="t">${esc(title)}</title><desc id="d">${esc(desc)}</desc>\n<rect width="${w}" height="${h}" fill="${C.bg}"/>\n${body}\n</svg>\n`;
}

// ---------------------------------------------------------------- MAP A: Highway 401
function map401() {
  const W = 1200, H = 630;
  const P = makePanel({ x: 46, y: 70, w: 1110, h: 500, lon: [-83.1, -74.3], lat: [42.2, 45.25], align: 'l' });
  const CITY = [
    { n: 'Windsor', lon: -83.07, lat: 42.25, dx: -2, dy: -46, a: 'start' },
    { n: 'Chatham', lon: -82.2, lat: 42.35, dy: 48 },
    { n: 'London', lon: -81.25, lat: 42.91, dx: -18, dy: -22, a: 'end' },
    { n: 'Kitchener-Cambridge', lon: -80.32, lat: 43.40, dx: -20, dy: -22, a: 'end' },
    { n: 'Mississauga', lon: -79.65, lat: 43.63, dx: -14, dy: -24, a: 'end' },
    { n: 'Toronto', lon: -79.38, lat: 43.65, dx: 6, dy: 46, a: 'start' },
    { n: 'Oshawa', lon: -78.85, lat: 43.89, dx: 0, dy: -24 },
    { n: 'Belleville', lon: -77.38, lat: 44.19, dy: 48 },
    { n: 'Kingston', lon: -76.5, lat: 44.27, dx: 10, dy: -24, a: 'end' },
    { n: 'Brockville', lon: -75.70, lat: 44.60, dx: 8, dy: 42, a: 'start' },
    { n: 'Cornwall', lon: -74.73, lat: 45.04, dx: -12, dy: -18, a: 'end' },
  ];
  let b = '';
  b += water('Lake Erie', 400, 590, 30);
  b += water('Lake Ontario', 905, 300, 30);
  b += drawHighway('401', P, 12);
  b += cities(CITY, P, 30, 7);
  // Highway shield and "Quebec" end note
  b += shield(P, -80.72, 43.11, '401', 26, C.green, 0, 0);
  const [qx, qy] = P.p([-74.36, 45.21]);
  b += text(qx - 4, qy - 22, 'To Quebec', 30, { anchor: 'end', fill: C.muted });

  // Title and legend (empty upper-left area)
  b += text(46, 58, 'Highway 401 speed limits', 44, { weight: 700, halo: false });
  b += legend(52, 108, 30, 44, 70);
  // Inset: central Toronto, enlarged
  const ix = 640, iy = 330, iw = 520, ih = 200;
  b += `<rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" rx="14" fill="#07100d" stroke="${C.amber}" stroke-opacity="0.55" stroke-width="2"/>`;
  b += text(ix + iw / 2, iy + 44, '100 in central Toronto,', 30, { anchor: 'middle', fill: C.amber, weight: 700, halo: false });
  b += text(ix + iw / 2, iy + 80, 'Hwy 427 to Hwy 404', 30, { anchor: 'middle', fill: C.amber, weight: 700, halo: false });
  const by = iy + 118, bx0 = ix + 40, bx1 = ix + iw - 40, a0 = ix + 150, a1 = ix + iw - 150;
  b += `<line x1="${bx0}" y1="${by}" x2="${a0}" y2="${by}" stroke="${C.green}" stroke-width="16"/>`;
  b += `<line x1="${a1}" y1="${by}" x2="${bx1}" y2="${by}" stroke="${C.green}" stroke-width="16"/>`;
  b += `<line x1="${a0}" y1="${by}" x2="${a1}" y2="${by}" stroke="${C.amber}" stroke-width="16" stroke-dasharray="26 14"/>`;
  for (const [x, l] of [[a0, 'Hwy 427'], [a1, 'Hwy 404']]) {
    b += `<line x1="${x}" y1="${by - 14}" x2="${x}" y2="${by + 14}" stroke="${C.ink}" stroke-width="4"/>`;
    b += text(x, by + 46, l, 30, { anchor: 'middle', halo: false });
  }
  b += text(bx0, by + 46, '', 30);
  // Leader line from the real spot on the map to the inset
  const [tx, ty] = P.p([-79.45, 43.75]);
  b += `<path d="M${f(tx)} ${f(ty)}L${f(ix)} ${f(iy + 30)}" stroke="${C.amber}" stroke-opacity="0.6" stroke-width="2" fill="none" stroke-dasharray="6 6"/>`;
  b += `<circle cx="${f(tx)}" cy="${f(ty)}" r="22" fill="none" stroke="${C.amber}" stroke-width="3"/>`;
  // Footer
  b += text(W - 40, 578, 'Simplified, not to scale. Checked December 2, 2026.', 26, { anchor: 'end', fill: C.muted, halo: false });
  b += text(W - 40, 610, 'The posted sign always wins.  speedguard.net', 26, { anchor: 'end', fill: C.muted, halo: false });
  return frame(W, H, 'Highway 401 speed limit map',
    'Simplified map of Highway 401 in Ontario from Windsor to Quebec. 110 km/h along most of the highway, 100 km/h or lower at the Windsor end, in central Toronto between Highway 427 and Highway 404, and in the last few kilometres before Quebec. Checked December 2, 2026. The posted sign always wins.', b);
}

// ---------------------------------------------------------------- MAP B: Ontario 110 km/h highways
// cities: dx/dy move the label from its dot; a = text anchor. shields: [number, lon, lat, colour, dx, dy].
const TOP = {
  lon: [-83.15, -74.2], lat: [42.1, 46.5],
  hwy: ['402', '401', 'QEW', '400', '403', '404', '407', '115', '416', '417', '7', '11', '69', '410', '427', '406', '412', '418', '403b'],
  cities: [
    { n: 'Windsor', lon: -83.04, lat: 42.28, dx: 6, dy: 34, a: 'start' },
    { n: 'Sarnia', lon: -82.4, lat: 42.97, dx: -14, dy: 8, a: 'end' },
    { n: 'London', lon: -81.25, lat: 42.98, dx: 22, dy: 34, a: 'start' },
    { n: 'Toronto', lon: -79.38, lat: 43.65, dx: 16, dy: 36, a: 'start' },
    { n: 'Barrie', lon: -79.69, lat: 44.38, dx: -14, dy: 8, a: 'end' },
    { n: 'Sudbury', lon: -80.99, lat: 46.49, dx: 14, dy: 8, a: 'start' },
    { n: 'Kingston', lon: -76.5, lat: 44.23, dx: 0, dy: 34 },
    { n: 'Ottawa', lon: -75.70, lat: 45.42, dx: -14, dy: -26, a: 'middle' },
    { n: 'Cornwall', lon: -74.73, lat: 45.04, dx: 54, dy: 42, a: 'end' },
  ],
  shields: [
    ['402', -82.0, 42.92, 'green', 0, -24], ['401', -82.2, 42.35, 'green', 0, -26],
    ['400', -79.75, 44.6, 'green', 0, 0], ['69', -80.75, 46.2, 'green', -26, 0],
    ['11', -79.35, 45.68, 'green', -24, 0], ['417', -74.9, 45.57, 'green', 0, -24],
    ['416', -75.58, 44.9, 'green', -26, 0], ['7', -76.03, 45.21, 'green', -22, 0],
  ],
};
const BOT = {
  lon: [-80.8, -78.3], lat: [42.85, 44.25],
  hwy: ['401', 'QEW', '403', '403b', '404', '406', '407', '412', '418', '115', '410', '427', '400'],
  cities: [
    { n: 'Brantford', lon: -80.26, lat: 43.14, dx: 0, dy: 48 },
    { n: 'Hamilton', lon: -79.87, lat: 43.255, dx: 0, dy: 64 },
    { n: 'Burlington', lon: -79.80, lat: 43.33, dx: 30, dy: -18, a: 'start' },
    { n: 'Mississauga', lon: -79.64, lat: 43.59, dx: 70, dy: 34, a: 'start' },
    { n: 'Toronto', lon: -79.38, lat: 43.65, dx: 18, dy: 12, a: 'start' },
    { n: 'St. Catharines', lon: -79.23, lat: 43.18, dx: 14, dy: -26, a: 'start' },
    { n: 'Niagara Falls', lon: -79.08, lat: 43.09, dx: 24, dy: 12, a: 'start' },
    { n: 'Welland', lon: -79.25, lat: 42.99, dx: -18, dy: 12, a: 'end' },
    { n: 'Fort Erie', lon: -78.88, lat: 42.89, dx: 20, dy: 8, a: 'start' },
    { n: 'Oshawa', lon: -78.85, lat: 43.89, dx: 20, dy: 38, a: 'start' },
  ],
  shields: [
    ['401', -80.5, 43.27, 'green', 0, -38], ['403', -80.62, 43.13, 'green', 0, 38],
    ['QEW', -79.5, 43.21, 'green', 0, 38], ['406', -79.255, 43.06, 'green', -50, 0],
    ['400', -79.58, 44.1, 'green', 0, 0], ['404', -79.40, 44.12, 'green', 52, 0],
    ['407', -79.2, 43.886, 'amber', 0, -36], ['410', -79.79, 43.75, 'amber', -52, 0],
    ['427', -79.65, 43.82, 'amber', 0, -34], ['412', -78.975, 43.95, 'green', 0, -36],
    ['418', -78.745, 44.0, 'green', 0, -36], ['115', -78.45, 44.15, 'green', 52, 0],
  ],
};

// Highways in a clipped group (so lines stop at the panel edge); labels and shields on top.
function drawPanel(def, P, w, sz, id, clip, shSz = sz * 0.78, dot = sz * 0.24) {
  let b = `<clipPath id="${id}"><rect x="${f(clip[0])}" y="${f(clip[1])}" width="${f(clip[2])}" height="${f(clip[3])}"/></clipPath><g clip-path="url(#${id})">`;
  for (const hw of def.hwy) b += drawHighway(hw, P, w);
  b += '</g>' + cities(def.cities, P, sz, dot);
  for (const [n, lo, la, c, dx, dy] of def.shields) b += shield(P, lo, la, n, shSz, c === 'amber' ? C.amber : C.green, dx, dy);
  return b;
}

function mapOntario({ w = 1200, h = 1560, preview = false } = {}) {
  let b = '';
  const T = preview ? { x: 20, y: 66, w: 1160, h: 500 } : { x: 30, y: 90, w: 1140, h: 520 };
  const TP = makePanel({ ...T, lon: TOP.lon, lat: TOP.lat, align: 'r' });
  const tSize = preview ? 24 : 26, tw = preview ? 8 : 6;
  const at = (P, lo, la) => P.p([lo, la]);
  b += water('Lake Huron', at(TP, -82.1, 44.6)[0], at(TP, -82.1, 44.6)[1], preview ? 26 : 28);
  b += water('Lake Erie', at(TP, -80.6, 42.3)[0], at(TP, -80.6, 42.3)[1], preview ? 22 : 24);
  b += water('Lake Ontario', at(TP, -77.1, 43.5)[0], at(TP, -77.1, 43.5)[1], preview ? 24 : 26);
  b += drawPanel(TOP, TP, tw, tSize, 'cT', [TP.ox - 10, T.y, TP.w + 20, T.h]);
  if (!preview) {
    // Box on the top map showing where the enlarged panel is
    const [a, c] = [at(TP, BOT.lon[0], BOT.lat[1]), at(TP, BOT.lon[1], BOT.lat[0])];
    b += `<rect x="${f(a[0])}" y="${f(a[1])}" width="${f(c[0] - a[0])}" height="${f(c[1] - a[1])}" fill="none" stroke="${C.ink}" stroke-opacity="0.6" stroke-width="2" stroke-dasharray="7 5"/>`;
    b += text(a[0] - 8, a[1] + 8, 'Enlarged below', 22, { anchor: 'end', fill: C.muted });
  }
  // Title + legend
  b += text(36, preview ? 48 : 62, '110 km/h highways in Ontario', preview ? 44 : 46, { weight: 700, halo: false });
  const ls = preview ? 26 : 28;
  b += legend(44, preview ? 108 : 138, ls, 40, 64);
  b += text(36, preview ? 210 : 246, '407 ETR: 100', ls, { fill: C.amber, weight: 700, halo: false });
  b += text(36, preview ? 238 : 276, 'toll road, 100 all the way', ls - 4, { fill: C.muted, halo: false });
  if (!preview) {
    const B = { x: 30, y: 684, w: 1140, h: 830 };
    const BP = makePanel({ ...B, lon: BOT.lon, lat: BOT.lat, align: 'l' });
    b += `<line x1="30" y1="640" x2="1170" y2="640" stroke="${C.green}" stroke-opacity="0.35" stroke-width="2"/>`;
    b += text(36, 670, 'Toronto, Hamilton and Niagara, enlarged', 36, { weight: 700, halo: false });
    b += water('Lake Ontario', at(BP, -78.6, 43.4)[0], at(BP, -78.6, 43.4)[1], 34) + water('Lake Erie', at(BP, -80.0, 42.95)[0], at(BP, -80.0, 42.95)[1], 34);
    b += drawPanel(BOT, BP, 12, 32, 'cB', [BP.ox, B.y, BP.w, B.h], 30, 8);
    const [lx, ly] = at(BP, -79.80, 43.60);
    b += `<path d="M240 ${f(ly)}L${f(lx)} ${f(ly)}" stroke="${C.amber}" stroke-width="2" fill="none"/>`;
    b += text(36, ly + 11, '407 ETR: 100', 32, { fill: C.amber, weight: 700, anchor: 'start' });
    const [mx, my] = at(BP, -79.42, 43.755);
    b += `<path d="M${f(mx + 70)} ${f(my + 16)}L${f(mx)} ${f(my)}" stroke="${C.amber}" stroke-width="2" fill="none"/>`;
    b += text(mx + 76, my + 28, '401: 100 in central Toronto', 32, { fill: C.amber, weight: 700, anchor: 'start' });
  }
  // Footer
  const fy = preview ? 604 : 1546;
  b += text(36, fy, DISCLAIMER, preview ? 22 : 24, { fill: C.muted, halo: false });
  b += text(w - 36, fy, 'speedguard.net', preview ? 22 : 24, { fill: C.muted, anchor: 'end', halo: false });
  return frame(w, h, 'Ontario 110 km/h highways map',
    'Simplified map of Ontario highways posted at 110 km/h, in green, and sections that stay at 100 km/h or lower, in amber dashes: the 407 ETR toll road, Highways 410 and 427, central Toronto on the 401, parts of the QEW and 403, and central Ottawa on the 417. Checked December 2, 2026. The posted sign always wins.', b);
}

// ---------------------------------------------------------------- WRITE
mkdirSync(join(ROOT, 'maps'), { recursive: true });
writeFileSync(join(ROOT, 'maps', 'highway-401-speed-limit-map.svg'), map401());
writeFileSync(join(ROOT, 'maps', 'ontario-110-km-h-highways-map.svg'), mapOntario());
if (process.argv[2]) {
  mkdirSync(process.argv[2], { recursive: true });
  writeFileSync(join(process.argv[2], 'ontario-preview.svg'), mapOntario({ h: 630, preview: true }));
}
console.log('maps written');
