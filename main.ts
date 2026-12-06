// Saturday 5 December 2026 - world news briefing image.
// Single-file program: hand-rolled PNG encoder plus a condensed
// vector stroke font. Node standard library only (fs, path, zlib).
// Deterministic: no clock, no randomness, no network, no input files.
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

// ------------------------------------------------------------------
// Baked news brief for Saturday 5 December 2026.
// Every figure and attribution below was cross-checked against at
// least two independent reports. Wording is tightened only for fit;
// numbers and sources are unchanged.
// ------------------------------------------------------------------
const DAY_LINE = "SATURDAY 5 DECEMBER 2026";
const KICKER = "WORLD NEWS BRIEFING";
const KICKER_RIGHT = "SEVEN STORIES";

const HERO = {
  num: "01",
  category: "CONFLICT",
  source: "AP",
  headline: "Gunmen kill 8 at Pakistan mine; 3 foreigners dead",
  summary:
    "Balochistan Liberation Front fighters seized hostages at the " +
    "Barrick-run Reko Diq camp Saturday. 1 Australian, 2 South " +
    "Africans and 5 Pakistanis died; all 7 gunmen were killed.",
};

const STORIES = [
  {
    num: "02",
    category: "MIDDLE EAST",
    source: "REUTERS",
    headline: "US F-16 down near Hormuz; pilot saved by drone boat",
    summary:
      "Pilot ejected near Oman, in good condition. US probes " +
      "friendly fire; Iran gave conflicting claims Saturday.",
  },
  {
    num: "03",
    category: "ASIA",
    source: "XINHUA",
    headline: "Fujian tunnel fire kills 26, most on a bus",
    summary:
      "Truck tyres ignited late Friday in the 2.4 km Jikeng Tunnel, " +
      "trapping a bus behind it. Toll announced Saturday; 10 injured.",
  },
  {
    num: "04",
    category: "AMERICAS",
    source: "AP",
    headline: "Fort Hood shooter executed by firing squad",
    summary:
      "Nidal Hasan, who killed 13 in 2009, was put to death " +
      "Saturday - first US military firing squad since World War II.",
  },
  {
    num: "05",
    category: "EUROPE",
    source: "REUTERS",
    headline: "MI6 chief warns of Russia sabotage and AI peril",
    summary:
      "In Doha, Blaise Metreweli cited 1.6 million Russian " +
      "casualties and urged West-China hotlines to keep humans " +
      "in control of AI.",
  },
  {
    num: "06",
    category: "UKRAINE",
    source: "AFP",
    headline: "Truce lets crews repair Zaporizhzhia power line",
    summary:
      "Ninth IAEA-brokered ceasefire took effect Saturday to " +
      "restore the plant's sole external line, lost on Nov. 25.",
  },
  {
    num: "07",
    category: "MIDDLE EAST",
    source: "REUTERS",
    headline: "Hezbollah launches 'defend existence' campaign",
    summary:
      "Naim Qassem vowed indefinite protests after Lebanon sent " +
      "a Hezbollah explosives case to the Judicial Council.",
  },
];

const STRIP_TITLE = "ALSO TODAY";
const STRIP = [
  "Mangione asks judge for at most 25 years, apologizes",
  "Two men die in Channel crossing; 3 deaths in two days",
  "Greece takes tax portal offline after cyber-attack",
  "Hadjar takes first F1 pole in Abu Dhabi; Hamilton elated",
  "Trump pardons Billie Holiday over 1947 drug conviction",
];

// ------------------------------------------------------------------
// Canvas
// ------------------------------------------------------------------
const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 3);

type RGB = [number, number, number];
const PAPER: RGB = [244, 239, 227];
const INK: RGB = [23, 19, 14];
const BODY: RGB = [43, 38, 32];
const NAVY: RGB = [18, 42, 71];
const RED: RGB = [180, 35, 24];
const GOLD: RGB = [242, 193, 78];
const WHITE: RGB = [255, 253, 246];
const MUTED: RGB = [90, 82, 69];
const RULE: RGB = [201, 191, 168];

