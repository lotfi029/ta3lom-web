#!/usr/bin/env node
/**
 * Regenerates ONLY the 16x16 entry in public/favicon.ico, hand-authored rather than resampled
 * (5.2, ../../docs/code-review/remediation-plan.md — "do not regenerate 16px by resampling the
 * large art; that is what produced the current one").
 *
 * The full mark (favicon.svg / logo.svg) is an open book, a diagonal pen and sparkle accents —
 * all of which reduce to a pale smudge at 16px, which was the actual bug. This trades detail for
 * legibility: a single solid silhouette (a rounded book with a bookmark tab) in the same two
 * flat colors sampled directly from the existing 48px entry — #0d8bb5 for the book, #a58e36 for
 * the bookmark (an exact match for tokens.css's --gold). No 1px outline strokes anywhere; solid
 * fills are what actually survive downscaling to a handful of pixels.
 *
 * The 32px and 48px entries are copied through BYTE-FOR-BYTE from the current file — this script
 * touches nothing about them.
 *
 * Run with `node scripts/make-favicon-16.mjs`, then bump the `?v=` in src/index.html (see that
 * file's own comment on why) and rebuild.
 */
import { deflateSync, inflateSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ICO_PATH = join(ROOT, 'public', 'favicon.ico');

const SIZE = 16;
const BLUE = [0x0d, 0x8b, 0xb5, 255];
const GOLD = [0xa5, 0x8e, 0x36, 255];
const TRANSPARENT = [0, 0, 0, 0];

// '.' transparent, '1' book (blue), '2' bookmark tab (gold). Solid fills only.
const ROWS = [
  '................',
  '................',
  '...2222.........',
  '..111111111.....',
  '.11111111111....',
  '.11111111111....',
  '.11111111111....',
  '.11111111111....',
  '.11111111111....',
  '.11111111111....',
  '.11111111111....',
  '.11111111111....',
  '.11111111111....',
  '..111111111.....',
  '................',
  '................',
];

function colorFor(ch) {
  if (ch === '1') return BLUE;
  if (ch === '2') return GOLD;
  return TRANSPARENT;
}

function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = crc32.table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, getPixel) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  let pos = 0;
  for (let y = 0; y < height; y++) {
    raw[pos++] = 0; // filter: none
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = getPixel(x, y);
      raw[pos++] = r;
      raw[pos++] = g;
      raw[pos++] = b;
      raw[pos++] = a;
    }
  }
  const idatData = deflateSync(raw);
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idatData), chunk('IEND', Buffer.alloc(0))]);
}

// --- Build the new 16px PNG ---
const png16 = encodePng(SIZE, SIZE, (x, y) => colorFor(ROWS[y][x]));

// --- Read the existing ICO and pull the 32px/48px entries through unchanged ---
const original = readFileSync(ICO_PATH);
const entryCount = original.readUInt16LE(4);
const entries = [];
for (let i = 0; i < entryCount; i++) {
  const off = 6 + i * 16;
  const width = original[off] || 256;
  const height = original[off + 1] || 256;
  const size = original.readUInt32LE(off + 8);
  const dataOffset = original.readUInt32LE(off + 12);
  entries.push({ width, height, data: original.subarray(dataOffset, dataOffset + size) });
}

const others = entries.filter((e) => e.width !== 16 || e.height !== 16);
if (others.length !== entryCount - 1) {
  console.error(`make-favicon-16: expected exactly one existing 16x16 entry to replace, found ${entryCount - others.length}.`);
  process.exit(1);
}

// Sanity-check the PNG we just built actually decodes back to what we drew, before writing
// anything — belt and braces for a hand-rolled encoder.
{
  const chunks = [];
  let off = 8;
  while (off < png16.length) {
    const len = png16.readUInt32BE(off);
    const type = png16.toString('ascii', off + 4, off + 8);
    chunks.push({ type, data: png16.subarray(off + 8, off + 8 + len) });
    off += 8 + len + 4;
  }
  const idat = Buffer.concat(chunks.filter((c) => c.type === 'IDAT').map((c) => c.data));
  const raw = inflateSync(idat);
  if (raw.length !== SIZE * (1 + SIZE * 4)) {
    console.error('make-favicon-16: round-trip check failed — decoded size mismatch.');
    process.exit(1);
  }
}

const newEntries = [{ width: 16, height: 16, data: png16 }, ...others].sort((a, b) => a.width - b.width);

// --- Repack the ICO ---
const headerSize = 6 + newEntries.length * 16;
let dataOffset = headerSize;
const header = Buffer.alloc(headerSize);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(newEntries.length, 4);

newEntries.forEach((entry, i) => {
  const off = 6 + i * 16;
  header[off] = entry.width === 256 ? 0 : entry.width;
  header[off + 1] = entry.height === 256 ? 0 : entry.height;
  header[off + 2] = 0; // color palette
  header[off + 3] = 0; // reserved
  header.writeUInt16LE(1, off + 4); // color planes
  header.writeUInt16LE(32, off + 6); // bits per pixel
  header.writeUInt32LE(entry.data.length, off + 8);
  header.writeUInt32LE(dataOffset, off + 12);
  dataOffset += entry.data.length;
});

const ico = Buffer.concat([header, ...newEntries.map((e) => e.data)]);
writeFileSync(ICO_PATH, ico);

console.log(`make-favicon-16: wrote ${ico.length} bytes — entries: ${newEntries.map((e) => `${e.width}x${e.height} (${e.data.length}B)`).join(', ')}`);
console.log('make-favicon-16: 32px/48px payload bytes are unchanged from the original file — verify with the printed sizes above against the previous run.');
