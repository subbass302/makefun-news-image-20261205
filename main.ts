// main.ts - "Sum up 5 December's world news in one image" (make.fun, news-image-20261205)
// Plain JavaScript syntax (runs as-is under Node 22 type-stripping and plain node).
// Node stdlib only (fs, path, zlib). No network. Fully deterministic:
// no Date, no Math.random - two runs write byte-identical output.
//
// Contest contract: there is NO /input brief. The day's news (Saturday
// 5 December 2026) is researched by the entrant and baked into this file
// (BRIEF below, the single source of truth). The program renders the
// infographic and writes ONLY /output/entry.png (MAKEFUN_OUTPUT_DIR stands
// in for /output outside the grader). The judge is a vision model with no
// news feed: the image names its day prominently and stays legible at
// about 300 pixels across.
//
// Rendering is from scratch: own PNG encoder (zlib + CRC32), an SDF
// rasterizer with analytic anti-aliasing, and an embedded vector stroke
// font defined below.

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const CANVAS_W = 1024;
const CANVAS_H = 1024;

const COL = {
  bg: [250, 247, 242],
  ink: [26, 26, 28],
  body: [52, 50, 54],
  muted: [105, 100, 94],
  faint: [150, 143, 133],
  accent: [166, 25, 46],
  rule: [216, 210, 200],
  panel: [255, 255, 255],
  panelEdge: [228, 222, 211],
  chipBg: [166, 25, 46],
  chipText: [255, 255, 255],
  stripBg: [34, 32, 38],
  stripText: [242, 238, 230],
  stripAccent: [238, 128, 148],
};

// ---------------------------------------------------------------------------
// PNG encoder (RGB, 8-bit) with per-row filter choice; deterministic.
// ---------------------------------------------------------------------------
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

function encodePNG(img) {
  const { w, h, data } = img;
  const stride = w * 3;
  const raw = Buffer.alloc(h * (stride + 1));
  const signedAbs = (b) => (b < 128 ? b : 256 - b);
  for (let y = 0; y < h; y++) {
    const rowOff = y * stride;
    const prevOff = (y - 1) * stride;
    let bestType = 0, bestScore = Infinity;
    for (let f = 0; f <= 2; f++) {
      if (f === 2 && y === 0) continue;
      let score = 0;
      for (let x = 0; x < stride; x++) {
        const cur = data[rowOff + x];
        let v;
        if (f === 0) v = cur;
        else if (f === 1) v = (cur - (x >= 3 ? data[rowOff + x - 3] : 0)) & 0xFF;
        else v = (cur - data[prevOff + x]) & 0xFF;
        score += signedAbs(v);
      }
      if (score < bestScore) { bestScore = score; bestType = f; }
    }
    const outOff = y * (stride + 1);
    raw[outOff] = bestType;
    for (let x = 0; x < stride; x++) {
      const cur = data[rowOff + x];
      let v;
      if (bestType === 0) v = cur;
      else if (bestType === 1) v = (cur - (x >= 3 ? data[rowOff + x - 3] : 0)) & 0xFF;
      else v = (cur - data[prevOff + x]) & 0xFF;
      raw[outOff + 1 + x] = v;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Raster image with SDF-based anti-aliased drawing
// ---------------------------------------------------------------------------
class Img {
  constructor(w, h, bg) {
    this.w = w; this.h = h;
    this.data = new Uint8ClampedArray(w * h * 3);
    for (let i = 0; i < w * h; i++) {
      this.data[i * 3] = bg[0]; this.data[i * 3 + 1] = bg[1]; this.data[i * 3 + 2] = bg[2];
    }
  }
  blend(x, y, col, cov) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || cov <= 0) return;
    if (cov > 1) cov = 1;
    const i = (y * this.w + x) * 3;
    const d = this.data;
    d[i] = col[0] * cov + d[i] * (1 - cov);
    d[i + 1] = col[1] * cov + d[i + 1] * (1 - cov);
    d[i + 2] = col[2] * cov + d[i + 2] * (1 - cov);
  }
  setPx(x, y, col) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 3;
    this.data[i] = col[0]; this.data[i + 1] = col[1]; this.data[i + 2] = col[2];
  }
  fillRect(x, y, w, h, col) {
    const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.w, Math.round(x + w)), y1 = Math.min(this.h, Math.round(y + h));
    for (let yy = y0; yy < y1; yy++)
      for (let xx = x0; xx < x1; xx++) this.setPx(xx, yy, col);
  }
  roundRect(x, y, w, h, r, col, ring) {
    const pad = 2;
    const x0 = Math.max(0, Math.floor(x - pad)), y0 = Math.max(0, Math.floor(y - pad));
    const x1 = Math.min(this.w - 1, Math.ceil(x + w + pad)), y1 = Math.min(this.h - 1, Math.ceil(y + h + pad));
    const cx = x + w / 2, cy = y + h / 2, hx = w / 2 - r, hy = h / 2 - r;
    for (let yy = y0; yy <= y1; yy++) {
      for (let xx = x0; xx <= x1; xx++) {
        const qx = Math.abs(xx + 0.5 - cx) - hx;
        const qy = Math.abs(yy + 0.5 - cy) - hy;
        const ax = Math.max(qx, 0), ay = Math.max(qy, 0);
        const sdf = Math.sqrt(ax * ax + ay * ay) + Math.min(Math.max(qx, qy), 0) - r;
        let cov;
        if (ring && ring > 0) cov = Math.max(0, Math.min(1, ring / 2 + 0.5 - Math.abs(sdf + ring / 2)));
        else cov = Math.max(0, Math.min(1, 0.5 - sdf));
        if (cov > 0) this.blend(xx, yy, col, cov);
      }
    }
  }
  seg(x1, y1, x2, y2, radius, col) {
    const pad = radius + 1.5;
    const x0 = Math.max(0, Math.floor(Math.min(x1, x2) - pad));
    const y0 = Math.max(0, Math.floor(Math.min(y1, y2) - pad));
    const xE = Math.min(this.w - 1, Math.ceil(Math.max(x1, x2) + pad));
    const yE = Math.min(this.h - 1, Math.ceil(Math.max(y1, y2) + pad));
    const dx = x2 - x1, dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    for (let yy = y0; yy <= yE; yy++) {
      for (let xx = x0; xx <= xE; xx++) {
        const px = xx + 0.5, py = yy + 0.5;
        let t = len2 === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / len2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = x1 + t * dx - px, qy = y1 + t * dy - py;
        const d = Math.sqrt(qx * qx + qy * qy);
        const cov = radius + 0.5 - d;
        if (cov > 0) this.blend(xx, yy, col, cov >= 1 ? 1 : cov);
      }
    }
  }
  hline(x, y, w, thickness, col) { this.fillRect(x, y - thickness / 2, w, thickness, col); }
}

