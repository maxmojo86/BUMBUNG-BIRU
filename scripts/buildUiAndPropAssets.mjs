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
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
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

function cleanDustAlpha(rgba, minAlpha = 18) {
  const out = Buffer.from(rgba);
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] < minAlpha) {
      out[i] = 0;
      out[i + 1] = 0;
      out[i + 2] = 0;
      out[i + 3] = 0;
    }
  }
  return out;
}

function cropRegionTight(srcW, srcH, srcRgba, x0, y0, x1, y1, alphaThresh = 12, pad = 2) {
  let minX = x1;
  let maxX = x0 - 1;
  let minY = y1;
  let maxY = y0 - 1;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      if (srcRgba[(y * srcW + x) * 4 + 3] >= alphaThresh) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    return { w: 4, h: 4, rgba: Buffer.alloc(4 * 4 * 4) };
  }
  const fw = maxX - minX + 1 + pad * 2;
  const fh = maxY - minY + 1 + pad * 2;
  const out = Buffer.alloc(fw * fh * 4);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const srcO = (y * srcW + x) * 4;
      const dstO = ((y - minY + pad) * fw + (x - minX + pad)) * 4;
      out[dstO] = srcRgba[srcO];
      out[dstO + 1] = srcRgba[srcO + 1];
      out[dstO + 2] = srcRgba[srcO + 2];
      out[dstO + 3] = srcRgba[srcO + 3];
    }
  }
  return { w: fw, h: fh, rgba: out };
}

// Segment a full sheet into R x C isolated sprites using 8-connected components
function extractGridConnected(width, height, rgba, rows, cols, alphaThresh = 24, pad = 2) {
  const labels = new Int32Array(width * height);
  const comps = [];
  const q = new Int32Array(width * height);
  let nextLabel = 1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (labels[idx] !== 0) continue;
      if (rgba[idx * 4 + 3] < alphaThresh) continue;

      const lbl = nextLabel++;
      let qh = 0;
      let qt = 0;
      labels[idx] = lbl;
      q[qt++] = idx;

      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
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

        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            if (nx < 0 || nx >= width) continue;
            const nIdx = ny * width + nx;
            if (labels[nIdx] !== 0) continue;
            if (rgba[nIdx * 4 + 3] >= alphaThresh) {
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

  const cellW = width / cols;
  const cellH = height / rows;

  // Identify main anchor component for each cell (r, c)
  const anchors = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const nomX = (c + 0.5) * cellW;
      const nomY = (r + 0.5) * cellH;
      let best = null;
      for (const comp of comps) {
        if (
          Math.abs(comp.cx - nomX) <= cellW * 0.55 &&
          Math.abs(comp.cy - nomY) <= cellH * 0.55
        ) {
          if (!best || comp.count > best.count) best = comp;
        }
      }
      anchors.push({
        cellIdx: r * cols + c,
        r,
        c,
        cx: best ? best.cx : nomX,
        cy: best ? best.cy : nomY,
        minX: best ? best.minX : c * cellW,
        maxX: best ? best.maxX : (c + 1) * cellW,
        minY: best ? best.minY : r * cellH,
        maxY: best ? best.maxY : (r + 1) * cellH,
        lbl: best ? best.lbl : -1,
      });
    }
  }

  const compOwner = new Int16Array(nextLabel);
  compOwner.fill(-1);

  for (const comp of comps) {
    if (comp.count <= 4) continue;
    const exact = anchors.find((a) => a.lbl === comp.lbl);
    if (exact) {
      compOwner[comp.lbl] = exact.cellIdx;
      continue;
    }
    let bestCell = 0;
    let bestScore = Infinity;
    for (const a of anchors) {
      const dxBox = comp.cx < a.minX ? a.minX - comp.cx : comp.cx > a.maxX ? comp.cx - a.maxX : 0;
      const dyBox = comp.cy < a.minY ? a.minY - comp.cy : comp.cy > a.maxY ? comp.cy - a.maxY : 0;
      const distC = Math.hypot(comp.cx - a.cx, comp.cy - a.cy);
      const score = (dxBox + dyBox) * 2.5 + distC * 0.4;
      if (score < bestScore) {
        bestScore = score;
        bestCell = a.cellIdx;
      }
    }
    compOwner[comp.lbl] = bestCell;
  }

  const cells = [];
  for (let cellIdx = 0; cellIdx < rows * cols; cellIdx++) {
    let minX = width;
    let maxX = -1;
    let minY = height;
    let maxY = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const lbl = labels[y * width + x];
        if (lbl > 0 && compOwner[lbl] === cellIdx) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) {
      cells.push({ w: 8, h: 8, anchorX: 4, anchorY: 7, rgba: Buffer.alloc(8 * 8 * 4) });
      continue;
    }

    // Dilate mask by 1px to preserve soft antialiased edge pixels around owned components
    const fw = maxX - minX + 1 + pad * 2;
    const fh = maxY - minY + 1 + pad * 2;
    const out = Buffer.alloc(fw * fh * 4);

    for (let y = Math.max(0, minY - 1); y <= Math.min(height - 1, maxY + 1); y++) {
      for (let x = Math.max(0, minX - 1); x <= Math.min(width - 1, maxX + 1); x++) {
        const lbl = labels[y * width + x];
        let owned = lbl > 0 && compOwner[lbl] === cellIdx;
        if (!owned && rgba[(y * width + x) * 4 + 3] > 0) {
          // Check 4-neighbors for owned component (antialiased fringe)
          const n1 = x > 0 ? labels[y * width + x - 1] : 0;
          const n2 = x + 1 < width ? labels[y * width + x + 1] : 0;
          const n3 = y > 0 ? labels[(y - 1) * width + x] : 0;
          const n4 = y + 1 < height ? labels[(y + 1) * width + x] : 0;
          if (
            (n1 > 0 && compOwner[n1] === cellIdx) ||
            (n2 > 0 && compOwner[n2] === cellIdx) ||
            (n3 > 0 && compOwner[n3] === cellIdx) ||
            (n4 > 0 && compOwner[n4] === cellIdx)
          ) {
            owned = true;
          }
        }
        if (owned) {
          const dstX = x - minX + pad;
          const dstY = y - minY + pad;
          if (dstX >= 0 && dstX < fw && dstY >= 0 && dstY < fh) {
            const srcO = (y * width + x) * 4;
            const dstO = (dstY * fw + dstX) * 4;
            out[dstO] = rgba[srcO];
            out[dstO + 1] = rgba[srcO + 1];
            out[dstO + 2] = rgba[srcO + 2];
            out[dstO + 3] = rgba[srcO + 3];
          }
        }
      }
    }

    // Measure ground anchor X & bottom Y from the bottom 18% contact band
    const bandTop = Math.max(minY, maxY - Math.max(8, Math.round((maxY - minY) * 0.16)));
    let footSumX = 0;
    let footCnt = 0;
    for (let y = bandTop; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const lbl = labels[y * width + x];
        if (lbl > 0 && compOwner[lbl] === cellIdx) {
          footSumX += x;
          footCnt++;
        }
      }
    }
    const anchorX = footCnt > 0 ? Math.round(footSumX / footCnt - minX + pad) : Math.round(fw / 2);
    // For isometric square pedestal props, the bottom vertex sits at maxY, so tile center is slightly above the bottom tip!
    const anchorY = maxY - minY + pad;
    cells.push({ w: fw, h: fh, anchorX, anchorY, rgba: out });
  }
  return cells;
}

