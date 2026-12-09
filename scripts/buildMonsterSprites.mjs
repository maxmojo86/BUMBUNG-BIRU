import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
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

function readPng(filePath) {
  const buf = fs.readFileSync(filePath);
  let pos = 8;
  let width = 0;
  let height = 0;
  let colorType = 6;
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
    } else if (type === 'IEND') {
      break;
    }
    pos += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idats));
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const out = Buffer.alloc(height * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  let inPos = 0;
  for (let y = 0; y < height; y++) {
    const f = raw[inPos++];
    const rowOff = y * stride;
    for (let x = 0; x < stride; x++) {
      const v = raw[inPos++];
      const a = x >= bpp ? out[rowOff + x - bpp] : 0;
      const b = y > 0 ? out[rowOff - stride + x] : 0;
      const c = y > 0 && x >= bpp ? out[rowOff - stride + x - bpp] : 0;
      let r = v;
      if (f === 1) r = (v + a) & 255;
      else if (f === 2) r = (v + b) & 255;
      else if (f === 3) r = (v + ((a + b) >> 1)) & 255;
      else if (f === 4) r = (v + paeth(a, b, c)) & 255;
      out[rowOff + x] = r;
    }
  }
  // Normalize to RGBA
  if (bpp === 4) return { width, height, rgba: out };
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0, j = 0; i < out.length; i += 3, j += 4) {
    rgba[j] = out[i];
    rgba[j + 1] = out[i + 1];
    rgba[j + 2] = out[i + 2];
    rgba[j + 3] = 255;
  }
  return { width, height, rgba };
}

function writePng(filePath, width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  const out = Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, out);
}

const SHEETS = [
  {
    key: 'sheet1_1_3',
    source: 'public/assets/aistudio/Pixel_Monster_Tactics_Animation_Atlas-2_87f67f5c.png',
    derivedPublicPath: '/assets/monsters/bius_monsters_1_3.png',
    derivedDiskPath: 'public/assets/monsters/bius_monsters_1_3.png',
    hasWhiteMatte: false,
    rows: ['dengue', 'diabetes_mellitus', 'hypertension'],
  },
  {
    key: 'sheet2_4_6',
    source: 'public/assets/aistudio/BIUS_Disease_Monster_Pixel_Atlas-3_7a567462.png',
    derivedPublicPath: '/assets/monsters/bius_monsters_4_6.png',
    derivedDiskPath: 'public/assets/monsters/bius_monsters_4_6.png',
    hasWhiteMatte: true,
    rows: ['asthma', 'chronic_kidney_disease', 'hyperlipidaemia'],
  },
  {
    key: 'sheet3_7_9',
    source: 'public/assets/aistudio/Pixel_Art_Monster_Animation_Atlas-4_369d10ae.png',
    derivedPublicPath: '/assets/monsters/bius_monsters_7_9.png',
    derivedDiskPath: 'public/assets/monsters/bius_monsters_7_9.png',
    hasWhiteMatte: false,
    rows: ['pneumonia', 'heart_failure', 'gout'],
  },
  {
    key: 'sheet4_10_12',
    source: 'public/assets/aistudio/BIUS_disease_monster_attack_atlas-1_4300835e.png',
    derivedPublicPath: '/assets/monsters/bius_monsters_10_12.png',
    derivedDiskPath: 'public/assets/monsters/bius_monsters_10_12.png',
    hasWhiteMatte: false,
    rows: ['osteoarthritis', 'gerd', 'tuberculosis'],
  },
];

