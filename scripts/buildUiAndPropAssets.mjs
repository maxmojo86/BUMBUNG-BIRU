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
// 3. EXTRACT CLINIC PROP ATLASES (FRONT + REAR) & WRITE MANIFEST
// ---------------------------------------------------------------------------
const PROP_GRID_IDS = [
  'registration_counter', 'fast_reg_terminal', 'queue_sign', 'waiting_bench', 'wall_fan',
  'vitals_trolley', 'consultation_desk', 'exam_bed', 'obs_bed', 'recliner_chair',
  'med_shelf', 'pharmacy_counter', 'vending_machine', 'waste_bin', 'mop_bucket',
  'clinic_door', 'half_wall', 'floor_tile', 'bius_console', 'bius_beacon',
];

const CALIBRATED_FLOOR_PLATES = {
  registration_counter: {
    front: { left: [3, 177], right: [284, 170], near: [97, 218] },
    rear: { left: [3, 194], right: [280, 171], near: [73, 223] },
  },
  fast_reg_terminal: {
    front: { left: [3, 170], right: [167, 170], near: [71, 203] },
    rear: { left: [3, 184], right: [182, 182], near: [77, 215] },
  },
  queue_sign: {
    front: { left: [3, 188], right: [145, 185], near: [65, 213] },
    rear: { left: [5, 189], right: [151, 186], near: [62, 212] },
  },
  vitals_trolley: {
    front: { left: [3, 173], right: [205, 166], near: [63, 207] },
    rear: { left: [3, 172], right: [198, 167], near: [66, 201] },
  },
  consultation_desk: {
    front: { left: [3, 154], right: [278, 161], near: [122, 202] },
    rear: { left: [3, 151], right: [307, 148], near: [208, 190] },
  },
  exam_bed: {
    front: { left: [3, 169], right: [247, 150], near: [70, 202] },
    rear: { left: [3, 145], right: [262, 126], near: [75, 175] },
  },
  obs_bed: {
    front: { left: [10, 197], right: [265, 178], near: [92, 233] },
    rear: { left: [10, 179], right: [284, 159], near: [93, 212] },
  },
  recliner_chair: {
    front: { left: [3, 150], right: [244, 142], near: [103, 190] },
    rear: { left: [3, 157], right: [264, 149], near: [107, 190] },
  },
  med_shelf: {
    front: { left: [3, 193], right: [262, 181], near: [69, 224] },
    rear: { left: [3, 210], right: [258, 187], near: [61, 236] },
  },
  pharmacy_counter: {
    front: { left: [3, 201], right: [274, 188], near: [72, 234] },
    rear: { left: [3, 211], right: [291, 187], near: [69, 240] },
  },
  vending_machine: {
    front: { left: [3, 192], right: [208, 192], near: [73, 225] },
    rear: { left: [3, 211], right: [221, 199], near: [70, 240] },
  },
  bius_console: {
    front: { left: [3, 143], right: [228, 142], near: [84, 182] },
    rear: { left: [3, 144], right: [246, 147], near: [102, 186] },
  },
};

function computeFloorPlateMetrics(corners) {
  const anchorX = (corners.left[0] + corners.right[0]) / 2;
  const anchorY = (corners.left[1] + corners.right[1]) / 2;
  const extent = ([cx, cy]) => Math.abs(cx - anchorX) / 34 + Math.abs(cy - anchorY) / 17;
  const rawMaxExtent = Math.max(extent(corners.left), extent(corners.right), extent(corners.near));
  const maxExtent = Math.ceil(rawMaxExtent * 10000) / 10000;
  return { anchorX, anchorY, maxExtent, floorPlate: corners };
}

const propManifest = {
  frontSheetPath: '/assets/props/clinic_props_front.png',
  rearSheetPath: '/assets/props/clinic_props_rear.png',
  props: {},
};

const propSheetCache = {};