// Create clean empty progress bar track by replicating the unfilled right-side interior column across the inner trough
function makeCleanEmptyProgressTrack(crop, theme) {
  const { w, h, rgba } = crop;
  const out = Buffer.from(rgba);
  // Sample column at x = Math.round(w * 0.80) (unfilled trough area)
  const sampleX = Math.round(w * 0.82);
  const innerLeft = Math.round(w * 0.025);
  const innerRight = Math.round(w * 0.96);
  const innerTop = Math.round(h * 0.18);
  const innerBot = Math.round(h * 0.82);

  for (let y = innerTop; y <= innerBot; y++) {
    const sO = (y * w + sampleX) * 4;
    const sr = rgba[sO];
    const sg = rgba[sO + 1];
    const sb = rgba[sO + 2];
    const sa = rgba[sO + 3];
    if (sa < 120) continue;
    for (let x = innerLeft; x <= innerRight; x++) {
      const o = (y * w + x) * 4;
      const r = out[o];
      const g = out[o + 1];
      const b = out[o + 2];
      const a = out[o + 3];
      if (a < 100) continue;
      const isBakedFill =
        theme === 'classic'
          ? g > r + 14 || b > r + 16
          : (b > r + 24 && g > r + 14) || (b > 110 && g > 95 && r < 85);
      if (isBakedFill) {
        out[o] = sr;
        out[o + 1] = sg;
        out[o + 2] = sb;
        out[o + 3] = sa;
      }
    }
  }
  return { w, h, rgba: out };
}

// ---------------------------------------------------------------------------
// 1. EXTRACT CLASSIC & BIUS TITLE LOGOS
// ---------------------------------------------------------------------------
console.log('1. Extracting title logos...');
const logoSrc = readPng(
  path.join(ROOT, 'public/assets/aistudio/Bumbung_Biru_classic_and_cybernetic_logo_atlas-4_9f1d00f1.png')
);
const logoClean = cleanDustAlpha(logoSrc.rgba, 12);
// Verified row bands: Classic [6..329], gap [330..345], BIUS [346..715]
const classicLogo = cropRegionTight(logoSrc.width, logoSrc.height, logoClean, 0, 0, logoSrc.width, 338, 14, 4);
const biusLogo = cropRegionTight(logoSrc.width, logoSrc.height, logoClean, 0, 338, logoSrc.width, logoSrc.height, 14, 4);
writePng(path.join(ROOT, 'public/assets/ui/logo_classic.png'), classicLogo.w, classicLogo.h, classicLogo.rgba);
writePng(path.join(ROOT, 'public/assets/ui/logo_bius.png'), biusLogo.w, biusLogo.h, biusLogo.rgba);
console.log(`   [OK] logo_classic.png (${classicLogo.w}x${classicLogo.h}), logo_bius.png (${biusLogo.w}x${biusLogo.h})`);

// ---------------------------------------------------------------------------
// 2. EXTRACT CLASSIC & BIUS UI SPRITES (5 BUTTON STATES + CHROME + 10 ICONS)
// ---------------------------------------------------------------------------
const UI_CELL_NAMES = [
  'btn_normal', 'btn_hover', 'btn_pressed', 'btn_focus', 'btn_disabled',
  'panel', 'tab', 'crest', 'bar_raw', 'circle_btn',
  'icon_calendar', 'icon_folder', 'icon_dice', 'icon_copy', 'icon_printer',
  'icon_play', 'icon_pause', 'icon_ff', 'icon_wrench', 'icon_emblem',
];