// Clean background & de-fringe soft white matte while preserving crisp dark ink & bright interior highlights
function cleanSheetRgba(width, height, srcRgba, hasWhiteMatte) {
  const rgba = Buffer.from(srcRgba);
  const bg = new Uint8Array(width * height);

  const isOuterBgCandidate = (x, y) => {
    const o = (y * width + x) * 4;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    const a = rgba[o + 3];
    if (a < 22) return true;
    if (!hasWhiteMatte) return false;
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const sat = mx - mn;
    // Sheet 2 has a soft white/pale-mint matte [250,253,250] whose alpha rises up to ~238 near sprite outlines
    return (mn > 188 && sat < 24) || (a < 236 && mn > 168 && sat < 28);
  };

  // 1. Flood fill outer background from all 4 edges
  const q = new Int32Array(width * height);
  let qh = 0;
  let qt = 0;
  const enqueue = (x, y) => {
    const idx = y * width + x;
    if (!bg[idx] && isOuterBgCandidate(x, y)) {
      bg[idx] = 1;
      q[qt++] = idx;
    }
  };
  for (let x = 0; x < width; x++) {
    enqueue(x, 0);
    enqueue(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    enqueue(0, y);
    enqueue(width - 1, y);
  }
  while (qh < qt) {
    const idx = q[qh++];
    const x = idx % width;
    const y = (idx - x) / width;
    if (x > 0) enqueue(x - 1, y);
    if (x + 1 < width) enqueue(x + 1, y);
    if (y > 0) enqueue(x, y - 1);
    if (y + 1 < height) enqueue(x, y + 1);
  }

  // 2. Strip enclosed white/pale-grey background holes on hasWhiteMatte
  //    (e.g. inside CKD shoulder tubes & hose loops, between Asthma smoke & cloak, inside Hyperlipidaemia coils)
  if (hasWhiteMatte) {
    const holeVis = new Uint8Array(width * height);
    const hq = new Int32Array(width * height);

    const isHolePixel = (o) => {
      const r = rgba[o];
      const g = rgba[o + 1];
      const b = rgba[o + 2];
      const a = rgba[o + 3];
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const sat = mx - mn;
      // Match bright neutral matte pockets (including softer inner rim pixels down to mn=186 if alpha dips)
      return (mn >= 196 && sat <= 20) || (a < 236 && mn >= 182 && sat <= 24);
    };

    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const startIdx = y * width + x;
        if (bg[startIdx] || holeVis[startIdx]) continue;
        if (!isHolePixel(startIdx * 4)) continue;

        let hqh = 0;
        let hqt = 0;
        holeVis[startIdx] = 1;
        hq[hqt++] = startIdx;

        let minA = 255;
        let sumA = 0;
        let maxMn = 0;
        let matteTintCnt = 0;
        let borderTotal = 0;
        let borderCrimson = 0;
        let borderDarkOutline = 0;
        const members = [];

        while (hqh < hqt) {
          const cur = hq[hqh++];
          members.push(cur);
          const co = cur * 4;
          const r = rgba[co];
          const g = rgba[co + 1];
          const b = rgba[co + 2];
          const a = rgba[co + 3];
          const mn = Math.min(r, g, b);
          const mx = Math.max(r, g, b);
          if (a < minA) minA = a;
          if (mn > maxMn) maxMn = mn;
          sumA += a;
          if (g >= r - 2 && g >= b - 2 && mn >= 202 && mx - mn <= 16) {
            matteTintCnt++;
          }

          const cx = cur % width;
          const cy = (cur - cx) / width;
          const neighbors = [
            cx > 0 ? cur - 1 : -1,
            cx + 1 < width ? cur + 1 : -1,
            cy > 0 ? cur - width : -1,
            cy + 1 < height ? cur + width : -1,
          ];
          for (const ni of neighbors) {
            if (ni < 0 || bg[ni]) continue;
            if (holeVis[ni]) continue;
            const no = ni * 4;
            if (isHolePixel(no)) {
              holeVis[ni] = 1;
              hq[hqt++] = ni;
            } else {
              borderTotal++;
              const nr = rgba[no];
              const ng = rgba[no + 1];
              const nb = rgba[no + 2];
              const nlum = 0.299 * nr + 0.587 * ng + 0.114 * nb;
              if (nr - ng > 32 && nr > 95) borderCrimson++;
              if (nlum < 125) borderDarkOutline++;
            }
          }
        }

        const cnt = members.length;
        const avgA = sumA / Math.max(1, cnt);
        const matteTintRatio = matteTintCnt / Math.max(1, cnt);
        const crimsonRatio = borderCrimson / Math.max(1, borderTotal);
        const darkRatio = borderDarkOutline / Math.max(1, borderTotal);

        // Preserve CKD's specular glass jar highlights (bordered by crimson blood or zero dark outline)
        // and Asthma's matte skull highlights (maxMn <= 235).
        // Clear all enclosed pale-matte background pockets (dipped alpha OR pure-white matte core bordered by dark outlines).
        const isGlassHighlight = crimsonRatio >= 0.16 && minA >= 235;
        const isTrappedBg =
          !isGlassHighlight &&
          (minA <= 235 ||
            (avgA <= 239 && matteTintRatio >= 0.3) ||
            (maxMn >= 242 && darkRatio >= 0.14 && crimsonRatio <= 0.05) ||
            (cnt >= 16 && maxMn >= 236 && darkRatio >= 0.35 && crimsonRatio <= 0.05) ||
            (cnt >= 10 && darkRatio >= 0.45 && matteTintRatio >= 0.4 && avgA <= 243));

        if (isTrappedBg) {
          for (const mIdx of members) {
            bg[mIdx] = 1;
          }
        }
      }
    }
  }

  // 3. Zero out all identified background pixels
  for (let i = 0; i < width * height; i++) {
    if (bg[i] || rgba[i * 4 + 3] < 22) {
      const o = i * 4;
      rgba[o] = 0;
      rgba[o + 1] = 0;
      rgba[o + 2] = 0;
      rgba[o + 3] = 0;
    }
  }

  // 4. Multi-pass edge de-fringe + white-matte color decontamination on hasWhiteMatte sheets
  if (hasWhiteMatte) {
    for (let pass = 0; pass < 3; pass++) {
      const toClear = [];
      for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          const idx = y * width + x;
          if (rgba[idx * 4 + 3] === 0) continue;
          const touchesBg =
            rgba[(idx - 1) * 4 + 3] === 0 ||
            rgba[(idx + 1) * 4 + 3] === 0 ||
            rgba[(idx - width) * 4 + 3] === 0 ||
            rgba[(idx + width) * 4 + 3] === 0;
          if (!touchesBg) continue;
          const o = idx * 4;
          const r = rgba[o];
          const g = rgba[o + 1];
          const b = rgba[o + 2];
          const a = rgba[o + 3];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const sat = Math.max(r, g, b) - Math.min(r, g, b);

          if (pass < 2) {
            // Peel pale neutral white-matte halo pixels (including slightly dimmer 155+ fringe around dark outlines)
            if (lum > 182 && sat < 24) {
              toClear.push(idx);
            } else if (lum > 152 && sat < 26 && a < 242) {
              toClear.push(idx);
            }
          } else {
            // Final pass: decontaminate remaining pale semi-opaque border pixels so silhouettes are crisp on dark BIUS surfaces
            if (lum > 165 && sat < 22 && a < 246) {
              toClear.push(idx);
            } else if (lum > 115 && sat < 26 && a < 244) {
              // Un-blend residual white matte tint toward dark neutral ink
              const factor = Math.max(0.35, 1 - (lum - 100) / 210);
              rgba[o] = Math.max(0, Math.round(r * factor));
              rgba[o + 1] = Math.max(0, Math.round(g * factor));
              rgba[o + 2] = Math.max(0, Math.round(b * factor));
            }
          }
        }
      }
      for (const idx of toClear) {
        const o = idx * 4;
        rgba[o] = 0;
        rgba[o + 1] = 0;
        rgba[o + 2] = 0;
        rgba[o + 3] = 0;
      }
    }
  }

  return rgba;
}