function fillAll(c: RGB): void {
  for (let i = 0; i < W * H; i++) {
    px[i * 3] = c[0];
    px[i * 3 + 1] = c[1];
    px[i * 3 + 2] = c[2];
  }
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W, Math.ceil(x + w));
  const y1 = Math.min(H, Math.ceil(y + h));
  for (let yy = y0; yy < y1; yy++) {
    let o = (yy * W + x0) * 3;
    for (let xx = x0; xx < x1; xx++) {
      px[o] = c[0];
      px[o + 1] = c[1];
      px[o + 2] = c[2];
      o += 3;
    }
  }
}

function frameRect(x: number, y: number, w: number, h: number, t: number, c: RGB): void {
  fillRect(x, y, w, t, c);
  fillRect(x, y + h - t, w, t, c);
  fillRect(x, y, t, h, c);
  fillRect(x + w - t, y, t, h, c);
}

function blendPixel(x: number, y: number, c: RGB, a: number): void {
  if (x < 0 || x >= W || y < 0 || y >= H || a <= 0) return;
  const o = (y * W + x) * 3;
  const ia = 1 - a;
  px[o] = Math.round(px[o] * ia + c[0] * a);
  px[o + 1] = Math.round(px[o + 1] * ia + c[1] * a);
  px[o + 2] = Math.round(px[o + 2] * ia + c[2] * a);
}

// Thick line segment with round caps and one-pixel anti-aliasing.
// Coverage comes from the distance between the pixel centre and
// the segment, so joints and caps need no special cases.
function drawSegment(
  x1: number, y1: number, x2: number, y2: number,
  halfWidth: number, c: RGB,
): void {
  const pad = halfWidth + 1.2;
  const bx0 = Math.max(0, Math.floor(Math.min(x1, x2) - pad));
  const bx1 = Math.min(W - 1, Math.ceil(Math.max(x1, x2) + pad));
  const by0 = Math.max(0, Math.floor(Math.min(y1, y2) - pad));
  const by1 = Math.min(H - 1, Math.ceil(Math.max(y1, y2) + pad));
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  for (let y = by0; y <= by1; y++) {
    const cy = y + 0.5;
    for (let x = bx0; x <= bx1; x++) {
      const cx = x + 0.5;
      let t = 0;
      if (len2 > 0) {
        t = ((cx - x1) * dx + (cy - y1) * dy) / len2;
        if (t < 0) t = 0;
        if (t > 1) t = 1;
      }
      const ex = x1 + t * dx - cx;
      const ey = y1 + t * dy - cy;
      const dist = Math.sqrt(ex * ex + ey * ey);
      let a = halfWidth + 0.5 - dist;
      if (a <= 0) continue;
      if (a > 1) a = 1;
      blendPixel(x, y, c, a);
    }
  }
}

// ------------------------------------------------------------------
// PNG encoder (8-bit RGB, filter 0 rows, zlib deflate)
// ------------------------------------------------------------------
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let v = n;
    for (let k = 0; k < 8; k++) v = v & 1 ? 0xedb88320 ^ (v >>> 1) : v >>> 1;
    table[n] = v;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let v = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    v = CRC_TABLE[(v ^ buf[i]) & 0xff] ^ (v >>> 8);
  }
  return (v ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    const ro = y * (1 + W * 3);
    raw[ro] = 0;
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), ro + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------------
// Condensed vector stroke font.
// Glyph space: baseline y=0, cap height y=10, x-height y=7,
// descenders reach y=-3. Each glyph lists its advance width `w`
// and stroke polylines `s` in glyph units. Stroke weight is
// chosen per text run, so one outline serves regular and bold.
// ------------------------------------------------------------------
type Glyph = { w: number; s: number[][][] };