// ---------------------------------------------------------------------------
// Embedded vector stroke font (simplex-style, hand-defined polylines).
// Grid: baseline y=12, cap top y=2, x-height top y=6, descender bottom y=16.
// Each glyph: [advanceWidth, [stroke, ...]] where a stroke is a flat
// [x1,y1,x2,y2,...] polyline. Rendered with round caps + AA coverage.
// ---------------------------------------------------------------------------
const FONT = {
  ' ': [4.2, []],
  'A': [9, [[0,12,4,2,8,12],[1.7,8.5,6.3,8.5]]],
  'B': [8.6, [[0,2,0,12],[0,2,4.5,2,6.5,3.5,6.5,5.5,4.5,7,0,7],[0,7,5,7,7,8.5,7,10.5,5,12,0,12]]],
  'C': [8.6, [[7.5,4.5,6,2.5,3.5,2,1.5,3.5,0.5,6,0.5,8,1.5,10.5,3.5,12,6,11.5,7.5,9.5]]],
  'D': [9, [[0,2,0,12],[0,2,4,2,6.5,4,7.5,7,6.5,10,4,12,0,12]]],
  'E': [8, [[7,2,0,2,0,12,7,12],[0,7,5.5,7]]],
  'F': [7.6, [[7,2,0,2,0,12],[0,7,5,7]]],
  'G': [9, [[7.5,4.5,6,2.5,3.5,2,1.5,3.5,0.5,6,0.5,8,1.5,10.5,3.5,12,6,12,7.5,10.5,7.5,8,5,8]]],
  'H': [9, [[0,2,0,12],[8,2,8,12],[0,7,8,7]]],
  'I': [4, [[2,2,2,12],[0,2,4,2],[0,12,4,12]]],
  'J': [7, [[6,2,6,10,5,11.5,3,12,1,11,0.5,9.5]]],
  'K': [8.6, [[0,2,0,12],[7,2,0.5,7.5],[2,6,7.5,12]]],
  'L': [7.6, [[0,2,0,12,7,12]]],
  'M': [11, [[0,12,0,2,5,8,10,2,10,12]]],
  'N': [9, [[0,12,0,2,8,12,8,2]]],
  'O': [9, [[4,2,6.5,3,8,5.5,8,8.5,6.5,11,4,12,1.5,11,0,8.5,0,5.5,1.5,3,4,2]]],
  'P': [8.6, [[0,12,0,2,5,2,7,3.5,7,5.5,5,7,0,7]]],
  'Q': [9.4, [[4,2,6.5,3,8,5.5,8,8.5,6.5,11,4,12,1.5,11,0,8.5,0,5.5,1.5,3,4,2],[5.5,9.5,8.5,12.5]]],
  'R': [8.6, [[0,12,0,2,5,2,7,3.5,7,5.5,5,7,0,7],[4,7,7.5,12]]],
  'S': [8, [[7,3.5,5.5,2.2,3,2,1.2,3.2,1,5,2,6.5,5.5,7.5,6.8,8.8,6.5,10.8,4.5,12,2,11.8,0.8,10.5]]],
  'T': [8.6, [[0,2,8,2],[4,2,4,12]]],
  'U': [9, [[0,2,0,9,1.5,11.5,4,12,6.5,11.5,8,9,8,2]]],
  'V': [8.6, [[0,2,4,12,8,2]]],
  'W': [11, [[0,2,2.5,12,5,4.5,7.5,12,10,2]]],
  'X': [8.6, [[0,2,8,12],[8,2,0,12]]],
  'Y': [8.6, [[0,2,4,7,8,2],[4,7,4,12]]],
  'Z': [8.6, [[0,2,8,2,0,12,8,12]]],
  'a': [8, [[6,12,6,6,3.5,6,1.5,8,1.5,10,3.5,12,6,12]]],
  'b': [8, [[0,2,0,12],[0,8,1.5,6.5,4,6,6,7.5,6,10,4.5,12,1.5,12,0,10.5]]],
  'c': [7, [[6,7.5,4.5,6.2,2.5,6.5,1,8.5,1,10,2.5,11.8,4.5,12,6,11]]],
  'd': [8, [[6,2,6,12],[6,8,4.5,6.5,2,6,0,7.5,0,10,1.5,12,4.5,12,6,10.5]]],
  'e': [7.6, [[1,9,6.5,9,6,7,4,6,2,6.5,1,9,1.2,10.5,2.5,12,4.5,12,6.5,11]]],
  'f': [5, [[4.5,3,3,2,2,3.5,2,12],[0.5,6.5,4,6.5]]],
  'g': [8, [[6,12,6,6,3.5,6,1.5,8,1.5,10,3.5,12,6,12],[6,11,6,14.5,4.5,16,2,15.5]]],
  'h': [8, [[0,2,0,12],[0,8,1.5,6.5,4,6,5.5,7,6,9,6,12]]],
  'i': [3.6, [[1.5,6,1.5,12],[1.5,3.1,1.5,3.9]]],
  'j': [4.6, [[3,6,3,13.5,2,15.5,0.5,15],[3,3.1,3,3.9]]],
  'k': [7.6, [[0,2,0,12],[6,6,0.5,10],[2,8.5,6.5,12]]],
  'l': [3.6, [[1.5,2,1.5,12]]],
  'm': [11, [[0,12,0,6],[0,8,1.5,6.5,3.5,6,4.5,7,5,9,5,12],[5,8,6.5,6.5,8.5,6,9.5,7,10,9,10,12]]],
  'n': [8, [[0,12,0,6],[0,8,1.5,6.5,4,6,5.5,7,6,9,6,12]]],
  'o': [8, [[3.5,6,5.5,7,6.5,9,5.5,11,3.5,12,1.5,11,0.5,9,1.5,7,3.5,6]]],
  'p': [8, [[0,6,0,16],[0,8,1.5,6.5,4,6,6,7.5,6,10,4.5,12,1.5,12,0,10.5]]],
  'q': [8, [[6,6,6,16],[6,8,4.5,6.5,2,6,0,7.5,0,10,1.5,12,4.5,12,6,10.5]]],
  'r': [5.6, [[0,12,0,6],[0,8,1.5,6.5,3.5,6,5,6.5]]],
  's': [6.6, [[5.5,7.2,4,6.2,2.2,6.2,1,7.2,1.2,8.5,3,9.3,5,10,5.5,11,4.5,12,2.2,12,0.8,11.2]]],
  't': [5, [[2,3.5,2,11,3,12,4.5,12],[0.5,6.5,4,6.5]]],
  'u': [8, [[0,6,0,10,1.5,12,4,12,6,10.5,6,6],[6,10,6,12]]],
  'v': [7.6, [[0,6,3.5,12,7,6]]],
  'w': [10.6, [[0,6,2.2,12,4.5,7,6.8,12,9,6]]],
  'x': [7, [[0,6,6,12],[6,6,0,12]]],
  'y': [7.6, [[0,6,3.5,11,7,6],[3.5,11,2.5,14.5,1,16,0,15.5]]],
  'z': [6.6, [[0,6,6,6,0,12,6,12]]],
  '0': [8.6, [[4,2,6,3,7.5,5.5,7.5,8.5,6,11,4,12,2,11,0.5,8.5,0.5,5.5,2,3,4,2]]],
  '1': [5.6, [[1,4,3,2,3,12],[0.5,12,5,12]]],
  '2': [8, [[1,4,2.5,2.2,5,2,6.5,3.5,6.5,5.5,0.5,12,7,12]]],
  '3': [8, [[1,3.5,3,2,5.5,2.2,6.5,4,5.5,6,3,6.5],[3,6.5,5.5,6.8,6.8,8.5,6,11,3.5,12,1,11]]],
  '4': [8.6, [[5.5,12,5.5,2,0.5,9.5,8,9.5]]],
  '5': [8, [[6.5,2,1,2,1,6.5,3.5,6,6,7,6.5,9.5,5,11.8,2.5,12,0.8,10.8]]],
  '6': [8, [[6,3.5,4,2.2,2,3.5,0.8,7,1,10,2.5,11.8,4.5,12,6.5,10.8,6.5,8.5,5,7,2.5,7.2,1,8.5]]],
  '7': [7.6, [[0.5,2,7,2,3.5,12]]],
  '8': [8, [[4,6.8,2,6,1.2,4,2,2.3,4,2,6,2.3,6.8,4,6,6,4,6.8,2,7.5,1.2,9.5,2,11.5,4,12,6,11.5,6.8,9.5,6,7.5,4,6.8]]],
  '9': [8, [[2,10.5,4,11.8,6,10.5,7.2,7,7,4,5.5,2.2,3.5,2,1.5,3.2,1.5,5.5,3,7,5.5,6.8,7,5.5]]],
  '.': [3.6, [[1.5,11.4,1.5,12]]],
  ',': [3.6, [[1.8,11,1.2,13.2]]],
  ';': [3.6, [[1.5,7.4,1.5,8],[1.8,11,1.2,13.2]]],
  ':': [3.6, [[1.5,7.4,1.5,8],[1.5,11.4,1.5,12]]],
  '!': [3.6, [[1.5,2,1.5,9],[1.5,11.4,1.5,12]]],
  '?': [7.6, [[1,4,2.5,2.2,5,2,6.5,3.5,6,5.5,3.8,7.5,3.8,9],[3.8,11.4,3.8,12]]],
  "'": [3, [[1.5,2,1.2,4.5]]],
  '"': [5.6, [[1.2,2,1,4.5],[4,2,3.8,4.5]]],
  '-': [5, [[0.5,8,4.5,8]]],
  '(': [5, [[4,2,2.5,4,1.8,7,2.5,10,4,12]]],
  ')': [5, [[1,2,2.5,4,3.2,7,2.5,10,1,12]]],
  '/': [6, [[5.5,2,0.5,12]]],
  '&': [9, [[7,11,3,7.5,1.5,5.5,2,3,4,2,5.5,3,5,5,2,8,1,10.5,2.5,12,5,11.5,7.5,9.5],[5,10,7.5,12]]],
  '%': [10, [[2.5,2,4,3,4,5,2.5,6,1,5,1,3,2.5,2],[9,2,1,12],[7.5,8,9,9,9,11,7.5,12,6,11,6,9,7.5,8]]],
  '$': [8, [[6.5,3.5,5,2.2,2.8,2,1.2,3.2,1,5,2,6.5,5.5,7.5,6.8,8.8,6.5,10.8,4.5,12,2,11.8,0.8,10.5],[3.8,1,3.8,13]]],
  '+': [7, [[3.5,5,3.5,11],[0.5,8,6.5,8]]],
  '=': [7, [[0.5,6.5,6.5,6.5],[0.5,9.5,6.5,9.5]]],
  '*': [6, [[3,3,3,9],[1,4.5,5,7.5],[5,4.5,1,7.5]]],
  '#': [8.6, [[2.5,2,1.5,12],[6,2,5,12],[0,6,8,6],[0,9.5,8,9.5]]],
  '@': [10, [[8,10.5,6.5,12,3,12,1,10,0.5,7,1.5,4,4,2.5,6.5,3,7.5,5,7,8,6,9.5,4.5,9.5,3.8,8,4.2,6.5,5.5,6,7,7,8,9]]],
  '<': [7, [[6,3.5,1,7,6,10.5]]],
  '>': [7, [[1,3.5,6,7,1,10.5]]],
  '[': [4.6, [[3.5,2,1.5,2,1.5,12,3.5,12]]],
  ']': [4.6, [[1,2,3,2,3,12,1,12]]],
  '_': [7, [[0,13.5,7,13.5]]],
  '|': [3, [[1.5,2,1.5,12]]],
  '•': [4, [[2,7.7,2,8.3]]],
  '…': [9, [[1,11.4,1,12],[4,11.4,4,12],[7,11.4,7,12]]],
  '°': [4, [[2,2.5,3,3.5,2,4.5,1,3.5,2,2.5]]],
  '·': [3.6, [[1.5,7.7,1.5,8.3]]],
  '×': [7, [[1,5,6,11],[6,5,1,11]]],
  '–': [6.6, [[0.5,8,6,8]]],
  '—': [9, [[0.5,8,8.5,8]]],
};
FONT['‘'] = FONT["'"]; FONT['’'] = FONT["'"];
FONT['“'] = FONT['"']; FONT['”'] = FONT['"'];
FONT['«'] = FONT['"']; FONT['»'] = FONT['"'];
FONT[' '] = FONT[' '];