const uiOutputs = {};
for (const theme of ['classic', 'bius']) {
  console.log(`2. Extracting ${theme.toUpperCase()} UI atlas...`);
  const srcPath =
    theme === 'classic'
      ? path.join(ROOT, 'public/assets/aistudio/Classic_Malaysian_Clinic_UI_Sprite_Atlas-9_42a23b5a.png')
      : path.join(ROOT, 'public/assets/aistudio/BIUS_tactical-response_interface_sprite_atlas-8_497ba622.png');
  const src = readPng(srcPath);
  const cleaned = cleanDustAlpha(src.rgba, 14);
  const cells = extractGridConnected(src.width, src.height, cleaned, 4, 5, 18, 2);
  uiOutputs[theme] = {};

  for (let i = 0; i < UI_CELL_NAMES.length; i++) {
    const name = UI_CELL_NAMES[i];
    const cell = cells[i];
    if (name === 'bar_raw') {
      const emptyTrack = makeCleanEmptyProgressTrack(cell, theme);
      writePng(path.join(ROOT, `public/assets/ui/${theme}_bar_track.png`), emptyTrack.w, emptyTrack.h, emptyTrack.rgba);
      uiOutputs[theme].bar_track = emptyTrack;
    } else {
      writePng(path.join(ROOT, `public/assets/ui/${theme}_${name}.png`), cell.w, cell.h, cell.rgba);
      uiOutputs[theme][name] = cell;
    }
  }
  console.log(
    `   [OK] ${theme}: btn_normal=${cells[0].w}x${cells[0].h}, panel=${cells[5].w}x${cells[5].h}, bar_track=${uiOutputs[theme].bar_track.w}x${uiOutputs[theme].bar_track.h}`
  );
}

// ---------------------------------------------------------------------------
// 3. EXTRACT CLINIC PROP ATLASES FROM 3x (4x4) TRANSPARENT SHEETS & WRITE MANIFEST
// ---------------------------------------------------------------------------
const PROP_PAD = 2;

function extractStrict4x4(filePath, alphaThresh = 24, minComponentPixels = 500, pad = PROP_PAD) {
  const { width, height, rgba } = readPng(filePath);
  const labels = new Int32Array(width * height);
  const q = new Int32Array(width * height);
  const comps = [];
  let nextLabel = 1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (labels[idx] !== 0 || rgba[idx * 4 + 3] < alphaThresh) continue;
      const lbl = nextLabel++;
      let qh = 0;
      let qt = 0;
      labels[idx] = lbl;
      q[qt++] = idx;

      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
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

        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            if (nx < 0 || nx >= width) continue;
            const nIdx = ny * width + nx;
            if (labels[nIdx] === 0 && rgba[nIdx * 4 + 3] >= alphaThresh) {
              labels[nIdx] = lbl;
              q[qt++] = nIdx;
            }
          }
        }
      }
      if (count >= minComponentPixels) {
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
  }

  const cellW = width / 4;
  const cellH = height / 4;
  const cells = [];

  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const nomX = (c + 0.5) * cellW;
      const nomY = (r + 0.5) * cellH;
      let best = null;
      let bestDist = Infinity;
      for (const comp of comps) {
        const d = Math.hypot(comp.cx - nomX, comp.cy - nomY);
        if (d < bestDist) {
          bestDist = d;
          best = comp;
        }
      }
      if (!best) {
        throw new Error(`Missing component at r=${r}, c=${c} in ${filePath}`);
      }

      const cw = best.maxX - best.minX + 1;
      const ch = best.maxY - best.minY + 1;
      const fw = cw + pad * 2;
      const fh = ch + pad * 2;
      const out = Buffer.alloc(fw * fh * 4);

      for (let y = Math.max(0, best.minY - 1); y <= Math.min(height - 1, best.maxY + 1); y++) {
        for (let x = Math.max(0, best.minX - 1); x <= Math.min(width - 1, best.maxX + 1); x++) {
          const idx = y * width + x;
          let owned = labels[idx] === best.lbl;
          if (!owned && rgba[idx * 4 + 3] >= 12) {
            const n1 = x > 0 ? labels[idx - 1] : 0;
            const n2 = x + 1 < width ? labels[idx + 1] : 0;
            const n3 = y > 0 ? labels[idx - width] : 0;
            const n4 = y + 1 < height ? labels[idx + width] : 0;
            if (n1 === best.lbl || n2 === best.lbl || n3 === best.lbl || n4 === best.lbl) {
              owned = true;
            }
          }
          if (owned) {
            const dstX = x - best.minX + pad;
            const dstY = y - best.minY + pad;
            if (dstX >= 0 && dstX < fw && dstY >= 0 && dstY < fh) {
              const sO = idx * 4;
              const dO = (dstY * fw + dstX) * 4;
              out[dO] = rgba[sO];
              out[dO + 1] = rgba[sO + 1];
              out[dO + 2] = rgba[sO + 2];
              out[dO + 3] = rgba[sO + 3];
            }
          }
        }
      }

      cells.push({ r, c, w: fw, h: fh, pad, rgba: out });
    }
  }
  return cells;
}

/**
 * Verified floor contact points (actual feet, casters, or base corners — never overhanging
 * cushions, armrests, footrests, or cabinets) and authored floor-edge directions per crop.
 *
 * For rectilinear props:
 *   left  -> near follows authored slopeDown (> 0, aligned to +X = +0.5)
 *   near  -> right follows authored slopeUp  (< 0, aligned to -Y = -0.5)
 *   stretchY = 1 / (slopeDown - slopeUp)
 *   shearY   = 0.5 - stretchY * slopeDown
 *   Transform relative to ground pivot (anchorX, anchorY):
 *     x' = x
 *     y' = shearY * x + stretchY * y
 *
 * For rounded/radial stands (wall_fan, obs_monitor):
 *   rounded: true -> shearY = 0, stretchY = 1; calibrated ground contact centre & radial bounds.
 */
