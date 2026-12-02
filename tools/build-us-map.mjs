// Builds the US "highest speed limit by state" tile-grid map as a plain SVG. No dependencies.
//   node tools/build-us-map.mjs            -> writes maps/us-speed-limits-by-state-map.svg
//   node tools/build-us-map.mjs <dir>      -> also writes the 1200x630 link-preview SVG to <dir>
//                                             (rendered to PNG separately, like the other maps)
// Data: IIHS, "Maximum posted speed limits", page dated December 2026, read December 2, 2026.
// STATES: [code, top value in mph, 1 = the top value is only on specified segments (asterisk), column, row].
// Top value = highest rural interstate limit for cars, or the highest posted on specified segments where the
// IIHS row says so (Texas 85, Idaho/Oklahoma/Utah/Wyoming 80, ...). DC has no rural interstate: its urban interstate limit (55).
// Truck-only limits are ignored. The table below was generated from the IIHS data file and is checked
// against it by a separate script. To change a limit, edit the number in STATES.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const STATES = [
  ['AL', 70, 0, 6, 5], ['AK', 65, 0, 0, 0], ['AZ', 75, 0, 1, 5], ['AR', 75, 0, 5, 4], ['CA', 70, 0, 0, 4], ['CO', 75, 0, 2, 4],
  ['CT', 65, 0, 10, 3], ['DE', 65, 0, 9, 4], ['DC', 55, 0, 8, 4], ['FL', 70, 0, 6, 7], ['GA', 70, 0, 6, 6], ['HI', 60, 0, 0, 7],
  ['ID', 80, 1, 1, 2], ['IL', 70, 0, 5, 2], ['IN', 70, 0, 6, 2], ['IA', 70, 0, 4, 3], ['KS', 75, 0, 4, 4], ['KY', 70, 1, 6, 3],
  ['LA', 75, 0, 5, 6], ['ME', 75, 0, 11, 0], ['MD', 70, 0, 8, 3], ['MA', 65, 0, 11, 2], ['MI', 75, 1, 7, 1], ['MN', 70, 0, 4, 2],
  ['MS', 70, 0, 5, 5], ['MO', 75, 0, 5, 3], ['MT', 80, 0, 2, 2], ['NE', 75, 0, 3, 4], ['NV', 80, 0, 1, 3], ['NH', 70, 1, 11, 1],
  ['NJ', 65, 0, 9, 3], ['NM', 75, 0, 2, 5], ['NY', 65, 0, 9, 2], ['NC', 70, 0, 7, 5], ['ND', 80, 0, 3, 2], ['OH', 70, 0, 7, 2],
  ['OK', 80, 1, 4, 5], ['OR', 70, 1, 0, 3], ['PA', 70, 0, 8, 2], ['RI', 65, 0, 11, 3], ['SC', 70, 0, 7, 6], ['SD', 80, 0, 3, 3],
  ['TN', 70, 0, 6, 4], ['TX', 85, 1, 4, 6], ['UT', 80, 1, 1, 4], ['VT', 65, 0, 10, 1], ['VA', 70, 0, 7, 4], ['WA', 75, 1, 0, 2],
  ['WV', 70, 0, 7, 3], ['WI', 70, 0, 5, 1], ['WY', 80, 1, 2, 3],
];

// Five steps, light on dark. Low = deep indigo, high = bright yellow (lightness rises with the limit, so it also
// reads for colour-blind viewers; the number is printed on every tile too).
const BANDS = [
  { label: '55–60', test: (v) => v <= 60, fill: '#4a3fb0' },
  { label: '65', test: (v) => v === 65, fill: '#2478b8' },
  { label: '70', test: (v) => v === 70, fill: '#1fa58f' },
  { label: '75', test: (v) => v === 75, fill: '#9bd84c' },
  { label: '80–85', test: (v) => v >= 80, fill: '#ffd23f' },
];
const band = (v) => BANDS.find((b) => b.test(v));

const C = { bg: '#020504', ink: '#f7fff9', muted: '#b9cfc2', dark: '#04110a' };
const FONT = 'system-ui, Arial, sans-serif';
const f = (n) => Math.round(n * 10) / 10;
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

// text colour per tile: whichever of white / near-black has the better contrast
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const textOn = (fill) => (contrast(fill, C.dark) >= contrast(fill, '#ffffff') ? C.dark : '#ffffff');

function text(x, y, t, size, { fill = C.ink, anchor = 'start', weight = 400 } = {}) {
  return `<text x="${f(x)}" y="${f(y)}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${esc(t)}</text>`;
}