const GLYPHS: Record<string, Glyph> = {
  " ": { w: 3.8, s: [] },
  A: { w: 7.5, s: [[[0, 0], [3.75, 10], [7.5, 0]], [[1.6, 3.4], [5.9, 3.4]]] },
  B: { w: 7, s: [[[0, 0], [0, 10]], [[0, 10], [4.5, 10], [6.2, 8.6], [6.2, 6.6], [4.5, 5.2], [0, 5.2]], [[0, 5.2], [4.8, 5.2], [6.5, 3.6], [6.5, 1.6], [4.8, 0], [0, 0]]] },
  C: { w: 7, s: [[[6.2, 8.2], [4.5, 10], [2.2, 10], [0.4, 7.2], [0.4, 2.8], [2.2, 0], [4.5, 0], [6.2, 1.8]]] },
  D: { w: 7.5, s: [[[0, 0], [0, 10]], [[0, 10], [3.8, 10], [6.8, 7], [6.8, 3], [3.8, 0], [0, 0]]] },
  E: { w: 6.5, s: [[[6.2, 10], [0, 10], [0, 0], [6.2, 0]], [[0, 5.2], [5, 5.2]]] },
  F: { w: 6.5, s: [[[6.2, 10], [0, 10], [0, 0]], [[0, 5.2], [5, 5.2]]] },
  G: { w: 7.5, s: [[[6.8, 8.2], [5, 10], [2.4, 10], [0.4, 7.2], [0.4, 2.8], [2.4, 0], [5, 0], [6.8, 1.8], [6.8, 4.4], [4.2, 4.4]]] },
  H: { w: 7.5, s: [[[0, 0], [0, 10]], [[7.5, 0], [7.5, 10]], [[0, 5.2], [7.5, 5.2]]] },
  I: { w: 4.5, s: [[[0.2, 10], [4.3, 10]], [[2.25, 10], [2.25, 0]], [[0.2, 0], [4.3, 0]]] },
  J: { w: 6.5, s: [[[3, 10], [6.4, 10]], [[5.8, 10], [5.8, 2.2], [4.2, 0], [1.6, 0], [0.4, 1.8]]] },
  K: { w: 7.5, s: [[[0, 0], [0, 10]], [[7, 10], [0, 4.2]], [[1.8, 6], [7.2, 0]]] },
  L: { w: 6.5, s: [[[0, 10], [0, 0], [6.2, 0]]] },
  M: { w: 9, s: [[[0, 0], [0, 10], [4.5, 3.2], [9, 10], [9, 0]]] },
  N: { w: 7.5, s: [[[0, 0], [0, 10], [7.5, 0], [7.5, 10]]] },
  O: { w: 7.5, s: [[[2.2, 10], [5.3, 10], [7.1, 7.2], [7.1, 2.8], [5.3, 0], [2.2, 0], [0.4, 2.8], [0.4, 7.2], [2.2, 10]]] },
  P: { w: 7, s: [[[0, 0], [0, 10]], [[0, 10], [4.5, 10], [6.4, 8.4], [6.4, 6.4], [4.5, 4.8], [0, 4.8]]] },
  Q: { w: 7.5, s: [[[2.2, 10], [5.3, 10], [7.1, 7.2], [7.1, 2.8], [5.3, 0], [2.2, 0], [0.4, 2.8], [0.4, 7.2], [2.2, 10]], [[4.8, 2.2], [7.4, -0.8]]] },
  R: { w: 7, s: [[[0, 0], [0, 10]], [[0, 10], [4.5, 10], [6.4, 8.4], [6.4, 6.4], [4.5, 4.8], [0, 4.8]], [[4, 4.8], [7, 0]]] },
  S: { w: 7, s: [[[6.2, 8.6], [4.5, 10], [2.2, 10], [0.4, 8.2], [0.6, 6.4], [2.4, 5.2], [5, 5], [6.6, 3.6], [6.4, 1.6], [4.6, 0], [2, 0], [0.4, 1.4]]] },
  T: { w: 7.5, s: [[[0, 10], [7.5, 10]], [[3.75, 10], [3.75, 0]]] },
  U: { w: 7.5, s: [[[0, 10], [0, 3], [2.2, 0], [5.3, 0], [7.5, 3], [7.5, 10]]] },
  V: { w: 7.5, s: [[[0, 10], [3.75, 0], [7.5, 10]]] },
  W: { w: 9.5, s: [[[0, 10], [2.2, 0], [4.75, 6.8], [7.3, 0], [9.5, 10]]] },
  X: { w: 7.5, s: [[[0, 0], [7.5, 10]], [[0, 10], [7.5, 0]]] },
  Y: { w: 7.5, s: [[[0, 10], [3.75, 5.2], [7.5, 10]], [[3.75, 5.2], [3.75, 0]]] },
  Z: { w: 7, s: [[[0, 10], [7, 10], [0, 0], [7, 0]]] },
  a: { w: 7, s: [[[6.6, 7], [6.6, 0]], [[6.6, 5.4], [4.2, 7], [1.2, 5.6], [1, 2.2], [3.2, 0], [6.6, 1.6]]] },
  b: { w: 6.5, s: [[[0.6, 10], [0.6, 0]], [[0.6, 5.4], [3.2, 7], [5.8, 5.4], [6, 2.2], [3.6, 0], [0.6, 1.4]]] },
  c: { w: 6, s: [[[5.6, 5.6], [3.4, 7], [1.2, 5.4], [1.2, 2], [3.4, 0], [5.6, 1.4]]] },
  d: { w: 6.5, s: [[[5.9, 10], [5.9, 0]], [[5.9, 5.4], [3.3, 7], [0.7, 5.4], [0.5, 2.2], [2.9, 0], [5.9, 1.4]]] },
  e: { w: 6.5, s: [[[6, 3.9], [0.8, 3.9], [1.2, 6], [3.6, 7], [5.8, 6], [6, 3.9]], [[0.8, 3.9], [0.8, 2.2], [3, 0], [5.4, 0], [6.2, 1.4]]] },
  f: { w: 4.5, s: [[[5.2, 10], [3, 10], [1.8, 8.2], [1.8, 0]], [[0.2, 6.6], [4.4, 6.6]]] },
  g: { w: 7, s: [[[6.6, 7], [6.6, -1], [5, -2.6], [2, -2.6], [1, -1.2]], [[6.6, 5.4], [4.2, 7], [1.2, 5.6], [1, 2.2], [3.2, 0], [6.6, 1.6]]] },
  h: { w: 6.5, s: [[[0.6, 10], [0.6, 0]], [[0.6, 5], [3, 7], [5.4, 7], [6.2, 5], [6.2, 0]]] },
  i: { w: 3.5, s: [[[1.75, 7], [1.75, 0]], [[1.75, 9.4], [1.75, 9.6]]] },
  j: { w: 4, s: [[[3.2, 7], [3.2, -1.2], [2, -3], [0.4, -2.8]], [[3.2, 9.4], [3.2, 9.6]]] },
  k: { w: 6.5, s: [[[0.6, 10], [0.6, 0]], [[6, 7], [0.6, 3.2]], [[2.2, 4.6], [6.2, 0]]] },
  l: { w: 3.5, s: [[[1.75, 10], [1.75, 0.6], [3.2, 0]]] },
  m: { w: 10, s: [[[0.6, 7], [0.6, 0]], [[0.6, 5], [2.6, 7], [4.6, 7], [5.2, 5], [5.2, 0]], [[5.2, 5], [7.2, 7], [9.2, 7], [9.8, 5], [9.8, 0]]] },
  n: { w: 6.5, s: [[[0.6, 7], [0.6, 0]], [[0.6, 5], [3, 7], [5.4, 7], [6.2, 5], [6.2, 0]]] },
  o: { w: 6.5, s: [[[2.4, 7], [4.6, 7], [6.1, 5.2], [6.1, 2], [4.6, 0], [2.4, 0], [0.9, 2], [0.9, 5.2], [2.4, 7]]] },
  p: { w: 6.5, s: [[[0.6, 7], [0.6, -3]], [[0.6, 5.4], [3.2, 7], [5.8, 5.4], [6, 2.2], [3.6, 0], [0.6, 1.4]]] },
  q: { w: 6.5, s: [[[5.9, 7], [5.9, -3]], [[5.9, 5.4], [3.3, 7], [0.7, 5.4], [0.5, 2.2], [2.9, 0], [5.9, 1.4]]] },
  r: { w: 5.5, s: [[[0.6, 7], [0.6, 0]], [[0.6, 5], [2.8, 7], [5.2, 7]]] },
  s: { w: 6, s: [[[5.4, 6], [3.6, 7], [1.4, 6.4], [1, 4.8], [2.6, 3.8], [4.8, 3.4], [5.8, 2.4], [5.2, 0.8], [3.2, 0], [1.2, 0.8]]] },
  t: { w: 5, s: [[[2.4, 9.2], [2.4, 1.2], [4, 0]], [[0.2, 6.6], [4.8, 6.6]]] },
  u: { w: 6.5, s: [[[0.6, 7], [0.6, 2.2], [2.4, 0], [4.6, 0], [6.2, 2], [6.2, 7]], [[6.2, 2], [6.2, 0]]] },
  v: { w: 6.5, s: [[[0.2, 7], [3.25, 0], [6.3, 7]]] },
  w: { w: 8.5, s: [[[0.2, 7], [1.8, 0], [4.25, 5], [6.7, 0], [8.3, 7]]] },
  x: { w: 6, s: [[[0.4, 0], [5.8, 7]], [[0.4, 7], [5.8, 0]]] },
  y: { w: 6.5, s: [[[0.2, 7], [3.4, 1.4], [6.3, 7]], [[3.4, 1.4], [2.4, -3]]] },
  z: { w: 6, s: [[[0.4, 7], [5.8, 7], [0.4, 0], [5.8, 0]]] },
  "0": { w: 7, s: [[[2.2, 10], [4.8, 10], [6.3, 7.2], [6.3, 2.8], [4.8, 0], [2.2, 0], [0.7, 2.8], [0.7, 7.2], [2.2, 10]]] },
  "1": { w: 6.5, s: [[[0.4, 6.8], [3.2, 10], [3.2, 0]], [[0.6, 0], [5.6, 0]]] },
  "2": { w: 6.5, s: [[[0.8, 8.2], [2.4, 10], [4.8, 10], [6, 8.2], [6, 6.2], [0.8, 0], [6.2, 0]]] },
  "3": { w: 6.5, s: [[[0.8, 8.6], [3, 10], [5, 10], [6, 8.2], [4.6, 5.6], [2.4, 5.6]], [[4.6, 5.6], [6.2, 4], [6, 1.6], [4.4, 0], [2, 0], [0.8, 1.4]]] },
  "4": { w: 7, s: [[[5, 0], [5, 10], [0.4, 3.2], [6.8, 3.2]]] },
  "5": { w: 6.5, s: [[[6, 10], [1, 10], [1, 6.2], [4.2, 6.2], [6, 4.6], [6, 1.6], [4, 0], [1, 0.6]]] },
  "6": { w: 6.5, s: [[[5.8, 8.6], [3.8, 10], [1.6, 8], [0.8, 4.2], [2.2, 0], [4.6, 0], [6, 2], [5.8, 4.4], [4, 5.8], [1.4, 5.2]]] },
  "7": { w: 6.5, s: [[[0.4, 10], [6.4, 10], [2.8, 0]]] },
  "8": { w: 6.5, s: [[[2, 10], [4.6, 10], [5.8, 8.4], [4.6, 5.8], [2, 5.8], [0.8, 8.4], [2, 10]], [[2, 5.8], [4.6, 5.8], [6, 3.6], [6, 1.6], [4.6, 0], [2, 0], [0.6, 1.6], [0.6, 3.6], [2, 5.8]]] },
  "9": { w: 6.5, s: [[[0.8, 1.4], [2.8, 0], [5, 2], [5.8, 5.8], [4.4, 10], [2, 10], [0.6, 8], [0.8, 5.6], [2.6, 4.2], [5.2, 4.8]]] },
  ".": { w: 3.8, s: [[[1.9, 0.4], [1.9, 0.6]]] },
  ",": { w: 3.8, s: [[[2.2, 0.6], [1.4, -1.4]]] },
  ";": { w: 3.8, s: [[[1.9, 4.8], [1.9, 5]], [[2.2, 0.6], [1.4, -1.4]]] },
  ":": { w: 3.8, s: [[[1.9, 4.8], [1.9, 5]], [[1.9, 0.4], [1.9, 0.6]]] },
  "'": { w: 3.2, s: [[[2, 10], [1.4, 7.6]]] },
  '"': { w: 5, s: [[[1.4, 10], [0.9, 7.6]], [[3.8, 10], [3.3, 7.6]]] },
  "-": { w: 5.5, s: [[[0.4, 3.8], [5.1, 3.8]]] },
  "/": { w: 5, s: [[[0.6, 0], [4.4, 10]]] },
  "(": { w: 4.5, s: [[[4, 10], [1.8, 7], [1.8, 3], [4, 0]]] },
  ")": { w: 4.5, s: [[[0.5, 10], [2.7, 7], [2.7, 3], [0.5, 0]]] },
  "%": { w: 8, s: [[[2, 10], [3.4, 10], [4, 8.8], [3.4, 7.6], [2, 7.6], [1.4, 8.8], [2, 10]], [[6.4, 10], [1.6, 0]], [[4.6, 2.4], [6, 2.4], [6.6, 1.2], [6, 0], [4.6, 0], [4, 1.2], [4.6, 2.4]]] },
  $: { w: 6.5, s: [[[5.6, 8.6], [4.2, 10], [2.2, 10], [0.8, 8.2], [1, 6.4], [2.6, 5.2], [4.8, 5], [6, 3.6], [5.8, 1.6], [4.2, 0], [2, 0], [0.8, 1.4]], [[3.4, -1], [3.4, 11]]] },
  "&": { w: 7, s: [[[6.2, 1], [3.2, 5], [1.6, 7.6], [2.4, 9.6], [4.4, 9.6], [5.2, 7.8], [3.2, 4.6], [1.4, 2.4], [2.6, 0.4], [4.6, 0.4], [6.4, 2.6]], [[4.8, 3], [6.6, 0]]] },
  "!": { w: 3.5, s: [[[1.75, 10], [1.75, 3]], [[1.75, 0.4], [1.75, 0.6]]] },
  "?": { w: 6, s: [[[0.8, 8.2], [2.2, 10], [4.4, 10], [5.4, 8.2], [3.2, 5.2], [3.2, 3.2]], [[3.2, 0.4], [3.2, 0.6]]] },
  "+": { w: 6, s: [[[3, 2], [3, 8]], [[0.6, 5], [5.4, 5]]] },
  "=": { w: 6, s: [[[0.6, 6.4], [5.4, 6.4]], [[0.6, 3.6], [5.4, 3.6]]] },
  "|": { w: 3.5, s: [[[1.75, 0], [1.75, 10]]] },
};