for (const view of ['front', 'rear']) {
  console.log(`3. Extracting clinic props (${view})...`);
  const srcPath =
    view === 'front'
      ? path.join(ROOT, 'public/assets/aistudio/Bumbung_Biru_Clinic_Sprite_Atlas-7_6af2eaf0.png')
      : path.join(ROOT, 'public/assets/aistudio/Bumbung_Biru_rear-view_prop_atlas_7d5d30aa.png');
  const src = readPng(srcPath);
  // Remove faint alpha<26 background haze while keeping clean edges
  const cleaned = cleanDustAlpha(src.rgba, 26);
  const cells = extractGridConnected(src.width, src.height, cleaned, 4, 5, 32, 2);

  // Pack 4 rows x 5 cols with clean 8px transparent gutters
  const GAP = 8;
  let maxRowW = 0;
  let totalH = GAP;
  const rowMeta = [];
  for (let r = 0; r < 4; r++) {
    let rw = GAP;
    let rh = 0;
    for (let c = 0; c < 5; c++) {
      const cell = cells[r * 5 + c];
      rw += cell.w + GAP;
      if (cell.h > rh) rh = cell.h;
    }
    if (rw > maxRowW) maxRowW = rw;
    rowMeta.push({ rw, rh });
    totalH += rh + GAP;
  }

  const outRgba = Buffer.alloc(maxRowW * totalH * 4);
  let curY = GAP;
  for (let r = 0; r < 4; r++) {
    let curX = GAP;
    for (let c = 0; c < 5; c++) {
      const idx = r * 5 + c;
      const propId = PROP_GRID_IDS[idx];
      const cell = cells[idx];
      const drawY = curY + (rowMeta[r].rh - cell.h);
      for (let py = 0; py < cell.h; py++) {
        const sO = py * cell.w * 4;
        const dO = ((drawY + py) * maxRowW + curX) * 4;
        cell.rgba.copy(outRgba, dO, sO, sO + cell.w * 4);
      }

      if (!propManifest.props[propId]) {
        propManifest.props[propId] = { id: propId };
      }

      const calCorners = CALIBRATED_FLOOR_PLATES[propId]?.[view];
      if (calCorners) {
        const metrics = computeFloorPlateMetrics(calCorners);
        propManifest.props[propId][view] = {
          x: curX,
          y: drawY,
          w: cell.w,
          h: cell.h,
          anchorX: metrics.anchorX,
          anchorY: metrics.anchorY,
          maxExtent: metrics.maxExtent,
          floorPlate: metrics.floorPlate,
        };
      } else {
        propManifest.props[propId][view] = {
          x: curX,
          y: drawY,
          w: cell.w,
          h: cell.h,
          anchorX: propId === 'wall_fan' ? Math.round(cell.w * 0.5) : cell.anchorX,
          anchorY: cell.anchorY,
        };
      }
      curX += cell.w + GAP;
    }
    curY += rowMeta[r].rh + GAP;
  }

  const outDisk = path.join(ROOT, `public/assets/props/clinic_props_${view}.png`);
  writePng(outDisk, maxRowW, totalH, outRgba);
  propSheetCache[view] = { w: maxRowW, h: totalH, rgba: outRgba, cells };
  console.log(`   [OK] clinic_props_${view}.png (${maxRowW}x${totalH})`);
}