// One tile: rounded square, code on top, value below (asterisk after the value).
function tile([code, v, star, col, row], x0, y0, pitch, tileSz, codeSz, valSz) {
  const x = x0 + col * pitch, y = y0 + row * pitch, b = band(v), tc = textOn(b.fill);
  const cx = x + tileSz / 2;
  let s = `<rect x="${f(x)}" y="${f(y)}" width="${tileSz}" height="${tileSz}" rx="${f(tileSz * 0.16)}" fill="${b.fill}" data-state="${code}" data-limit="${v}${star ? '*' : ''}"/>`;
  s += text(cx, y + tileSz * 0.34, code, codeSz, { fill: tc, anchor: 'middle', weight: 700 });
  s += `<text x="${f(cx)}" y="${f(y + tileSz * 0.8)}" font-size="${valSz}" font-weight="800" fill="${tc}" text-anchor="middle">${v}${star ? `<tspan font-size="${f(valSz * 0.8)}" dy="-${f(valSz * 0.12)}">*</tspan>` : ''}</text>`;
  return s;
}

function legendRow(x, y, size, gapX, sw) {
  let s = '';
  BANDS.forEach((b, i) => {
    const xx = x + i * gapX;
    s += `<rect x="${f(xx)}" y="${f(y - sw * 0.8)}" width="${sw}" height="${sw}" rx="6" fill="${b.fill}"/>`;
    s += text(xx + sw + 10, y, b.label, size, { weight: 600 });
  });
  return s;
}

function frame(w, h, body) {
  const title = 'Highest speed limit by state (mph)';
  const desc = 'Tile map of the 50 states and DC. Each tile shows the highest rural interstate limit in mph, or the highest posted on specified segments where marked with an asterisk. Texas 85; Idaho, Montana, Nevada, North Dakota, Oklahoma, South Dakota, Utah and Wyoming 80; 70 or 75 in most other states. Maximum posted limits, source IIHS, December 2026. The posted sign always wins.';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" font-family="${FONT}" role="img" aria-labelledby="t d">\n` +
    `<title id="t">${esc(title)}</title><desc id="d">${esc(desc)}</desc>\n<rect width="${w}" height="${h}" fill="${C.bg}"/>\n${body}\n</svg>\n`;
}

// Full map, 1200 x 990: title in the empty top row, grid, legend row, footer.
function mapFull() {
  const W = 1200, H = 1030, pitch = 90, ts = 84, x0 = 60, y0 = 80;
  let b = text(x0 + pitch, 52, 'Highest speed limit by state (mph)', 44, { weight: 700 });
  for (const s of STATES) b += tile(s, x0, y0, pitch, ts, 22, 32);
  const ly = y0 + 8 * pitch + 24; // the grid ends at y0 + 8 * pitch
  b += text(x0, ly + 22, 'Rural interstate (mph):', 22, { fill: C.muted });
  b += legendRow(x0 + 290, ly + 22, 24, 150, 30);
  b += text(x0, ly + 70, '* Top value is posted only on some road segments (Texas: 85 on SH 130).', 22, { fill: C.muted });
  b += text(x0, ly + 100, 'DC has no rural interstate: its urban interstate limit is shown.', 22, { fill: C.muted });
  b += text(x0, ly + 150, 'Maximum posted limits. Source: IIHS, December 2026.', 22, { fill: C.muted });
  b += text(x0, ly + 180, 'The posted sign always wins. speedguard.net', 22, { fill: C.muted });
  return frame(W, H, b);
}

// Link preview, 1200 x 630: grid on the left, title, legend and footer on the right.
function mapPreview() {
  const W = 1200, H = 630, pitch = 62, ts = 58, x0 = 24, y0 = 30;
  let b = '';
  for (const s of STATES) b += tile(s, x0, y0, pitch, ts, 17, 24);
  const rx = x0 + 12 * pitch + 30; // right column
  b += text(rx, 62, 'Highest speed', 38, { weight: 700 });
  b += text(rx, 106, 'limit by state (mph)', 38, { weight: 700 });
  BANDS.forEach((bd, i) => {
    const y = 160 + i * 44;
    b += `<rect x="${rx}" y="${y - 24}" width="34" height="34" rx="7" fill="${bd.fill}"/>`;
    b += text(rx + 48, y + 3, bd.label + ' mph', 26, { weight: 600 });
  });
  b += text(rx, 400, '* top value on some', 21, { fill: C.muted });
  b += text(rx, 428, '  road segments only', 21, { fill: C.muted });
  b += text(rx, 500, 'Maximum posted limits.', 21, { fill: C.muted });
  b += text(rx, 528, 'Source: IIHS, December 2026.', 21, { fill: C.muted });
  b += text(rx, 556, 'The posted sign always wins.', 21, { fill: C.muted });
  b += text(rx, 596, 'speedguard.net', 26, { weight: 700 });
  return frame(W, H, b);
}

mkdirSync(join(ROOT, 'maps'), { recursive: true });
writeFileSync(join(ROOT, 'maps', 'us-speed-limits-by-state-map.svg'), mapFull());
if (process.argv[2]) {
  mkdirSync(process.argv[2], { recursive: true });
  writeFileSync(join(process.argv[2], 'us-preview.svg'), mapPreview());
}
console.log('us map written');