const BASELINE = 12;
const CAP_UNITS = 10;

function normalizeText(s) {
  if (s == null) return '';
  s = String(s);
  try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { /* keep */ }
  s = s.replace(/[\u2010-\u2012]/g, '-').replace(/\u00a0/g, ' ');
  let out = '';
  for (const ch of s) out += FONT[ch] ? ch : (ch === '\t' ? ' ' : '');
  return out.replace(/\s+/g, ' ').trim();
}

function glyphOf(ch) { return FONT[ch] || FONT[' ']; }

function textWidth(str, sizePx, tracking) {
  const scale = sizePx / CAP_UNITS;
  let w = 0;
  for (const ch of str) w += glyphOf(ch)[0] + (tracking || 0);
  return w * scale;
}

function drawText(img, str, x, yBase, sizePx, col, opts) {
  opts = opts || {};
  const scale = sizePx / CAP_UNITS;
  const tracking = opts.tracking || 0;
  const radius = Math.max(0.7, sizePx * 0.058 * (opts.weight || 1));
  let cx = x;
  for (const ch of str) {
    const g = glyphOf(ch);
    const strokes = g[1];
    for (let s = 0; s < strokes.length; s++) {
      const pts = strokes[s];
      for (let i = 0; i + 3 < pts.length + 1 && i + 2 < pts.length; i += 2) {
        if (i + 3 >= pts.length) break;
        const x1 = cx + pts[i] * scale, y1 = yBase + (pts[i + 1] - BASELINE) * scale;
        const x2 = cx + pts[i + 2] * scale, y2 = yBase + (pts[i + 3] - BASELINE) * scale;
        img.seg(x1, y1, x2, y2, radius, col);
      }
      if (pts.length === 2) {
        img.seg(cx + pts[0] * scale, yBase + (pts[1] - BASELINE) * scale,
                cx + pts[0] * scale, yBase + (pts[1] - BASELINE) * scale, radius, col);
      }
    }
    cx += (g[0] + tracking) * scale;
  }
  return cx - x;
}