// Write typed src/render/propSpriteManifest.ts
const propManifestTs = `// Auto-generated from supplied Front & Rear Clinic Prop Atlases via scripts/buildUiAndPropAssets.mjs
// Originals in /public/assets/aistudio/ are preserved intact; derived clean RGBA packs live in /public/assets/props/.

import type { FixtureKind, Rotation } from '../sim/types';

export type ClinicPropSpriteId =
  | 'registration_counter'
  | 'fast_reg_terminal'
  | 'queue_sign'
  | 'waiting_bench'
  | 'wall_fan'
  | 'vitals_trolley'
  | 'consultation_desk'
  | 'exam_bed'
  | 'obs_bed'
  | 'recliner_chair'
  | 'med_shelf'
  | 'pharmacy_counter'
  | 'vending_machine'
  | 'waste_bin'
  | 'mop_bucket'
  | 'clinic_door'
  | 'half_wall'
  | 'floor_tile'
  | 'bius_console'
  | 'bius_beacon';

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
  /** Calibrated floor-plate centre X inside crop (average of left & right plate corners) */
  anchorX: number;
  /** Calibrated floor-plate centre Y inside crop (average of left & right plate corners) */
  anchorY: number;
  /** Max isometric diamond extent (|dx|/34 + |dy|/17) of the calibrated floor-plate corners */
  maxExtent?: number;
  /** Calibrated left, right, and nearest floor-plate corners relative to crop top-left */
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
  /**
   * Explicit per-rotation sprite view & horizontal mirror mapping matching each fixture's useTile direction.
   * For useOffset (1, 0): rot 0 = +X (SE), rot 90 = +Y (SW), rot 180 = -X (NW), rot 270 = -Y (NE).
   * For useOffset (0, 1): rot 0 = +Y (SW), rot 90 = -X (NW), rot 180 = -Y (NE), rot 270 = +X (SE).
   */
  rotations: Record<Rotation, { view: 'front' | 'rear'; flipX: boolean }>;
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

// For useOffset (1, 0): front working face points SE (+X, rot 0); rear working face points NW (-X, rot 180)
const FRONT_SE_REAR_NW: Record<Rotation, { view: 'front' | 'rear'; flipX: boolean }> = {
  0: { view: 'front', flipX: false },
  90: { view: 'front', flipX: true },
  180: { view: 'rear', flipX: false },
  270: { view: 'rear', flipX: true },
};

// For useOffset (0, 1): rot 0 = +Y (SW), rot 90 = -X (NW), rot 180 = -Y (NE), rot 270 = +X (SE)
// Front art faces SE (flipX -> SW); rear art faces NW (flipX -> NE).
const USE_SOUTH_FRONT_SE_REAR_NW: Record<Rotation, { view: 'front' | 'rear'; flipX: boolean }> = {
  0: { view: 'front', flipX: true },
  90: { view: 'rear', flipX: false },
  180: { view: 'rear', flipX: true },
  270: { view: 'front', flipX: false },
};

// For useOffset (1, 0): front working face points SW (+Y, rot 90); rear working face points NE (-Y, rot 270)
const FRONT_SW_REAR_NE: Record<Rotation, { view: 'front' | 'rear'; flipX: boolean }> = {
  90: { view: 'front', flipX: false },
  0: { view: 'front', flipX: true },
  270: { view: 'rear', flipX: false },
  180: { view: 'rear', flipX: true },
};

// For useOffset (1, 0): front working face points SE (+X, rot 0); rear working face points NE (-Y, rot 270)
const FRONT_SE_REAR_NE: Record<Rotation, { view: 'front' | 'rear'; flipX: boolean }> = {
  0: { view: 'front', flipX: false },
  90: { view: 'front', flipX: true },
  270: { view: 'rear', flipX: false },
  180: { view: 'rear', flipX: true },
};

/**
 * Explicit mapping from game FixtureKind to verified clinic prop sprites.
 * - Bench ('bench', 'backrest_bench') intentionally stays on split-layer drawBenchParts
 *   so seated patients interleave cleanly between seat base and foreground backrest.
 * - Floor-placed 'wall_fan' (Kipas Dinding) uses the existing procedural oscillating standing fan.
 * - Specialist & combination machines keep their color-coded malady procedural art
 *   so players can immediately tell each malady unit apart.
 */
export const FIXTURE_SPRITE_BINDINGS: Partial<Record<FixtureKind, FixtureSpriteBinding>> = {
  registration_desk: { propId: 'registration_counter', displayWidthPx: 72, offsetYPx: 0, rotations: FRONT_SE_REAR_NW },
  fast_reg_terminal: { propId: 'fast_reg_terminal', displayWidthPx: 50, offsetYPx: 0, rotations: FRONT_SE_REAR_NW },
  sign: { propId: 'queue_sign', displayWidthPx: 44, offsetYPx: 0, rotations: USE_SOUTH_FRONT_SE_REAR_NW },
  vitals_trolley: { propId: 'vitals_trolley', displayWidthPx: 54, offsetYPx: 0, rotations: USE_SOUTH_FRONT_SE_REAR_NW },
  vitals_monitor: { propId: 'vitals_trolley', displayWidthPx: 48, offsetYPx: 0, rotations: FRONT_SE_REAR_NW },
  consultation_desk: { propId: 'consultation_desk', displayWidthPx: 72, offsetYPx: 0, rotations: FRONT_SW_REAR_NE },
  screening_desk: { propId: 'consultation_desk', displayWidthPx: 66, offsetYPx: 0, rotations: FRONT_SW_REAR_NE },
  exam_bed: { propId: 'exam_bed', displayWidthPx: 68, offsetYPx: 0, rotations: FRONT_SE_REAR_NE },
  obs_bed: { propId: 'obs_bed', displayWidthPx: 70, offsetYPx: 0, rotations: FRONT_SE_REAR_NW },
  recliner_chair: { propId: 'recliner_chair', displayWidthPx: 64, offsetYPx: 0, rotations: USE_SOUTH_FRONT_SE_REAR_NW },
  rest_chair: { propId: 'recliner_chair', displayWidthPx: 56, offsetYPx: 0, rotations: FRONT_SE_REAR_NW },
  extra_obs_chair: { propId: 'recliner_chair', displayWidthPx: 60, offsetYPx: 0, rotations: USE_SOUTH_FRONT_SE_REAR_NW },
  med_shelf: { propId: 'med_shelf', displayWidthPx: 66, offsetYPx: 0, rotations: FRONT_SE_REAR_NW },
  prepack_med_rack: { propId: 'med_shelf', displayWidthPx: 68, offsetYPx: 0, rotations: USE_SOUTH_FRONT_SE_REAR_NW },
  pharmacy_counter: { propId: 'pharmacy_counter', displayWidthPx: 72, offsetYPx: 0, rotations: FRONT_SE_REAR_NW },
  vending_machine: { propId: 'vending_machine', displayWidthPx: 56, offsetYPx: 0, rotations: USE_SOUTH_FRONT_SE_REAR_NW },
  integrated_exam_set: { propId: 'bius_console', displayWidthPx: 58, offsetYPx: 0, rotations: USE_SOUTH_FRONT_SE_REAR_NW },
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

const AW = 1400;
const AH = 1040;
const audit = Buffer.alloc(AW * AH * 4);
// Left half light (#EFECE4), right half dark (#131F2C)
fillRect(AW, AH, audit, 0, 0, AW / 2, AH, 239, 236, 228);
fillRect(AW, AH, audit, AW / 2, 0, AW / 2, AH, 19, 31, 44);

// Row 1: Classic & BIUS logos on both light and dark
blitOver(AW, AH, audit, classicLogo.w, classicLogo.h, classicLogo.rgba, 30, 20, 0.24);
blitOver(AW, AH, audit, biusLogo.w, biusLogo.h, biusLogo.rgba, 360, 18, 0.22);
blitOver(AW, AH, audit, classicLogo.w, classicLogo.h, classicLogo.rgba, 730, 20, 0.24);
blitOver(AW, AH, audit, biusLogo.w, biusLogo.h, biusLogo.rgba, 1060, 18, 0.22);

// Row 2: Classic & BIUS 5 button states + cleaned empty progress bar tracks
const btnKeys = ['btn_normal', 'btn_hover', 'btn_pressed', 'btn_focus', 'btn_disabled', 'bar_track'];
btnKeys.forEach((k, i) => {
  const c = uiOutputs.classic[k];
  const b = uiOutputs.bius[k];
  blitOver(AW, AH, audit, c.w, c.h, c.rgba, 24 + i * 110, 130, 0.36);
  blitOver(AW, AH, audit, b.w, b.h, b.rgba, 724 + i * 110, 130, 0.36);
  // Also show Classic on dark and BIUS on light right below
  blitOver(AW, AH, audit, b.w, b.h, b.rgba, 24 + i * 110, 200, 0.36);
  blitOver(AW, AH, audit, c.w, c.h, c.rgba, 724 + i * 110, 200, 0.36);
});

// Row 3..6: All 20 front props on light (left) and 20 rear props on dark (right)
for (let r = 0; r < 4; r++) {
  for (let c = 0; c < 5; c++) {
    const idx = r * 5 + c;
    const f = propSheetCache.front.cells[idx];
    const rr = propSheetCache.rear.cells[idx];
    const fScale = Math.min(110 / f.w, 120 / f.h);
    const rScale = Math.min(110 / rr.w, 120 / rr.h);
    blitOver(AW, AH, audit, f.w, f.h, f.rgba, 30 + c * 134, 290 + r * 180, fScale);
    blitOver(AW, AH, audit, rr.w, rr.h, rr.rgba, 730 + c * 134, 290 + r * 180, rScale);
  }
}

writePng('/tmp/asset_audit_sheet.png', AW, AH, audit);
console.log('[OK] Wrote /tmp/asset_audit_sheet.png for visual light/dark verification');