const PROP_GROUND_CALIBRATION = {
  registration_counter: {
    front: { left: [8, 252], near: [60, 278], right: [221, 219] },
    rear: { left: [15, 259], near: [45, 274], right: [231, 206] },
  },
  fast_reg_terminal: {
    front: { left: [5, 227], near: [59.5, 250.5], right: [146, 212] },
    rear: { left: [5, 225], near: [63.5, 251], right: [154, 210] },
  },
  consultation_desk: {
    front: { left: [17.5, 211], near: [72, 236], right: [223, 182] },
    rear: { left: [14.5, 207], near: [59.5, 229], right: [221, 172] },
  },
  vitals_trolley: {
    front: { left: [21.5, 255], near: [70, 278], right: [139.5, 251] },
    rear: { left: [15.5, 252], near: [68.5, 278], right: [135, 253] },
  },
  exam_bed: {
    front: { left: [16, 204], near: [72, 229], right: [233.5, 157] },
    rear: { left: [17, 191], near: [76.5, 218], right: [247, 143] },
  },
  obs_bed: {
    front: { left: [26, 206], near: [107, 239], right: [240, 174] },
    rear: { left: [17, 174], near: [100.5, 210], right: [244.5, 141] },
  },
  pharmacy_counter: {
    front: { left: [8, 259], near: [55.5, 285], right: [272, 220] },
    rear: { left: [16, 230], near: [63, 257], right: [256, 201] },
  },
  med_shelf: {
    front: { left: [12.5, 263], near: [48.5, 284], right: [164.5, 250] },
    rear: { left: [13, 264], near: [46, 284], right: [164.5, 248] },
  },
  queue_sign: {
    front: { left: [6, 240], near: [49.5, 259.5], right: [121, 232.5] },
    rear: { left: [7, 245.5], near: [44.5, 262], right: [122, 234.5] },
  },
  vending_machine: {
    front: { left: [18.5, 244], near: [57.5, 261], right: [161.5, 230] },
    rear: { left: [19.5, 245], near: [60.5, 264], right: [164, 230] },
  },
  recliner_chair: {
    // Verified chair frame feet (excludes extended overhanging footrest on front crop)
    front: { left: [21.5, 216], near: [100.5, 254], right: [202, 218.5] },
    rear: { left: [27.5, 205], near: [90, 234], right: [205.5, 201] },
  },
  wall_fan: {
    // Rounded circular pedestal stand — calibrated ground contact centre
    front: { rounded: true, anchor: [55.5, 264], left: [4, 264], near: [55.5, 284], right: [107, 264] },
    rear: { rounded: true, anchor: [84, 266], left: [34, 266], near: [84, 286], right: [134, 266] },
  },
  waste_bin: {
    front: { left: [15, 215], near: [78.5, 245], right: [154, 212] },
    rear: { left: [15, 219.5], near: [69, 246], right: [154, 213.5] },
  },
  mop_bucket: {
    front: { left: [33.5, 261], near: [81.5, 280], right: [162, 248] },
    rear: { left: [28, 248], near: [78.5, 269], right: [160, 234] },
  },
  bench_base: {
    // Verified tubular leg foot bottoms (actual rubber feet contact centers)
    front: { left: [17, 141], near: [83.5, 179], right: [213, 132] },
    rear: { left: [17.5, 140], near: [78, 172], right: [212.5, 124] },
  },
  rest_table: {
    front: { left: [20, 170], near: [92, 206], right: [171, 164] },
    rear: { left: [18, 172], near: [88, 208], right: [170, 163] },
  },
  obs_monitor: {
    // Rounded 5-star caster rolling stand — calibrated ground contact hub
    front: { rounded: true, anchor: [58.5, 250], left: [4, 250], near: [58.5, 275], right: [113, 250] },
    rear: { rounded: true, anchor: [67.5, 249], left: [16, 249], near: [67.5, 273], right: [119, 249] },
  },
  bius_console: {
    front: { left: [20.5, 247], near: [78, 274], right: [166.5, 247] },
    rear: { left: [25, 246], near: [74.5, 274], right: [162, 248] },
  },
  bius_beacon: {
    front: { left: [21, 212], near: [60, 233], right: [141, 207] },
    rear: { left: [20, 210], near: [61.5, 233], right: [141, 205] },
  },
  waiting_bench: {
    front: { left: [15.5, 207], near: [82, 243], right: [190.5, 192] },
    rear: { left: [17.5, 195], near: [72, 231], right: [193, 184] },
  },
};

function round4(n) {
  return Math.round(n * 10000) / 10000;
}

function computeFloorPlateMetrics(cal) {
  const { left, near, right, rounded, anchor } = cal;
  const anchorX = rounded && anchor ? anchor[0] : round4((left[0] + right[0]) / 2);
  const anchorY = rounded && anchor ? anchor[1] : round4((left[1] + right[1]) / 2);

  let slopeDown;
  let slopeUp;
  let stretchY = 1;
  let shearY = 0;

  if (!rounded) {
    slopeDown = (near[1] - left[1]) / (near[0] - left[0]);
    slopeUp = (right[1] - near[1]) / (right[0] - near[0]);
    stretchY = 1 / (slopeDown - slopeUp);
    shearY = 0.5 - stretchY * slopeDown;
  }

  const far = [left[0] + right[0] - near[0], left[1] + right[1] - near[1]];
  const transformedExtent = ([cx, cy]) => {
    const rx = cx - anchorX;
    const ry = cy - anchorY;
    const tx = rx;
    const ty = shearY * rx + stretchY * ry;
    return Math.abs(tx) / 34 + Math.abs(ty) / 17;
  };
  const rawMaxExtent = Math.max(
    transformedExtent(left),
    transformedExtent(right),
    transformedExtent(near),
    transformedExtent(far)
  );
  const maxExtent = Math.ceil(rawMaxExtent * 10000) / 10000;

  return {
    anchorX,
    anchorY,
    maxExtent,
    rounded: Boolean(rounded),
    slopeDown: slopeDown !== undefined ? round4(slopeDown) : undefined,
    slopeUp: slopeUp !== undefined ? round4(slopeUp) : undefined,
    shearY: round4(shearY),
    stretchY: round4(stretchY),
    floorPlate: { left, right, near },
  };
}

