import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const SRC_PATH = path.join(ROOT, 'public/assets/aistudio/BUMBUNG_BIRU_mode_selection_atlas_72c5dfd6.png');
const OUT_DIR = path.join(ROOT, 'public/assets/ui');
fs.mkdirSync(OUT_DIR, { recursive: true });

function readPng(filePath) {
  const buf = fs.readFileSync(filePath);
  let pos = 8;
  let width = 0;
  let height = 0;
  let colorType = 0;
  const idats = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      colorType = data[9];
    } else if (type === 'IDAT') {
      idats.push(data);
    } else if (type === 'IEND') break;
    pos += 12 + len;
  }
  const bpp = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idats));
  const stride = width * bpp;
  const out = Buffer.alloc(width * height * 4);
  let prev = Buffer.alloc(stride);
  let cur = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      let v = row[i];
      if (f === 1) v = (v + a) & 255;
      else if (f === 2) v = (v + b) & 255;
      else if (f === 3) v = (v + ((a + b) >> 1)) & 255;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        v = (v + pr) & 255;
      }
      cur[i] = v;
    }
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      out[o] = cur[x * bpp];
      out[o + 1] = cur[x * bpp + 1];
      out[o + 2] = cur[x * bpp + 2];
      out[o + 3] = bpp === 4 ? cur[x * bpp + 3] : 255;
    }
    const tmp = prev;
    prev = cur;
    cur = tmp;
  }
  return { width, height, rgba: out };
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function writePng(filePath, width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  fs.writeFileSync(
    filePath,
    Buffer.concat([sig, makeChunk('IHDR', ihdr), makeChunk('IDAT', idat), makeChunk('IEND', Buffer.alloc(0))])
  );
}

const atlas = readPng(SRC_PATH);
const { width, height, rgba } = atlas;

// Clean any faint alpha<=1 dust while preserving smooth outer glow (alpha >= 2)
const rowCounts = new Int32Array(height);
const colCounts = new Int32Array(width);
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const a = rgba[(y * width + x) * 4 + 3];
    if (a >= 3) {
      rowCounts[y]++;
      colCounts[x]++;
    }
  }
}

function findBands(arr, minCount = 5) {
  const bands = [];
  let inBand = false;
  let start = 0;
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] >= minCount && !inBand) {
      inBand = true;
      start = i;
    } else if (arr[i] < minCount && inBand) {
      inBand = false;
      bands.push([start, i - 1]);
    }
  }
  if (inBand) bands.push([start, arr.length - 1]);
  return bands;
}

const rowBands = findBands(rowCounts, 5);
const colBands = findBands(colCounts, 5);
if (rowBands.length !== 2 || colBands.length !== 3) {
  throw new Error(`Expected 2x3 mode card grid, found ${rowBands.length}x${colBands.length}`);
}

const CARDS = [
  { r: 0, c: 0, name: 'mode_classic_default' },
  { r: 1, c: 0, name: 'mode_classic_active' },
  { r: 0, c: 1, name: 'mode_bius_locked' },
  { r: 1, c: 1, name: 'mode_bius_unlocked' },
  { r: 0, c: 2, name: 'mode_survive_default' },
  { r: 1, c: 2, name: 'mode_survive_active' },
];

// Measure exact glow + opaque core bounds per card
const measured = CARDS.map((card) => {
  const [y0, y1] = rowBands[card.r];
  const [x0, x1] = colBands[card.c];
  let minX = width, maxX = -1, minY = height, maxY = -1;
  let coreMinX = width, coreMaxX = -1, coreMinY = height, coreMaxY = -1;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const a = rgba[(y * width + x) * 4 + 3];
      if (a >= 2) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      if (a >= 200) {
        if (x < coreMinX) coreMinX = x;
        if (x > coreMaxX) coreMaxX = x;
        if (y < coreMinY) coreMinY = y;
        if (y > coreMaxY) coreMaxY = y;
      }
    }
  }
  // Include 2px soft margin around outer glow (clamped inside band)
  const gx0 = Math.max(x0, minX - 2);
  const gx1 = Math.min(x1, maxX + 2);
  const gy0 = Math.max(y0, minY - 2);
  const gy1 = Math.min(y1, maxY + 2);
  const coreCx = (coreMinX + coreMaxX) / 2;
  const coreCy = (coreMinY + coreMaxY) / 2;
  return {
    ...card,
    gx0,
    gx1,
    gy0,
    gy1,
    gw: gx1 - gx0 + 1,
    gh: gy1 - gy0 + 1,
    coreCx,
    coreCy,
    leftSpan: Math.ceil(coreCx - gx0),
    rightSpan: Math.ceil(gx1 - coreCx),
    topSpan: Math.ceil(coreCy - gy0),
    botSpan: Math.ceil(gy1 - coreCy),
  };
});

// Uniform output canvas centered on every card's opaque bevel frame center so
// default/hover/locked/unlocked states align to the pixel with zero shift & zero clipped glow!
const halfW = Math.max(...measured.map((m) => Math.max(m.leftSpan, m.rightSpan))) + 2;
const halfH = Math.max(...measured.map((m) => Math.max(m.topSpan, m.botSpan))) + 2;
const OUT_W = halfW * 2;
const OUT_H = halfH * 2;

for (const m of measured) {
  const out = Buffer.alloc(OUT_W * OUT_H * 4);
  const offX = Math.round(halfW - m.coreCx);
  const offY = Math.round(halfH - m.coreCy);
  for (let y = m.gy0; y <= m.gy1; y++) {
    const dy = y + offY;
    if (dy < 0 || dy >= OUT_H) continue;
    for (let x = m.gx0; x <= m.gx1; x++) {
      const dx = x + offX;
      if (dx < 0 || dx >= OUT_W) continue;
      const sO = (y * width + x) * 4;
      const a = rgba[sO + 3];
      if (a < 2) continue;
      const dO = (dy * OUT_W + dx) * 4;
      out[dO] = rgba[sO];
      out[dO + 1] = rgba[sO + 1];
      out[dO + 2] = rgba[sO + 2];
      out[dO + 3] = a;
    }
  }
  const outFile = path.join(OUT_DIR, `${m.name}.png`);
  writePng(outFile, OUT_W, OUT_H, out);
  console.log(`[OK] ${m.name}.png (${OUT_W}x${OUT_H}, src=${m.gx0},${m.gy0} ${m.gw}x${m.gh})`);
}