const FALLBACK: Glyph = { w: 6, s: [[[0.5, 0], [0.5, 10], [5.5, 10], [5.5, 0], [0.5, 0]]] };

function glyphFor(ch: string): Glyph {
  const g = GLYPHS[ch];
  return g === undefined ? FALLBACK : g;
}

// Text metrics. `size` is cap height in pixels; glyph units scale
// by size/10. `weight` is stroke width in glyph units.
function measure(text: string, size: number, tracking: number): number {
  const scale = size / 10;
  let units = 0;
  for (let i = 0; i < text.length; i++) {
    units += glyphFor(text[i]).w + tracking;
  }
  if (text.length > 0) units -= tracking;
  return units * scale;
}

function drawText(
  x: number, baseline: number, text: string,
  size: number, weight: number, tracking: number, c: RGB,
): number {
  const scale = size / 10;
  const half = (weight * scale) / 2;
  let cursor = 0;
  for (let i = 0; i < text.length; i++) {
    const g = glyphFor(text[i]);
    for (const line of g.s) {
      for (let k = 0; k + 1 < line.length; k++) {
        const a = line[k];
        const b = line[k + 1];
        drawSegment(
          x + (cursor + a[0]) * scale, baseline - a[1] * scale,
          x + (cursor + b[0]) * scale, baseline - b[1] * scale,
          half, c,
        );
      }
    }
    cursor += g.w + tracking;
  }
  return measure(text, size, tracking);
}