function measureFloorPlateFromCrop(cell, propId, view) {
  const calibrated = PROP_GROUND_CALIBRATION[propId]?.[view];
  if (calibrated) {
    return computeFloorPlateMetrics(calibrated);
  }
  // Structural / non-furniture crops (clinic_door, half_wall, floor_tile, bench_backrest)
  const { w, h } = cell;
  return {
    anchorX: Math.round((w / 2) * 10) / 10,
    anchorY: Math.round((h * 0.85) * 10) / 10,
    maxExtent: Math.ceil((w / 68) * 10000) / 10000,
    rounded: false,
    shearY: 0,
    stretchY: 1,
    floorPlate: { left: [0, Math.round(h * 0.85)], right: [w, Math.round(h * 0.85)], near: [Math.round(w / 2), h] },
  };
}

console.log('3. Extracting 3 new 4x4 clinic prop sheets (Service, Waiting Room, Utility)...');
const serviceCells = extractStrict4x4(
  path.join(ROOT, 'public/assets/aistudio/Transparent_clinic_furniture_sprite_atlas_de4e00b7.png')
);
const waitingCells = extractStrict4x4(
  path.join(ROOT, 'public/assets/aistudio/BUMBUNG_BIRU_Waiting_Room_Sprites_3682e88d.png')
);
const utilityCells = extractStrict4x4(
  path.join(ROOT, 'public/assets/aistudio/Bumbung_Biru_Clinic_Sprite_Atlas_68236452.png')
);

// 24 paired entries: each maps cleanly to front/rear slots across the packed sheets
const PROP_PAIR_SOURCES = [
  // Service sheet (R1..R4)
  { id: 'registration_counter', front: serviceCells[0], rear: serviceCells[1] },
  { id: 'fast_reg_terminal', front: serviceCells[2], rear: serviceCells[3] },
  { id: 'consultation_desk', front: serviceCells[4], rear: serviceCells[5] },
  { id: 'vitals_trolley', front: serviceCells[6], rear: serviceCells[7] },
  { id: 'exam_bed', front: serviceCells[8], rear: serviceCells[9] },
  { id: 'obs_bed', front: serviceCells[10], rear: serviceCells[11] },
  { id: 'pharmacy_counter', front: serviceCells[12], rear: serviceCells[13] },
  { id: 'med_shelf', front: serviceCells[14], rear: serviceCells[15] },
  // Waiting room sheet (R1..R4)
  { id: 'queue_sign', front: waitingCells[0], rear: waitingCells[1] },
  { id: 'vending_machine', front: waitingCells[2], rear: waitingCells[3] },
  { id: 'recliner_chair', front: waitingCells[4], rear: waitingCells[5] },
  { id: 'wall_fan', front: waitingCells[6], rear: waitingCells[7] },
  { id: 'waste_bin', front: waitingCells[8], rear: waitingCells[9] },
  { id: 'mop_bucket', front: waitingCells[10], rear: waitingCells[11] },
  { id: 'bench_base', front: waitingCells[12], rear: waitingCells[14] },
  { id: 'bench_backrest', front: waitingCells[13], rear: waitingCells[15] },
  // Utility sheet (R1..R4)
  { id: 'rest_table', front: utilityCells[0], rear: utilityCells[1] },
  { id: 'obs_monitor', front: utilityCells[2], rear: utilityCells[3] },
  { id: 'bius_console', front: utilityCells[4], rear: utilityCells[5] },
  { id: 'bius_beacon', front: utilityCells[6], rear: utilityCells[7] },
  // Construction art: front = +Y (V edge), rear = +X (H edge)
  { id: 'clinic_door', front: utilityCells[8], rear: utilityCells[9] },
  { id: 'half_wall', front: utilityCells[10], rear: utilityCells[11] },
  { id: 'floor_tile', front: utilityCells[12], rear: utilityCells[13] },
  { id: 'waiting_bench', front: utilityCells[14], rear: utilityCells[15] },
];

const propManifest = {
  frontSheetPath: '/assets/props/clinic_props_front.png',
  rearSheetPath: '/assets/props/clinic_props_rear.png',
  props: {},
};

const propSheetCache = {};

