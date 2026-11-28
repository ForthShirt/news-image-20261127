#!/usr/bin/env node
// Entry for make.fun "Sum up 27 November's world news in one image" bounty
// Writes a news-summary PNG to /output/entry.png using only Node.js stdlib
// The program runs with no network; all content is embedded.

import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRaw } from 'node:zlib';

const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
if (!existsSync(OUT)) {
  try { mkdirSync(OUT, { recursive: true }); } catch { /* sandbox may already have it */ }
}

// ===== 5x7 bitmap font (uppercase, digits, punctuation) =====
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
};

// ===== Canvas =====
const W = 800;
const H = 800;
const px = new Uint8Array(W * H * 4); // RGBA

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

function drawText(x: number, y: number, text: string, r: number, g: number, b: number, scale = 3) {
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

// ===== Background =====
fillRect(0, 0, W, H, 240, 245, 250); // light blue-gray

// Title bar
fillRect(0, 0, W, 90, 20, 60, 100); // deep navy
fillRect(0, 90, W, 8, 200, 120, 40); // gold accent

drawText(40, 20, "WORLD NEWS", 255, 255, 255, 5);
drawText(40, 55, "Friday 27 November 2026", 255, 220, 120, 3);

// ===== News stories =====
const stories: Array<{title: string; detail: string; color: number[]}> = [
  {
    title: "US-IRAN WAR: Trump says 'victory at hand'",
    detail: "US disables ship breaching Iran blockade; two Italians killed in Kuwait drone strike",
    color: [200, 60, 60]
  },
  {
    title: "Russia-Ukraine: Zelenskyy warns of major attack",
    detail: "Trump urges Putin to pull back; Russia strikes Kyiv power grid",
    color: [180, 40, 40]
  },
  {
    title: "Oil prices surge on Middle East attacks",
    detail: "Brent hits $96/barrel; OPEC+ meets Sunday; Strait of Hormuz under threat",
    color: [160, 90, 20]
  },
  {
    title: "Kenya cult leader guilty of 123 deaths",
    detail: "Paul Mackenzie convicted in Shakahola Forest mass starvation case",
    color: [80, 100, 140]
  },
  {
    title: "UN: Hunger crisis in 16 global hotspots",
    detail: "Sudan famine risk; 383,000 displaced from Sudan's Kordofan region",
    color: [120, 80, 60]
  },
  {
    title: "Costa Rica denies entry to UN expert",
    detail: "Francesca Albanese barred at airport; UN rights chief objects",
    color: [60, 100, 140]
  },
  {
    title: "Egypt: Cairo fuel tanker crash kills 31",
    detail: "Highway fire after collision on evening rush hour",
    color: [100, 60, 60]
  },
];

let ty = 120;
for (const story of stories) {
  // Color block
  fillRect(40, ty + 5, 12, 12, story.color[0], story.color[1], story.color[2]);
  // Title
  drawText(60, ty, story.title, 30, 30, 30, 2);
  // Detail
  drawText(60, ty + 18, story.detail, 80, 80, 80, 2);
  ty += 42;
}

// Footer
fillRect(0, H - 40, W, 40, 200, 210, 190);
drawText(40, H - 25, "Sources: AP, Reuters, Al Jazeera, UN News, make.fun", 60, 60, 60, 2);
drawText(40, H - 8, "Generated 27 November 2026  |  make.fun bounty entry", 100, 100, 100, 1);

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
  lenBuf[0] = (data.length >>> 24) & 0xFF;
  lenBuf[1] = (data.length >>> 16) & 0xFF;
  lenBuf[2] = (data.length >>> 8) & 0xFF;
  lenBuf[3] = data.length & 0xFF;
  const typeBuf = new Uint8Array(type.split('').map(c => c.charCodeAt(0)));
  const crcInput = new Uint8Array(typeBuf.length + data.length);
  crcInput.set(typeBuf);
  crcInput.set(data, typeBuf.length);
  const crcVal = crc32(crcInput);
  const crcBuf = new Uint8Array(4);
  crcBuf[0] = (crcVal >>> 24) & 0xFF;
  crcBuf[1] = (crcVal >>> 16) & 0xFF;
  crcBuf[2] = (crcVal >>> 8) & 0xFF;
  crcBuf[3] = crcVal & 0xFF;
  return new Uint8Array([...lenBuf, ...typeBuf, ...data, ...crcBuf]);
}

function writePNG(w: number, h: number, pixels: Uint8Array): Uint8Array {
  // IHDR
  const ihdr = new Uint8Array(13);
  ihdr[0] = (w >>> 24) & 0xFF; ihdr[1] = (w >>> 16) & 0xFF; ihdr[2] = (w >>> 8) & 0xFF; ihdr[3] = w & 0xFF;
  ihdr[4] = (h >>> 24) & 0xFF; ihdr[5] = (h >>> 16) & 0xFF; ihdr[6] = (h >>> 8) & 0xFF; ihdr[7] = h & 0xFF;
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  // Build raw scanlines with filter byte 0
  const rowBytes = w * 4;
  const raw = new Uint8Array(h * (1 + rowBytes));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + rowBytes)] = 0; // filter: none
    for (let x = 0; x < rowBytes; x++) {
      raw[y * (1 + rowBytes) + 1 + x] = pixels[y * rowBytes + x];
    }
  }

  const compressed = deflateRaw(raw);

  const idat = chunk('IDAT', compressed);
  const iend = chunk('IEND', new Uint8Array(0));

  const sig = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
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
console.log("Done. News image ready.");