function wrapText(str, sizePx, maxWidth, tracking) {
  const words = String(str).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  const fits = (s) => textWidth(s, sizePx, tracking) <= maxWidth;
  for (let word of words) {
    while (!fits(word) && word.length > 1) {
      let lo = 1, hi = word.length;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (fits(word.slice(0, mid))) lo = mid; else hi = mid - 1;
      }
      const head = word.slice(0, lo);
      if (cur) { lines.push(cur); cur = ''; }
      lines.push(head);
      word = word.slice(lo);
    }
    if (!cur) cur = word;
    else if (fits(cur + ' ' + word)) cur += ' ' + word;
    else { lines.push(cur); cur = word; }
  }
  if (cur) lines.push(cur);
  return lines;
}

function fitLines(str, sizePx, maxWidth, maxLines, tracking) {
  let lines = wrapText(str, sizePx, maxWidth, tracking);
  if (lines.length <= maxLines) return lines;
  lines = lines.slice(0, maxLines);
  let last = lines[maxLines - 1];
  const ell = '…';
  while (last.length > 0 && textWidth(last + ell, sizePx, tracking) > maxWidth) {
    last = last.replace(/\s*\S+$/, '');
    if (!last) break;
  }
  last = last.replace(/[\s,;:.]+$/, '');
  lines[maxLines - 1] = (last ? last + ell : ell);
  return lines;
}