// Pack 24 sprites into 4 rows x 6 cols with 8px transparent gutters for each view
for (const view of ['front', 'rear']) {
  const COLS = 6;
  const ROWS = 4;
  const GAP = 8;
  let maxRowW = 0;
  let totalH = GAP;
  const rowMeta = [];

  for (let r = 0; r < ROWS; r++) {
    let rw = GAP;
    let rh = 0;
    for (let c = 0; c < COLS; c++) {
      const cell = PROP_PAIR_SOURCES[r * COLS + c][view];
      rw += cell.w + GAP;
      if (cell.h > rh) rh = cell.h;
    }
    if (rw > maxRowW) maxRowW = rw;
    rowMeta.push({ rw, rh });
    totalH += rh + GAP;
  }

  const outRgba = Buffer.alloc(maxRowW * totalH * 4);
  let curY = GAP;
  const packedCells = [];

  for (let r = 0; r < ROWS; r++) {
    let curX = GAP;
    for (let c = 0; c < COLS; c++) {
      const entry = PROP_PAIR_SOURCES[r * COLS + c];
      const cell = entry[view];
      const drawY = curY + (rowMeta[r].rh - cell.h);
      for (let py = 0; py < cell.h; py++) {
        const sO = py * cell.w * 4;
        const dO = ((drawY + py) * maxRowW + curX) * 4;
        cell.rgba.copy(outRgba, dO, sO, sO + cell.w * 4);
      }

      if (!propManifest.props[entry.id]) {
        propManifest.props[entry.id] = { id: entry.id };
      }

      const metrics = measureFloorPlateFromCrop(cell, entry.id, view);
      const entryRect = {
        x: curX,
        y: drawY,
        w: cell.w,
        h: cell.h,
        anchorX: metrics.anchorX,
        anchorY: metrics.anchorY,
        maxExtent: metrics.maxExtent,
        shearY: metrics.shearY,
        stretchY: metrics.stretchY,
        floorPlate: metrics.floorPlate,
      };
      if (metrics.rounded) entryRect.rounded = true;
      if (metrics.slopeDown !== undefined) entryRect.slopeDown = metrics.slopeDown;
      if (metrics.slopeUp !== undefined) entryRect.slopeUp = metrics.slopeUp;
      propManifest.props[entry.id][view] = entryRect;
      packedCells.push(cell);
      curX += cell.w + GAP;
    }
    curY += rowMeta[r].rh + GAP;
  }

  const outDisk = path.join(ROOT, `public/assets/props/clinic_props_${view}.png`);
  writePng(outDisk, maxRowW, totalH, outRgba);
  propSheetCache[view] = { w: maxRowW, h: totalH, rgba: outRgba, cells: packedCells };
  console.log(`   [OK] clinic_props_${view}.png (${maxRowW}x${totalH}, 24 sprites)`);
}

// Calibrated dual-point socket/post anchors and cushion sitting point for Waiting Room Row 4 split bench parts
// All coordinates are verified in padded crop space relative to each crop's top-left corner.
const BENCH_SPRITE_MOUNT = {
  front: {
    // Verified silver U-socket seat points on bench_base.front: left [33.5, 48.0], right [135.5, 15.0]
    baseSockets: [
      [33.5, 48.0],
      [135.5, 15.0],
    ],
    // Verified silver backrest post bottoms on bench_backrest.front: left [40.5, 162.0], right [159.0, 119.0]
    backrestPosts: [
      [40.5, 162.0],
      [159.0, 119.0],
    ],
    // Verified blue cushion top-surface sitting centre on bench_base.front (where pelvis lands)
    cushionAnchor: [118.0, 68.0],
  },
  rear: {
    // Verified near-edge silver bracket seat points on bench_base.rear: left [101.5, 104.0], right [199.5, 68.0]
    baseSockets: [
      [101.5, 104.0],
      [199.5, 68.0],
    ],
    // Verified silver backrest post bottoms on bench_backrest.rear: left [44.0, 163.0], right [173.5, 119.0]
    backrestPosts: [
      [44.0, 163.0],
      [173.5, 119.0],
    ],
    // Verified blue cushion top-surface sitting centre on bench_base.rear (where pelvis lands)
    cushionAnchor: [116.0, 56.0],
  },
};

// Interior-only texture quads (strictly excluding baked dark borders, bevels, and blue trims!)
// Projected grid diamonds & wall quads provide the sole visible boundaries, trims, and thresholds.
const CONSTRUCTION_ART_QUADS = {
  wallPlusY: {
    // Interior cream plaster of half_wall.front (y cream at x=40 is [107..209], at x=175 is [50..150])
    interiorPlaster: {
      p1Bot: [170, 144],
      p2Bot: [46, 200],
      p1Top: [170, 58],
    },
  },
  wallPlusX: {
    // Interior cream plaster of half_wall.rear (y cream at x=40 is [52..149], at x=175 is [110..208])
    interiorPlaster: {
      p1Bot: [46, 143],
      p2Bot: [170, 200],
      p1Top: [46, 58],
    },
  },
  doorPlusY: {
    // Interior cream jamb faces of clinic_door.front (excludes dark outlines & blue bottom base)
    jamb0: {
      p1Bot: [172, 184],
      p2Bot: [154, 190],
      p1Top: [172, 26],
    },
    jamb1: {
      p1Bot: [30, 232],
      p2Bot: [12, 232],
      p1Top: [30, 64],
    },
    // Interior ribbed cobalt threshold strip of clinic_door.front (strictly inside sill bevels)
    threshold: {
      p1Bot: [148, 222],
      p2Bot: [36, 263],
      p1Top: [148, 212],
    },
  },
  doorPlusX: {
    // Interior cream jamb faces of clinic_door.rear (excludes dark outlines & blue bottom base)
    jamb0: {
      p1Bot: [12, 184],
      p2Bot: [30, 190],
      p1Top: [12, 26],
    },
    jamb1: {
      p1Bot: [154, 232],
      p2Bot: [171, 232],
      p1Top: [154, 64],
    },
    // Interior ribbed cobalt threshold strip of clinic_door.rear (strictly inside sill bevels)
    threshold: {
      p1Bot: [36, 222],
      p2Bot: [148, 263],
      p1Top: [36, 212],
    },
  },
  // Interior terrazzo diamond inset on floor_tile (253x157, baked outline ends at x=6/246, y=5/151)
  floorTileInsetX: 16,
  floorTileInsetY: 11,
};

