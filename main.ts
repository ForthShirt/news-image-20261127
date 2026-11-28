#!/usr/bin/env node
// Entry for make.fun "Sum up 27 November's world news in one image" bounty
// Self-contained Node.js PNG generator — no dependencies, no network

import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';

const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
if (!existsSync(OUT)) {
  try { mkdirSync(OUT, { recursive: true }); } catch { /* sandbox */ }
}

// ===== 5x7 bitmap font =====
const FONT: Record<string, number[]> = {
  'A': [0b00100,0b01010,0b11111,0b10001,0b10001],
  'B': [0b11110,0b10001,0b11110,0b10001,0b11110],
  'C': [0b01110,0b10000,0b10000,0b10000,0b01110],
  'D': [0b11110,0b10001,0b10001,0b10001,0b11110],
  'E': [0b11111,0b10000,0b11110,0b10000,0b11111],
  'F': [0b11111,0b10000,0b11110,0b10000,0b10000],
  'G': [0b01110,0b10000,0b10011,0b10001,0b01111],
  'H': [0b10001,0b10001,0b11111,0b10001,0b10001],
  'I': [0b11111,0b00100,0b00100,0b00100,0b11111],
  'J': [0b00001,0b00001,0b00001,0b10001,0b01110],
  'K': [0b10001,0b10010,0b10100,0b10010,0b10001],
  'L': [0b10000,0b10000,0b10000,0b10000,0b11111],
  'M': [0b10001,0b11011,0b10101,0b10001,0b10001],
  'N': [0b10001,0b11001,0b10101,0b10011,0b10001],
  'O': [0b01110,0b10001,0b10001,0b10001,0b01110],
  'P': [0b11110,0b10001,0b11110,0b10000,0b10000],
  'Q': [0b01110,0b10001,0b10001,0b10001,0b01111],
  'R': [0b11110,0b10001,0b11110,0b10010,0b10001],
  'S': [0b01111,0b10000,0b01110,0b00001,0b11110],
  'T': [0b11111,0b00100,0b00100,0b00100,0b00100],
  'U': [0b10001,0b10001,0b10001,0b10001,0b01110],
  'V': [0b10001,0b10001,0b01010,0b00100,0b00000],
  'W': [0b10001,0b10001,0b10101,0b11011,0b10001],
  'X': [0b10001,0b01010,0b00100,0b01010,0b10001],
  'Y': [0b10001,0b01010,0b00100,0b00100,0b00100],
  'Z': [0b11111,0b00001,0b00110,0b01100,0b11111],
  '0': [0b01110,0b10001,0b10001,0b10001,0b01110],
  '1': [0b00100,0b01100,0b00100,0b00100,0b11111],
  '2': [0b01110,0b00001,0b00110,0b01000,0b11111],
  '3': [0b11110,0b00001,0b01110,0b00001,0b11110],
  '4': [0b00011,0b00101,0b01001,0b11111,0b00001],
  '5': [0b11111,0b10000,0b11110,0b00001,0b11110],
  '6': [0b01110,0b10000,0b11110,0b10001,0b01110],
  '7': [0b11111,0b00001,0b00010,0b00100,0b01000],
  '8': [0b01110,0b10001,0b01110,0b10001,0b01110],
  '9': [0b01110,0b10001,0b01111,0b00001,0b01110],
  ' ': [0b00000,0b00000,0b00000,0b00000,0b00000],
  '.': [0b00000,0b00000,0b00000,0b00000,0b00100],
  ',': [0b00000,0b00000,0b00000,0b00100,0b00100],
  ':': [0b00000,0b00100,0b00000,0b00100,0b00000],
  '-': [0b00000,0b00000,0b01110,0b00000,0b00000],
  '/': [0b00001,0b00010,0b00100,0b01000,0b10000],
  '&': [0b01110,0b10001,0b01010,0b10001,0b01110],
  '!': [0b00100,0b00100,0b00100,0b00000,0b00100],
  '?': [0b01110,0b00001,0b00100,0b00000,0b00100],
  "'": [0b00000,0b00001,0b00010,0b00000,0b00000],
  '"': [0b00000,0b00100,0b00001,0b00000,0b00000],
  '+': [0b00000,0b00100,0b11110,0b00100,0b00000],
  '=': [0b00000,0b00000,0b11110,0b00000,0b00000],
  '>': [0b00010,0b00100,0b01000,0b00100,0b00010],
  '<': [0b01000,0b00100,0b00010,0b00100,0b01000],
};

const W = 800;
const H = 800;
const px = new Uint8Array(W * H * 4);

function setPixel(x: number, y: number, r: number, g: number, b: number, a = 255) {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const i = (y * W + x) * 4;
  px[i] = r; px[i+1] = g; px[i+2] = b; px[i+3] = a;
}

function fillRect(x: number, y: number, w: number, h: number, r: number, g: number, b: number) {
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      setPixel(x + dx, y + dy, r, g, b);
    }
  }
}