function drawBlock(img, str, x, yTop, maxWidth, sizePx, lineH, maxLines, col, opts) {
  opts = opts || {};
  const lines = fitLines(str, sizePx, maxWidth, maxLines, opts.tracking || 0);
  for (let i = 0; i < lines.length; i++) {
    const yBase = yTop + sizePx + i * lineH;
    let lx = x;
    if (opts.align === 'center') lx = x + (maxWidth - textWidth(lines[i], sizePx, opts.tracking || 0)) / 2;
    else if (opts.align === 'right') lx = x + maxWidth - textWidth(lines[i], sizePx, opts.tracking || 0);
    drawText(img, lines[i], lx, yBase, sizePx, col, opts);
  }
  return lines.length * lineH;
}

// ---------------------------------------------------------------------------
// Baked brief - Saturday 5 December 2026 (researched and cross-checked
// across AP, Reuters, AFP, BBC and other outlets carrying their reports).
// Single source of truth: every word printed on the image comes from this
// data. Wording is tightened for fit; numbers and attributions are never
// changed or dropped.
// ---------------------------------------------------------------------------
const BRIEF = {
  dateLine: 'Saturday 5 December 2026',
  hero: {
    category: 'CONFLICT',
    source: 'AP',
    headline: 'Gunmen kill 8 at Pakistan mine; 3 foreigners dead',
    summary: 'Balochistan Liberation Front fighters seized hostages at the Barrick-run Reko Diq camp Saturday. One Australian, two South Africans and five Pakistanis died; all seven gunmen were killed.',
  },
  grid: [
    {
      category: 'MIDDLE EAST', source: 'REUTERS',
      headline: 'US F-16 down near Hormuz; pilot saved by drone boat',
      summary: 'Pilot ejected near Oman, in good condition. US probes friendly fire; Iran gave conflicting claims Saturday.',
    },
    {
      category: 'ASIA', source: 'XINHUA',
      headline: 'Fujian tunnel fire kills 26, most on a bus',
      summary: 'Truck tyres ignited late Friday in the 2.4 km Jikeng Tunnel, trapping a bus behind it. Toll announced Saturday; 10 injured.',
    },
    {
      category: 'AMERICAS', source: 'AP',
      headline: 'Fort Hood shooter executed by firing squad',
      summary: 'Nidal Hasan, who killed 13 in 2009, was put to death Saturday - first US military firing squad since World War II.',
    },
    {
      category: 'EUROPE', source: 'REUTERS',
      headline: "MI6 chief warns of Russia sabotage and AI peril",
      summary: 'In Doha, Blaise Metreweli cited 1.6 million Russian casualties and urged West-China hotlines to keep humans in control of AI.',
    },
    {
      category: 'UKRAINE', source: 'AFP',
      headline: 'Truce lets crews repair Zaporizhzhia power line',
      summary: 'Ninth IAEA-brokered ceasefire took effect Saturday to restore the plant\'s sole external line, lost on Nov. 25.',
    },
    {
      category: 'MIDDLE EAST', source: 'REUTERS',
      headline: "Hezbollah launches 'defend existence' campaign",
      summary: 'Naim Qassem vowed indefinite protests after Lebanon sent a Hezbollah explosives case to the Judicial Council.',
    },
  ],
  strip: [
    'Mangione asks judge for at most 25 years, apologizes',
    'Two men die in Channel crossing; 3 deaths in two days',
    'Greece takes tax portal offline after cyber-attack',
    'Hadjar takes first F1 pole in Abu Dhabi; Hamilton elated',
    'Trump pardons Billie Holiday over 1947 drug conviction',
  ],
};