function drawTextRight(
  xRight: number, baseline: number, text: string,
  size: number, weight: number, tracking: number, c: RGB,
): void {
  drawText(xRight - measure(text, size, tracking), baseline, text, size, weight, tracking, c);
}

// Shrink `size` in half-pixel steps until the line fits `maxW`.
function fitSize(text: string, maxW: number, size: number, tracking: number, minSize: number): number {
  let s = size;
  while (s > minSize && measure(text, s, tracking) > maxW) s -= 0.5;
  return s;
}

function wrapText(text: string, maxW: number, size: number, tracking: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const word of words) {
    const trial = cur === "" ? word : cur + " " + word;
    if (cur !== "" && measure(trial, size, tracking) > maxW) {
      lines.push(cur);
      cur = word;
    } else {
      cur = trial;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

// Draw wrapped text; returns the baseline just past the last line.
function drawWrapped(
  x: number, firstBaseline: number, text: string, maxW: number,
  size: number, weight: number, tracking: number, lineH: number, c: RGB,
): number {
  const lines = wrapText(text, maxW, size, tracking);
  let y = firstBaseline;
  for (const line of lines) {
    drawText(x, y, line, size, weight, tracking, c);
    y += lineH;
  }
  return y;
}

// ------------------------------------------------------------------
// Layout. The page is a compact broadsheet: navy masthead, a lead
// story panel, six numbered stories with a left rail for number,
// category and source, then a navy also-today strip. Type is kept
// large and heavy so headlines survive a 300px-wide downscale.
// ------------------------------------------------------------------
const M = 30; // page margin
const CW = W - M * 2; // content width, 964
const TRACK = 0.3; // default letter tracking in glyph units

function drawMasthead(): void {
  fillRect(0, 0, W, 112, NAVY);
  fillRect(0, 112, W, 5, RED);
  drawText(M, 27, KICKER, 15, 1.5, 2.2, GOLD);
  drawTextRight(W - M, 27, KICKER_RIGHT, 15, 1.5, 2.2, GOLD);
  const dateSize = fitSize(DAY_LINE, CW, 50, 0.7, 30);
  drawText(M, 89, DAY_LINE, dateSize, 1.75, 0.7, WHITE);
}

function drawHero(): void {
  const y = 126;
  const h = 206;
  fillRect(M, y, CW, h, WHITE);
  frameRect(M, y, CW, h, 2, INK);
  fillRect(M, y, 10, h, RED);
  const ix = M + 28;
  const iw = CW - 28 - 18;
  const eyebrow = HERO.num + "  -  " + HERO.category + "  -  " + HERO.source;
  drawText(ix, y + 26, eyebrow, 15, 1.6, 1.6, RED);
  // Fixed two-line break keeps the death toll on the second line.
  const headA = "Gunmen kill 8 at Pakistan mine;";
  const headB = "3 foreigners dead";
  const headSize = Math.min(
    fitSize(headA, iw, 36, TRACK, 26),
    fitSize(headB, iw, 36, TRACK, 26),
  );
  drawText(ix, y + 68, headA, headSize, 1.65, TRACK, INK);
  drawText(ix, y + 110, headB, headSize, 1.65, TRACK, INK);
  drawWrapped(ix, y + 140, HERO.summary, iw, 19, 1.08, TRACK, 24, BODY);
}

function drawStories(): void {
  const top = 342;
  const rowH = 85;
  const railW = 96;
  const cx = M + railW;
  const cw = CW - railW;
  for (let i = 0; i < STORIES.length; i++) {
    const st = STORIES[i];
    const y = top + i * rowH;
    if (i > 0) fillRect(M, y - 5, CW, 2, RULE);
    drawText(M + 2, y + 30, st.num, 27, 1.8, TRACK, RED);
    const catSize = fitSize(st.category, railW - 8, 11.5, 0.5, 9);
    drawText(M + 2, y + 50, st.category, catSize, 1.5, 0.5, NAVY);
    drawText(M + 2, y + 65, st.source, 11, 1.25, 0.5, MUTED);
    const headSize = fitSize(st.headline, cw, 24.5, TRACK, 20);
    drawText(cx, y + 27, st.headline, headSize, 1.55, TRACK, INK);
    drawWrapped(cx, y + 52, st.summary, cw, 17.8, 1.05, TRACK, 23, BODY);
  }
}

function drawStrip(): void {
  const y = 860;
  const h = 148;
  fillRect(M, y, CW, h, NAVY);
  drawText(M + 20, y + 26, STRIP_TITLE, 16.5, 1.7, 2.2, GOLD);
  drawTextRight(W - M - 20, y + 26, "FIVE MORE HEADLINES", 12.5, 1.4, 1.6, GOLD);
  fillRect(M + 20, y + 34, CW - 40, 2, GOLD);
  let lineY = y + 54;
  for (const item of STRIP) {
    fillRect(M + 20, lineY - 9, 7, 7, GOLD);
    const size = fitSize(item, CW - 76, 16.8, 0.35, 13);
    drawText(M + 42, lineY, item, size, 1.15, 0.35, WHITE);
    lineY += 21.5;
  }
}

function render(): void {
  fillAll(PAPER);
  drawMasthead();
  drawHero();
  drawStories();
  drawStrip();
}

// ------------------------------------------------------------------
// Entry point. Arguments and working-directory contents are
// ignored; the only output is entry.png in the output directory.
// ------------------------------------------------------------------
function main(): void {
  render();
  const png = encodePng();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "entry.png"), png);
}

main();