// Write typed src/render/propSpriteManifest.ts
const propManifestTs = `// Auto-generated from supplied Service, Waiting Room & Utility 4x4 Sprite Atlases via scripts/buildUiAndPropAssets.mjs
// Originals in /public/assets/aistudio/ are preserved intact; derived clean RGBA packs live in /public/assets/props/.

import type { FixtureKind } from '../sim/types';

export type ClinicPropSpriteId =
  | 'registration_counter'
  | 'fast_reg_terminal'
  | 'consultation_desk'
  | 'vitals_trolley'
  | 'exam_bed'
  | 'obs_bed'
  | 'pharmacy_counter'
  | 'med_shelf'
  | 'queue_sign'
  | 'vending_machine'
  | 'recliner_chair'
  | 'wall_fan'
  | 'waste_bin'
  | 'mop_bucket'
  | 'bench_base'
  | 'bench_backrest'
  | 'rest_table'
  | 'obs_monitor'
  | 'bius_console'
  | 'bius_beacon'
  | 'clinic_door'
  | 'half_wall'
  | 'floor_tile'
  | 'waiting_bench';

export interface FloorPlateCorners {
  left: readonly [number, number];
  right: readonly [number, number];
  near: readonly [number, number];
}

export interface PropCropRect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Verified ground contact pivot X inside crop */
  anchorX: number;
  /** Verified ground contact pivot Y inside crop */
  anchorY: number;
  /** Max isometric diamond extent (|tx|/34 + |ty|/17) of the shear-corrected floor contact corners */
  maxExtent?: number;
  /** Vertical shear factor applied around ground pivot so floor edges match +/-0.5 grid slopes while posts stay vertical */
  shearY: number;
  /** Vertical scale factor applied around ground pivot so floor edges match +/-0.5 grid slopes */
  stretchY: number;
  /** True for rounded/radial stands calibrated by ground contact centre without rectangle-edge shear */
  rounded?: boolean;
  /** Authored downward floor edge slope (left -> near) before correction */
  slopeDown?: number;
  /** Authored upward floor edge slope (near -> right) before correction */
  slopeUp?: number;
  /** Verified left, right, and nearest floor contact points (feet, casters, or base corners) relative to crop top-left */
  floorPlate?: FloorPlateCorners;
}

export interface ClinicPropEntry {
  id: ClinicPropSpriteId;
  front: PropCropRect;
  rear: PropCropRect;
}

export interface FixtureSpriteBinding {
  propId: ClinicPropSpriteId;
  /** Target rendered width at zoom=1.0 in screen px (1 isometric tile = 68px wide x 34px tall) */
  displayWidthPx: number;
  /** Vertical alignment lift/drop in screen px at zoom=1.0 relative to tile centre (0 for floor-plate calibrated props) */
  offsetYPx: number;
}

export interface BenchMountCalibration {
  /** Verified [left, right] socket anchor points in the bench_base crop */
  baseSockets: readonly [readonly [number, number], readonly [number, number]];
  /** Verified [left, right] post bottom anchor points in the bench_backrest crop */
  backrestPosts: readonly [readonly [number, number], readonly [number, number]];
  /** Verified cushion top-surface sitting point in the bench_base crop */
  cushionAnchor: readonly [number, number];
}

export interface AffineSourceTri {
  p1Bot: readonly [number, number];
  p2Bot: readonly [number, number];
  p1Top: readonly [number, number];
}

export const CLINIC_PROP_SHEETS = {
  front: '${propManifest.frontSheetPath}',
  rear: '${propManifest.rearSheetPath}',
} as const;

export const CLINIC_PROP_MANIFEST: Record<ClinicPropSpriteId, ClinicPropEntry> = ${JSON.stringify(
  propManifest.props,
  null,
  2
)} as const;

export const BENCH_SPRITE_MOUNT: Record<'front' | 'rear', BenchMountCalibration> = ${JSON.stringify(
  BENCH_SPRITE_MOUNT,
  null,
  2
)} as const;

export const CONSTRUCTION_ART_QUADS = ${JSON.stringify(CONSTRUCTION_ART_QUADS, null, 2)} as const;

/**
 * Universal mapping from game FixtureKind to verified clinic prop sprites.
 * Sprite view & horizontal mirroring are derived directly from the fixture's rotated useOffset (GUNA tile):
 *   (+1, 0) -> front, flipX: false
 *   (0, +1) -> front, flipX: true
 *   (-1, 0) -> rear,  flipX: false
 *   (0, -1) -> rear,  flipX: true
 *
 * - Bench ('bench', 'backrest_bench') uses Waiting Room Row 4 split sprites ('bench_base' + 'bench_backrest')
 *   inside drawBenchParts so seated patients interleave cleanly between seat base and foreground backrest.
 * - Specialist & combination machines keep their color-coded malady procedural art
 *   so players can immediately tell each malady unit apart.
 */
export const FIXTURE_SPRITE_BINDINGS: Partial<Record<FixtureKind, FixtureSpriteBinding>> = {
  registration_desk: { propId: 'registration_counter', displayWidthPx: 58, offsetYPx: 0 },
  fast_reg_terminal: { propId: 'fast_reg_terminal', displayWidthPx: 36, offsetYPx: 0 },
  sign: { propId: 'queue_sign', displayWidthPx: 30, offsetYPx: 0 },
  vitals_trolley: { propId: 'vitals_trolley', displayWidthPx: 36, offsetYPx: 0 },
  vitals_monitor: { propId: 'vitals_trolley', displayWidthPx: 34, offsetYPx: 0 },
  consultation_desk: { propId: 'consultation_desk', displayWidthPx: 58, offsetYPx: 0 },
  screening_desk: { propId: 'consultation_desk', displayWidthPx: 54, offsetYPx: 0 },
  exam_bed: { propId: 'exam_bed', displayWidthPx: 58, offsetYPx: 0 },
  obs_bed: { propId: 'obs_bed', displayWidthPx: 58, offsetYPx: 0 },
  obs_monitor: { propId: 'obs_monitor', displayWidthPx: 32, offsetYPx: 0 },
  rest_table: { propId: 'rest_table', displayWidthPx: 46, offsetYPx: 0 },
  recliner_chair: { propId: 'recliner_chair', displayWidthPx: 50, offsetYPx: 0 },
  rest_chair: { propId: 'recliner_chair', displayWidthPx: 46, offsetYPx: 0 },
  extra_obs_chair: { propId: 'recliner_chair', displayWidthPx: 48, offsetYPx: 0 },
  med_shelf: { propId: 'med_shelf', displayWidthPx: 44, offsetYPx: 0 },
  prepack_med_rack: { propId: 'med_shelf', displayWidthPx: 46, offsetYPx: 0 },
  pharmacy_counter: { propId: 'pharmacy_counter', displayWidthPx: 60, offsetYPx: 0 },
  vending_machine: { propId: 'vending_machine', displayWidthPx: 44, offsetYPx: 0 },
  wall_fan: { propId: 'wall_fan', displayWidthPx: 32, offsetYPx: 0 },
  integrated_exam_set: { propId: 'bius_console', displayWidthPx: 44, offsetYPx: 0 },
};
`;