// ---------------------------------------------------------------------------
// Layout (1024x1024): masthead, hero, six numbered stories (02-07) in a
// 2-column x 3-row grid, also-today strip, footer. Type is sized for
// legibility at about 300 pixels across.
// ---------------------------------------------------------------------------
const LAYOUT_WARNINGS = [];

function auditFit(label, str, sizePx, maxWidth, maxLines) {
  const n = wrapText(str, sizePx, maxWidth, 0).length;
  if (n > maxLines) LAYOUT_WARNINGS.push(label + ' wraps to ' + n + ' lines (budget ' + maxLines + '): ' + str);
  return n;
}

function drawChip(img, x, y, text, sizePx) {
  const padX = 11, h = sizePx + 13;
  const w = textWidth(text, sizePx, 2.2) + padX * 2;
  img.roundRect(x, y, w, h, 4, COL.chipBg, 0);
  drawText(img, text, x + padX, y + h / 2 + sizePx * 0.36, sizePx, COL.chipText, { tracking: 2.2, weight: 1.25 });
  return w;
}

function drawGlobe(img, cx, cy, r, col) {
  const N = 72;
  let px = null, py = null;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (px !== null) img.seg(px, py, x, y, 1.7, col);
    px = x; py = y;
  }
  for (const f of [0.42, 0.8]) {
    px = null; py = null;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      const x = cx + Math.cos(a) * r * f, y = cy + Math.sin(a) * r;
      if (px !== null) img.seg(px, py, x, y, 1.05, col);
      px = x; py = y;
    }
  }
  img.seg(cx, cy - r, cx, cy + r, 1.05, col);
  img.seg(cx - r, cy, cx + r, cy, 1.05, col);
  for (const f of [-0.52, 0.52]) {
    const dy = r * f;
    const half = Math.sqrt(Math.max(0, r * r - dy * dy));
    img.seg(cx - half, cy + dy, cx + half, cy + dy, 1.05, col);
  }
}