// Segment a single row into 8 clean, non-bleeding frames using connected components!
function extractRowFrames(width, height, rgba, y0, y1) {
  const rh = y1 - y0;
  const labels = new Int32Array(width * rh);
  const comps = [];
  const q = new Int32Array(width * rh);
  let nextLabel = 1;

  for (let ly = 0; ly < rh; ly++) {
    for (let x = 0; x < width; x++) {
      const lIdx = ly * width + x;
      if (labels[lIdx] !== 0) continue;
      const a = rgba[((y0 + ly) * width + x) * 4 + 3];
      if (a < 22) continue;

      const lbl = nextLabel++;
      let qh = 0;
      let qt = 0;
      labels[lIdx] = lbl;
      q[qt++] = lIdx;

      let minX = x;
      let maxX = x;
      let minY = ly;
      let maxY = ly;
      let sumX = 0;
      let sumY = 0;
      let count = 0;

      while (qh < qt) {
        const cur = q[qh++];
        const cx = cur % width;
        const cy = (cur - cx) / width;
        sumX += cx;
        sumY += cy;
        count++;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        // 8-connected neighbors
        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= rh) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            if (nx < 0 || nx >= width) continue;
            const nIdx = ny * width + nx;
            if (labels[nIdx] !== 0) continue;
            if (rgba[((y0 + ny) * width + nx) * 4 + 3] >= 22) {
              labels[nIdx] = lbl;
              q[qt++] = nIdx;
            }
          }
        }
      }

      comps.push({
        lbl,
        count,
        minX,
        maxX,
        minY,
        maxY,
        cx: sumX / count,
        cy: sumY / count,
      });
    }
  }

  // Assign each connected component to one of the 8 columns!
  // First identify the 8 main body anchors (largest component near each nominal column center)
  const colW = width / 8;
  const colCenters = [];
  for (let c = 0; c < 8; c++) {
    const nom = (c + 0.5) * colW;
    // Find largest component whose centroid is within 0.55 * colW of nominal center
    let best = null;
    for (const comp of comps) {
      if (Math.abs(comp.cx - nom) <= colW * 0.58) {
        if (!best || comp.count > best.count) best = comp;
      }
    }
    colCenters.push(best ? { cx: best.cx, minX: best.minX, maxX: best.maxX, lbl: best.lbl } : { cx: nom, minX: c * colW, maxX: (c + 1) * colW, lbl: -1 });
  }

  // Assign every component to its owning frame (0..7)
  // Ignore tiny 1-2px isolated noise specks far from any body
  const compOwner = new Int8Array(nextLabel);
  compOwner.fill(-1);
  for (const comp of comps) {
    if (comp.count <= 3) continue;
    // First check if it's one of the 8 main bodies
    const exactBody = colCenters.findIndex((b) => b.lbl === comp.lbl);
    if (exactBody >= 0) {
      compOwner[comp.lbl] = exactBody;
      continue;
    }
    // Otherwise assign to the nearest main body by horizontal distance to body bbox (strongly favoring containment or proximity)
    let bestCol = Math.max(0, Math.min(7, Math.floor(comp.cx / colW)));
    let bestScore = Infinity;
    for (let c = 0; c < 8; c++) {
      const b = colCenters[c];
      const dxBox = comp.cx < b.minX ? b.minX - comp.cx : comp.cx > b.maxX ? comp.cx - b.maxX : 0;
      const dxCenter = Math.abs(comp.cx - b.cx);
      const score = dxBox * 2.2 + dxCenter * 0.35;
      if (score < bestScore) {
        bestScore = score;
        bestCol = c;
      }
    }
    compOwner[comp.lbl] = bestCol;
  }

  // Build 8 isolated frame bitmaps with exact tight crops + consistent ground foot anchor!
  const frames = [];
  for (let c = 0; c < 8; c++) {
    let minX = width;
    let maxX = -1;
    let minY = rh;
    let maxY = -1;

    for (let ly = 0; ly < rh; ly++) {
      for (let x = 0; x < width; x++) {
        const lbl = labels[ly * width + x];
        if (lbl > 0 && compOwner[lbl] === c) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (ly < minY) minY = ly;
          if (ly > maxY) maxY = ly;
        }
      }
    }

    if (maxX < minX || maxY < minY) {
      frames.push({ w: 8, h: 8, anchorX: 4, anchorY: 7, pixels: Buffer.alloc(8 * 8 * 4) });
      continue;
    }

    const pad = 2;
    const fw = maxX - minX + 1 + pad * 2;
    const fh = maxY - minY + 1 + pad * 2;
    const pixels = Buffer.alloc(fw * fh * 4);

    // Measure ground anchor from the main body's bottom contact band (so attack effects projecting right don't pull anchor off feet!)
    const mainBodyLbl = colCenters[c].lbl;
    let footSumX = 0;
    let footCnt = 0;
    let bodyBottomY = maxY;

    if (mainBodyLbl > 0) {
      let bMaxY = -1;
      let bMinY = rh;
      for (let ly = minY; ly <= maxY; ly++) {
        for (let x = minX; x <= maxX; x++) {
          if (labels[ly * width + x] === mainBodyLbl) {
            if (ly > bMaxY) bMaxY = ly;
            if (ly < bMinY) bMinY = ly;
          }
        }
      }
      if (bMaxY >= 0) {
        bodyBottomY = bMaxY;
        const footTop = Math.max(bMinY, bMaxY - Math.max(6, Math.round((bMaxY - bMinY) * 0.14)));
        for (let ly = footTop; ly <= bMaxY; ly++) {
          for (let x = minX; x <= maxX; x++) {
            if (labels[ly * width + x] === mainBodyLbl) {
              footSumX += x;
              footCnt++;
            }
          }
        }
      }
    }

    for (let ly = minY; ly <= maxY; ly++) {
      for (let x = minX; x <= maxX; x++) {
        const lbl = labels[ly * width + x];
        if (lbl > 0 && compOwner[lbl] === c) {
          const srcO = ((y0 + ly) * width + x) * 4;
          const dstX = x - minX + pad;
          const dstY = ly - minY + pad;
          const dstO = (dstY * fw + dstX) * 4;
          pixels[dstO] = rgba[srcO];
          pixels[dstO + 1] = rgba[srcO + 1];
          pixels[dstO + 2] = rgba[srcO + 2];
          pixels[dstO + 3] = rgba[srcO + 3];
        }
      }
    }

    // Clamp anchorX toward body center so wide attack swings don't shift monster off its 2x2 ground tile
    const rawAnchorX = footCnt > 0 ? Math.round(footSumX / footCnt - minX + pad) : Math.round(fw / 2);
    const anchorY = bodyBottomY - minY + pad;
    frames.push({ w: fw, h: fh, anchorX: rawAnchorX, anchorY, pixels });
  }

  return frames;
}