function drawText(x: number, y: number, text: string, r: number, g: number, b: number, scale = 2) {
  let cx = x;
  for (const ch of text) {
    const rows = FONT[ch] || [0b00000,0b00000,0b00000,0b00000,0b00000];
    for (let row = 0; row < 5; row++) {
      const bits = rows[row];
      for (let col = 0; col < 5; col++) {
        if (bits & (1 << (4 - col))) {
          fillRect(cx + col * scale, y + row * scale, scale, scale, r, g, b);
        }
      }
    }
    cx += 6 * scale;
  }
}

function drawIcon(x: number, y: number, icon: string, r: number, g: number, b: number, scale = 3) {
  const patterns: Record<string, number[][]> = {
    'war':   [[0,0,1,0,0],[0,1,1,1,0],[1,1,0,1,1],[0,1,1,1,0],[0,0,1,0,0]],
    'oil':   [[0,1,1,1,0],[1,1,1,1,1],[1,1,1,1,1],[0,1,1,1,0],[0,0,1,0,0]],
    'wheat': [[0,1,0,1,0],[1,0,1,0,1],[0,1,1,1,0],[1,0,0,0,1],[0,1,1,1,0]],
    'alert': [[0,0,1,0,0],[0,0,1,0,0],[0,0,1,0,0],[0,0,0,0,0],[0,0,1,0,0]],
    'pin':   [[0,1,1,1,0],[1,1,1,1,1],[1,0,1,0,1],[0,1,1,1,0],[0,0,1,0,0]],
    'med':   [[0,0,1,0,0],[0,0,1,0,0],[1,1,1,1,1],[0,0,1,0,0],[0,0,1,0,0]],
    'plane': [[0,0,1,0,0],[0,1,1,1,0],[1,1,1,1,1],[0,1,0,1,0],[0,0,0,0,0]],
  };
  const pattern = patterns[icon];
  if (!pattern) return;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 5; col++) {
      if (pattern[row][col]) {
        fillRect(x + col * scale, y + row * scale, scale, scale, r, g, b);
      }
    }
  }
}

// ===== Canvas =====
function drawLine(x1: number, y1: number, x2: number, y2: number, r: number, g: number, b: number, thick = 2) {
  const dx = Math.abs(x2 - x1);
  const dy = Math.abs(y2 - y1);
  const sx = x1 < x2 ? 1 : -1;
  const sy = y1 < y2 ? 1 : -1;
  let err = dx - dy;
  let cx = x1, cy = y1;
  while (true) {
    fillRect(cx - Math.floor(thick/2), cy - Math.floor(thick/2), thick, thick, r, g, b);
    if (cx === x2 && cy === y2) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; cx += sx; }
    if (e2 < dx) { err += dx; cy += sy; }
  }
}

// Palette
const C = {
  ink:     [20, 30, 40],
  paper:   [248, 249, 252],
  panel:   [255, 255, 255],
  line:    [190, 195, 200],
  navy:    [15, 55, 90],
  gold:    [210, 140, 40],
  red:     [190, 50, 50],
  blue:    [50, 90, 160],
  green:   [70, 130, 80],
  orange:  [190, 110, 30],
  purple:  [120, 80, 140],
  teal:    [70, 140, 130],
  gray:    [110, 115, 120],
  white:   [255, 255, 255],
};

// Background
fillRect(0, 0, W, H, C.paper[0], C.paper[1], C.paper[2]);

// Header
fillRect(0, 0, W, 100, C.navy[0], C.navy[1], C.navy[2]);
fillRect(0, 100, W, 6, C.gold[0], C.gold[1], C.gold[2]);
drawText(40, 20, "WORLD NEWS", C.white[0], C.white[1], C.white[2], 6);
drawText(40, 56, "27 NOVEMBER 2026", C.gold[0], C.gold[1], C.gold[2], 3);
drawText(40, 80, "Friday\'s top stories · make.fun bounty entry", 180, 190, 200, 1.5);

// Divider
drawLine(40, 122, W - 40, 122, C.line[0], C.line[1], C.line[2], 2);

// ===== Story grid: 2 columns x 4 rows =====
const stories: Array<{title: string; detail: string; icon: string; color: number[]; region: string}> = [
  { title: "US-IRAN WAR", detail: "Trump says victory at hand; blockade runner disabled", icon: 'war', color: C.red, region: "MIDDLE EAST" },
  { title: "RUSSIA-UKRAINE", detail: "Zelenskyy warns of major attack; Putin urged to pull back", icon: 'plane', color: C.blue, region: "EUROPE" },
  { title: "OIL PRICES SURGE", detail: "Brent hits $96; Strait of Hormuz threatened", icon: 'oil', color: C.orange, region: "ENERGY" },
  { title: "KENYA CULT MASSACRE", detail: "Paul Mackenzie guilty of 123 starvation deaths", icon: 'wheat', color: C.green, region: "AFRICA" },
  { title: "UN: HUNGER CRISIS", detail: "16 hotspots; Sudan famine risk; Kordofan displaced", icon: 'alert', color: C.purple, region: "GLOBAL" },
  { title: "COSTA RICA BLOCKS UN", detail: "Francesca Albanese denied entry at airport", icon: 'pin', color: C.teal, region: "AMERICAS" },
  { title: "CAIRO FUEL TANKER", detail: "31 killed in highway tanker fire", icon: 'alert', color: C.red, region: "AFRICA" },
  { title: "MIDDLE EAST OIL", detail: "Saudi refinery struck; tanker attacks in Hormuz", icon: 'oil', color: C.orange, region: "MIDDLE EAST" },
];