function renderEntry(brief) {
  const img = new Img(CANVAS_W, CANVAS_H, COL.bg);
  const M = 42;
  const CW = CANVAS_W - M * 2;

  // --- Masthead --------------------------------------------------------------
  img.fillRect(M, 26, CW, 3, COL.ink);
  img.fillRect(M, 26, 150, 3, COL.accent);
  drawText(img, 'WORLD NEWS', M, 92, 60, COL.ink, { tracking: 1.4, weight: 1.7 });
  drawGlobe(img, 900, 60, 27, COL.ink);
  drawText(img, brief.dateLine, M, 132, 30, COL.ink, { tracking: 0.3, weight: 1.5 });
  const tag = 'DAILY BRIEFING';
  const tagW = textWidth(tag, 18, 3);
  drawText(img, tag, M + CW - tagW, 132, 18, COL.accent, { tracking: 3, weight: 1.3 });
  img.fillRect(M, 144, CW, 5, COL.ink);
  img.fillRect(M, 153, CW, 1.5, COL.ink);

  let y = 167;

  // --- Hero ------------------------------------------------------------------
  const top = brief.hero;
  const heroPad = 26;
  const heroInnerW = CW - heroPad * 2;
  const heroHeadSize = 34, heroHeadLH = 38;
  const heroSumSize = 19, heroSumLH = 24;
  auditFit('hero headline', top.headline, heroHeadSize, heroInnerW, 2);
  auditFit('hero summary', top.summary, heroSumSize, heroInnerW, 3);
  const heroHeadLines = fitLines(top.headline, heroHeadSize, heroInnerW, 2, 0);
  const heroSumLines = fitLines(top.summary, heroSumSize, heroInnerW, 3, 0);
  const chipSize = 15, chipH = chipSize + 13;
  const heroH = 6 + 17 + chipH + 8 + heroHeadLines.length * heroHeadLH
    + 5 + heroSumLines.length * heroSumLH + 7;
  img.roundRect(M, y, CW, heroH, 8, COL.panel, 0);
  img.roundRect(M, y, CW, heroH, 8, COL.panelEdge, 1.6);
  img.fillRect(M + 3, y, CW - 6, 6, COL.accent);
  let hy = y + 23;
  const chipW = drawChip(img, M + heroPad, hy, top.category, chipSize);
  drawText(img, 'TOP STORY', M + heroPad + chipW + 16, hy + chipH / 2 + 5.5, 15, COL.accent, { tracking: 3, weight: 1.3 });
  const srcW = textWidth(top.source, 14, 1.8);
  drawText(img, top.source, M + CW - heroPad - srcW, hy + chipH / 2 + 5, 14, COL.faint, { tracking: 1.8, weight: 1.2 });
  hy += chipH + 8;
  hy += drawBlock(img, top.headline, M + heroPad, hy, heroInnerW, heroHeadSize, heroHeadLH, 2, COL.ink, { weight: 1.5 });
  hy += 5;
  drawBlock(img, top.summary, M + heroPad, hy, heroInnerW, heroSumSize, heroSumLH, 3, COL.body, { weight: 1.22 });
  y += heroH + 5;

  // --- Numbered grid (2 x 3, stories 02-07) ------------------------------------
  const grid = brief.grid;
  const cols = 2, gapX = 34;
  const cellW = (CW - gapX) / cols;
  const headSize = 24, headLH = 29, sumSize = 17, sumLH = 20;
  const rows = Math.ceil(grid.length / cols);
  const cellH = (s, idx) => {
    auditFit('grid headline ' + (idx + 2), s.headline, headSize, cellW, 2);
    auditFit('grid summary ' + (idx + 2), s.summary, sumSize, cellW, 3);
    const hl = fitLines(s.headline, headSize, cellW, 2, 0).length;
    const sl = fitLines(s.summary, sumSize, cellW, 3, 0).length;
    return 28 + hl * headLH + 2 + sl * sumLH;
  };
  const rowHs = [];
  for (let r = 0; r < rows; r++) {
    let rh = 0;
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const s = grid[idx];
      if (s) rh = Math.max(rh, cellH(s, idx));
    }
    rowHs.push(rh);
  }
  const ROW_GAP = 2;
  let gy = y;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const s = grid[idx];
      if (!s) continue;
      const cx = M + c * (cellW + gapX);
      img.fillRect(cx, gy, 32, 3.5, COL.accent);
      img.hline(cx + 32, gy + 1.75, cellW - 32, 1.2, COL.rule);
      const num = String(idx + 2).padStart(2, '0');
      drawText(img, num, cx, gy + 24, 14.5, COL.accent, { weight: 1.4 });
      const catX = cx + textWidth(num, 14.5, 0) + 11;
      drawText(img, s.category, catX, gy + 24, 14.5, COL.accent, { tracking: 2.2, weight: 1.3 });
      const sw = textWidth(s.source, 12.5, 1.6);
      drawText(img, s.source, cx + cellW - sw, gy + 24, 12.5, COL.faint, { tracking: 1.6, weight: 1.2 });
      let cy = gy + 28;
      cy += drawBlock(img, s.headline, cx, cy, cellW, headSize, headLH, 2, COL.ink, { weight: 1.42 });
      cy += 2;
      drawBlock(img, s.summary, cx, cy, cellW, sumSize, sumLH, 3, COL.body, { weight: 1.2 });
    }
    gy += rowHs[r] + ROW_GAP;
  }
  y = gy - ROW_GAP + 5;

  // --- Also-today strip --------------------------------------------------------
  const stripItems = brief.strip;
  const stripTextSize = 17, stripLH = 19;
  const stripPadX = 22;
  const stripTextW = CW - stripPadX * 2 - 20;
  let stripLinesTotal = 0;
  for (const item of stripItems) {
    const n = wrapText(item, stripTextSize, stripTextW, 0).length;
    if (n > 1) LAYOUT_WARNINGS.push('strip item wraps to ' + n + ' lines: ' + item);
    stripLinesTotal += n;
  }
  const stripH = 8 + 24 + stripLinesTotal * stripLH + 7;
  if (y + stripH > 978) LAYOUT_WARNINGS.push('strip overflows: bottom at ' + Math.round(y + stripH) + ' (limit 978)');
  img.fillRect(M, y, CW, stripH, COL.stripBg);
  img.fillRect(M, y, CW, 4, COL.accent);
  drawText(img, 'ALSO TODAY', M + stripPadX, y + 24, 16, COL.stripAccent, { tracking: 3.2, weight: 1.35 });
  let sy = y + 32;
  for (const item of stripItems) {
    const lines = fitLines(item, stripTextSize, stripTextW, 2, 0);
    img.fillRect(M + stripPadX + 1, sy + 6, 7, 7, COL.stripAccent);
    for (let i = 0; i < lines.length; i++) {
      drawText(img, lines[i], M + stripPadX + 20, sy + stripTextSize + i * stripLH, stripTextSize, COL.stripText, { weight: 1.22 });
    }
    sy += lines.length * stripLH;
  }
  y += stripH;

  // --- Footer ------------------------------------------------------------------
  const fy = CANVAS_H - 26;
  img.hline(M, fy - 14, CW, 1.2, COL.rule);
  drawText(img, 'Sources: AP, Reuters, AFP', M, fy + 4, 13.5, COL.faint, { tracking: 0.6, weight: 1.15 });
  const right = 'WORLD NEWS';
  const rw = textWidth(right, 13.5, 2);
  drawText(img, right, M + CW - rw, fy + 4, 13.5, COL.faint, { tracking: 2, weight: 1.15 });

  return img;
}