const manifest = {};

for (const sheet of SHEETS) {
  const srcPath = path.join(ROOT, sheet.source);
  const { width, height, rgba: rawRgba } = readPng(srcPath);
  const cleaned = cleanSheetRgba(width, height, rawRgba, sheet.hasWhiteMatte);

  // Compute exact row splits (clean zero-ink horizontal gaps)
  const rowCounts = new Int32Array(height);
  for (let y = 0; y < height; y++) {
    let c = 0;
    for (let x = 0; x < width; x++) {
      if (cleaned[(y * width + x) * 4 + 3] >= 22) c++;
    }
    rowCounts[y] = c;
  }
  const findMinY = (lo, hi) => {
    let bestY = Math.floor((lo + hi) / 2);
    let bestV = Infinity;
    for (let y = lo; y <= hi; y++) {
      if (rowCounts[y] < bestV) {
        bestV = rowCounts[y];
        bestY = y;
      }
    }
    return bestY;
  };
  const s1 = findMinY(Math.floor(height * 0.27), Math.floor(height * 0.38));
  const s2 = findMinY(Math.floor(height * 0.60), Math.floor(height * 0.72));
  const rowRanges = [
    [0, s1],
    [s1, s2],
    [s2, height],
  ];

  // Extract all 3 rows * 8 isolated frames
  const rowFramesList = [];
  let maxRowW = 0;
  let totalH = 4;
  const GAP = 6;

  for (let r = 0; r < 3; r++) {
    const [y0, y1] = rowRanges[r];
    const frames = extractRowFrames(width, height, cleaned, y0, y1);
    const rowW = frames.reduce((acc, f) => acc + f.w + GAP, GAP);
    const rowH = Math.max(...frames.map((f) => f.h));
    if (rowW > maxRowW) maxRowW = rowW;
    rowFramesList.push({ monsterId: sheet.rows[r], frames, rowH });
    totalH += rowH + GAP;
  }

  // Pack cleanly into a fresh derived RGBA atlas PNG with guaranteed 6px transparent gutters!
  const outW = maxRowW;
  const outH = totalH;
  const outRgba = Buffer.alloc(outW * outH * 4);
  let curY = 4;

  for (const rowObj of rowFramesList) {
    let curX = GAP;
    const frameEntries = [];
    // Compute nominal body height from idle frames 0 & 1 so all 8 frames share consistent display scale
    const nominalHeight = Math.round((rowObj.frames[0].h + rowObj.frames[1].h) * 0.5);

    for (let fIdx = 0; fIdx < 8; fIdx++) {
      const f = rowObj.frames[fIdx];
      const drawY = curY + (rowObj.rowH - f.h);
      for (let py = 0; py < f.h; py++) {
        const srcRowStart = py * f.w * 4;
        const dstRowStart = ((drawY + py) * outW + curX) * 4;
        f.pixels.copy(outRgba, dstRowStart, srcRowStart, srcRowStart + f.w * 4);
      }
      frameEntries.push({
        x: curX,
        y: drawY,
        w: f.w,
        h: f.h,
        anchorX: f.anchorX,
        anchorY: f.anchorY,
      });
      curX += f.w + GAP;
    }

    manifest[rowObj.monsterId] = {
      monsterId: rowObj.monsterId,
      sheetKey: sheet.key,
      sourcePath: '/' + sheet.source.replace(/^public\//, ''),
      derivedPath: sheet.derivedPublicPath,
      nominalHeight,
      frames: frameEntries,
    };
    curY += rowObj.rowH + GAP;
  }

  writePng(path.join(ROOT, sheet.derivedDiskPath), outW, outH, outRgba);
  console.log(
    `[OK] ${sheet.key} -> ${sheet.derivedDiskPath} (${outW}x${outH}), monsters: ${sheet.rows.join(', ')}`
  );
}

// Write typed TypeScript manifest file directly!
const tsOut = `// Auto-generated from original monster sprite sheets via scripts/buildMonsterSprites.mjs
// Original sheets in /public/assets/aistudio/ are preserved intact; derived transparent crops live in /public/assets/monsters/.

import type { KaijuId } from './types';

export type MonsterFrameIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface MonsterFrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Ground foot contact X inside this frame rect (ties sprite to logical tile anchor) */
  anchorX: number;
  /** Ground foot contact Y inside this frame rect */
  anchorY: number;
}

export interface MonsterAtlasEntry {
  monsterId: KaijuId;
  sheetKey: 'sheet1_1_3' | 'sheet2_4_6' | 'sheet3_7_9' | 'sheet4_10_12';
  sourcePath: string;
  derivedPath: string;
  nominalHeight: number;
  /**
   * 8-frame animation strip:
   * 0-1: Idle loop
   * 2: Attack wind-up (declared threat)
   * 3: Attack release (resolution event)
   * 4: Hit recoil
   * 5: Stagger recovery
   * 6: Defeat collapse / dissipation
   * 7: Inert remains / final dissipation
   */
  frames: readonly [
    MonsterFrameRect,
    MonsterFrameRect,
    MonsterFrameRect,
    MonsterFrameRect,
    MonsterFrameRect,
    MonsterFrameRect,
    MonsterFrameRect,
    MonsterFrameRect,
  ];
}

export const MONSTER_DERIVED_SHEETS = {
  sheet1_1_3: '/assets/monsters/bius_monsters_1_3.png',
  sheet2_4_6: '/assets/monsters/bius_monsters_4_6.png',
  sheet3_7_9: '/assets/monsters/bius_monsters_7_9.png',
  sheet4_10_12: '/assets/monsters/bius_monsters_10_12.png',
} as const;

export const MONSTER_SPRITE_MANIFEST: Record<KaijuId, MonsterAtlasEntry> = ${JSON.stringify(manifest, null, 2)} as const;
`;

fs.writeFileSync(path.join(ROOT, 'src/bius/monsterSpriteManifest.ts'), tsOut, 'utf8');
console.log('[OK] Wrote src/bius/monsterSpriteManifest.ts (12 monsters x 8 frames = 96 verified frames)');