fs.writeFileSync(path.join(ROOT, 'src/render/propSpriteManifest.ts'), propManifestTs, 'utf8');
console.log('[OK] Wrote src/render/propSpriteManifest.ts');

// ---------------------------------------------------------------------------
// 4. GENERATE LIGHT + DARK VISUAL AUDIT CONTACT SHEET (/tmp/asset_audit_sheet.png)
// ---------------------------------------------------------------------------
function blitOver(dstW, dstH, dst, srcW, srcH, src, dx, dy, scale = 1) {
  const dw = Math.max(1, Math.round(srcW * scale));
  const dh = Math.max(1, Math.round(srcH * scale));
  for (let y = 0; y < dh; y++) {
    const ty = dy + y;
    if (ty < 0 || ty >= dstH) continue;
    const sy = Math.min(srcH - 1, Math.floor(y / scale));
    for (let x = 0; x < dw; x++) {
      const tx = dx + x;
      if (tx < 0 || tx >= dstW) continue;
      const sx = Math.min(srcW - 1, Math.floor(x / scale));
      const sO = (sy * srcW + sx) * 4;
      const sa = src[sO + 3] / 255;
      if (sa <= 0) continue;
      const dO = (ty * dstW + tx) * 4;
      dst[dO] = Math.round(src[sO] * sa + dst[dO] * (1 - sa));
      dst[dO + 1] = Math.round(src[sO + 1] * sa + dst[dO + 1] * (1 - sa));
      dst[dO + 2] = Math.round(src[sO + 2] * sa + dst[dO + 2] * (1 - sa));
      dst[dO + 3] = 255;
    }
  }
}

function fillRect(w, h, buf, x0, y0, rw, rh, r, g, b) {
  for (let y = Math.max(0, y0); y < Math.min(h, y0 + rh); y++) {
    for (let x = Math.max(0, x0); x < Math.min(w, x0 + rw); x++) {
      const o = (y * w + x) * 4;
      buf[o] = r;
      buf[o + 1] = g;
      buf[o + 2] = b;
      buf[o + 3] = 255;
    }
  }
}

const AW = 1600;
const AH = 1040;
const audit = Buffer.alloc(AW * AH * 4);
fillRect(AW, AH, audit, 0, 0, AW / 2, AH, 239, 236, 228);
fillRect(AW, AH, audit, AW / 2, 0, AW / 2, AH, 19, 31, 44);

blitOver(AW, AH, audit, classicLogo.w, classicLogo.h, classicLogo.rgba, 30, 20, 0.24);
blitOver(AW, AH, audit, biusLogo.w, biusLogo.h, biusLogo.rgba, 360, 18, 0.22);
blitOver(AW, AH, audit, classicLogo.w, classicLogo.h, classicLogo.rgba, 830, 20, 0.24);
blitOver(AW, AH, audit, biusLogo.w, biusLogo.h, biusLogo.rgba, 1160, 18, 0.22);

const btnKeys = ['btn_normal', 'btn_hover', 'btn_pressed', 'btn_focus', 'btn_disabled', 'bar_track'];
btnKeys.forEach((k, i) => {
  const c = uiOutputs.classic[k];
  const b = uiOutputs.bius[k];
  blitOver(AW, AH, audit, c.w, c.h, c.rgba, 24 + i * 124, 130, 0.36);
  blitOver(AW, AH, audit, b.w, b.h, b.rgba, 824 + i * 124, 130, 0.36);
  blitOver(AW, AH, audit, b.w, b.h, b.rgba, 24 + i * 124, 200, 0.36);
  blitOver(AW, AH, audit, c.w, c.h, c.rgba, 824 + i * 124, 200, 0.36);
});

for (let r = 0; r < 4; r++) {
  for (let c = 0; c < 6; c++) {
    const idx = r * 6 + c;
    const f = propSheetCache.front.cells[idx];
    const rr = propSheetCache.rear.cells[idx];
    const fScale = Math.min(110 / f.w, 120 / f.h);
    const rScale = Math.min(110 / rr.w, 120 / rr.h);
    blitOver(AW, AH, audit, f.w, f.h, f.rgba, 24 + c * 126, 290 + r * 180, fScale);
    blitOver(AW, AH, audit, rr.w, rr.h, rr.rgba, 824 + c * 126, 290 + r * 180, rScale);
  }
}

writePng('/tmp/asset_audit_sheet.png', AW, AH, audit);
console.log('[OK] Wrote /tmp/asset_audit_sheet.png for visual light/dark verification');