// ---------------------------------------------------------------------------
// Gate self-check: name on stderr each limit the rendered PNG is past. The
// gate refuses a picture past them, not this program, which writes it either
// way.
// ---------------------------------------------------------------------------
function pictureRefusals(png, limits) {
  const n = (v) => v.toLocaleString('en-US');
  const found = [];
  if (png.length > limits.max_bytes) found.push('picture cap: entry.png is ' + n(png.length) + ' bytes (max ' + n(limits.max_bytes) + ')');
  const sig = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
  let w = 0, h = 0;
  if (png.length >= 24 && sig.every((v, i) => png[i] === v) && png.toString('ascii', 12, 16) === 'IHDR') {
    w = png.readUInt32BE(16); h = png.readUInt32BE(20);
  }
  if (!w || !h) found.push('picture: entry.png is not a PNG whose size can be read');
  else if (w > limits.max_width || h > limits.max_height) found.push('picture cap: entry.png is ' + w + 'x' + h + ' pixels (max ' + limits.max_width + 'x' + limits.max_height + ')');
  if (found.length === 0) return [];
  const facts = w ? n(png.length) + ' bytes, ' + w + 'x' + h + ' pixels' : n(png.length) + ' bytes';
  return ['main.ts: wrote entry.png (' + facts + '), but the gate refuses it (' + found.length + (found.length === 1 ? ' reason' : ' reasons') + '):',
    ...found.map((line) => '  ' + line)];
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
function main() {
  const img = renderEntry(BRIEF);
  const png = encodePNG(img);
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'entry.png');
  fs.writeFileSync(outPath, png);
  for (const line of LAYOUT_WARNINGS) console.error('layout: ' + line);
  for (const line of pictureRefusals(png, { max_bytes: 1048576, max_width: 1024, max_height: 1024 })) console.error(line);
  process.stdout.write('Wrote ' + outPath + ' (' + png.length + ' bytes, ' + CANVAS_W + 'x' + CANVAS_H + ')\n');
}

main();