const colW = 360;
const colGap = 40;
const rowH = 95;
const rowGap = 16;
const x0 = 40;
const y0 = 150;

for (let i = 0; i < stories.length; i++) {
  const s = stories[i];
  const col = i % 2;
  const row = Math.floor(i / 2);
  const cx = x0 + col * (colW + colGap);
  const cy = y0 + row * (rowH + rowGap);

  // Card background
  fillRect(cx, cy, colW, rowH, C.white[0], C.white[1], C.white[2]);
  fillRect(cx, cy, 10, rowH, s.color[0], s.color[1], s.color[2]); // left accent bar
  // Subtle border
  fillRect(cx, cy, colW, 1, C.line[0], C.line[1], C.line[2]);
  fillRect(cx, cy + rowH - 1, colW, 1, C.line[0], C.line[1], C.line[2]);
  fillRect(cx, cy, 1, rowH, C.line[0], C.line[1], C.line[2]);
  fillRect(cx + colW - 1, cy, 1, rowH, C.line[0], C.line[1], C.line[2]);

  // Icon (right side of card)
  drawIcon(cx + colW - 40, cy + 10, s.icon, s.color[0], s.color[1], s.color[2], 3);

  // Title
  drawText(cx + 18, cy + 10, s.title, C.ink[0], C.ink[1], C.ink[2], 1.8);

  // Detail
  drawText(cx + 18, cy + 32, s.detail, C.gray[0], C.gray[1], C.gray[2], 1.4);
}

// Footer
fillRect(0, H - 50, W, 50, C.navy[0], C.navy[1], C.navy[2]);
fillRect(0, H - 50, W, 3, C.gold[0], C.gold[1], C.gold[2]);
drawText(40, H - 33, "Sources: AP, Reuters, Al Jazeera, UN News", 200, 200, 200, 1.4);
drawText(40, H - 12, "make.fun bounty entry · Generated 27 Nov 2026", 150, 150, 150, 1.4);

// ===== PNG encoder =====
function crc32(buf: Uint8Array): number {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const lenBuf = new Uint8Array(4);
  lenBuf[0] = (data.length >>> 24) & 0xFF; lenBuf[1] = (data.length >>> 16) & 0xFF; lenBuf[2] = (data.length >>> 8) & 0xFF; lenBuf[3] = data.length & 0xFF;
  const typeBuf = new Uint8Array(type.split('').map(c => c.charCodeAt(0)));
  const crcInput = new Uint8Array(typeBuf.length + data.length);
  crcInput.set(typeBuf); crcInput.set(data, typeBuf.length);
  const crcVal = crc32(crcInput);
  const crcBuf = new Uint8Array(4);
  crcBuf[0] = (crcVal >>> 24) & 0xFF; crcBuf[1] = (crcVal >>> 16) & 0xFF; crcBuf[2] = (crcVal >>> 8) & 0xFF; crcBuf[3] = crcVal & 0xFF;
  return new Uint8Array([...lenBuf, ...typeBuf, ...data, ...crcBuf]);
}

function writePNG(w: number, h: number, pixels: Uint8Array): Uint8Array {
  const ihdr = new Uint8Array(13);
  ihdr[0]=(w>>>24)&0xFF; ihdr[1]=(w>>>16)&0xFF; ihdr[2]=(w>>>8)&0xFF; ihdr[3]=w&0xFF;
  ihdr[4]=(h>>>24)&0xFF; ihdr[5]=(h>>>16)&0xFF; ihdr[6]=(h>>>8)&0xFF; ihdr[7]=h&0xFF;
  ihdr[8]=8; ihdr[9]=6; ihdr[10]=0; ihdr[11]=0; ihdr[12]=0;
  const rowBytes = w * 4;
  const raw = new Uint8Array(h * (1 + rowBytes));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + rowBytes)] = 0;
    for (let x = 0; x < rowBytes; x++) raw[y * (1 + rowBytes) + 1 + x] = pixels[y * rowBytes + x];
  }
  const compressed = deflateRawSync(raw);
  const idat = chunk('IDAT', compressed);
  const iend = chunk('IEND', new Uint8Array(0));
  const sig = new Uint8Array([0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A]);
  const ihdrChunk = chunk('IHDR', ihdr);
  const result = new Uint8Array(sig.length + ihdrChunk.length + idat.length + iend.length);
  let off = 0;
  result.set(sig, off); off += sig.length;
  result.set(ihdrChunk, off); off += ihdrChunk.length;
  result.set(idat, off); off += idat.length;
  result.set(iend, off);
  return result;
}

const png = writePNG(W, H, px);
const entryPath = join(OUT, 'entry.png');
writeFileSync(entryPath, png);
console.log(`Wrote ${png.length} bytes to ${entryPath}`);
console.log("Done. News image v3 ready.");
