import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Direction, Rotation } from '../sim/types';
import { BenchVisualBodyStage, getBenchSlotGeometry, sampleBenchTransitionStage } from '../render/benchSeating';
import {
  drawModularPreviewCharacter,
  drawRecoveredPreviewCharacter,
} from '../render/characterSprites';
import { drawBenchParts, gridToScreen } from '../render/isoRenderer';
import { spriteAtlasCache } from '../render/spriteCache';
import {
  ALL_MALADIES,
  KES_GABUNGAN_PAIRS,
  KesGabunganPairDef,
  MALADY_META,
  MODULAR_ROWS,
  PATIENT_BENCH_ROWS,
  resolveKesGabunganPair,
  StaffSpriteRowId,
} from '../render/spriteManifest';

interface DevSpritePreviewProps {
  onClose: () => void;
}

type PreviewPoseMode = 'stand' | 'stride' | 'half' | 'seated';

const DIRECTIONS: readonly { dir: Direction; label: string }[] = [
  { dir: 'E', label: 'E (Hadapan Kanan)' },
  { dir: 'S', label: 'S (Hadapan Kiri)' },
  { dir: 'N', label: 'N (Belakang Kanan)' },
  { dir: 'W', label: 'W (Belakang Kiri)' },
];

const STAFF_ROWS: readonly StaffSpriteRowId[] = ['mo_nadia', 'clerk', 'nurse', 'pharmacist', 'general'];

interface PairCardCanvasProps {
  pair: KesGabunganPairDef;
  facing: Direction;
  poseMode: PreviewPoseMode;
  darkBg: boolean;
  showEffects: boolean;
  showCollar: boolean;
  showAll4Dirs: boolean;
  recoveredFrame: number;
  atlasVersion: number;
  animTime: number;
}

const PairCardCanvas: React.FC<PairCardCanvasProps> = ({
  pair,
  facing,
  poseMode,
  darkBg,
  showEffects,
  showCollar,
  showAll4Dirs,
  recoveredFrame,
  atlasVersion,
  animTime,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = darkBg ? '#18222C' : '#EFECE4';
    ctx.fillRect(0, 0, w, h);

    const benchStage: BenchVisualBodyStage =
      poseMode === 'seated' ? 'seated' : poseMode === 'half' ? 'half' : 'stand';
    const stride = poseMode === 'stride';

    if (showAll4Dirs) {
      const dirs: Direction[] = ['E', 'S', 'N', 'W'];
      dirs.forEach((d, i) => {
        const cx = 42 + i * 74;
        const cy = h - 18;
        drawModularPreviewCharacter(ctx, cx, cy, 1.32, {
          headId: pair.headId,
          bodyId: pair.bodyId,
          facing: d,
          stride,
          benchStage,
          hideCollar: !showCollar,
          effects: pair.effects,
          showEffects,
          showAccessory: true,
          animTime,
        });
        ctx.fillStyle = darkBg ? '#9FB2C6' : '#52626D';
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(d, cx, h - 4);
      });

      ctx.strokeStyle = darkBg ? 'rgba(255,255,255,0.14)' : 'rgba(26,36,43,0.14)';
      ctx.beginPath();
      ctx.moveTo(318, 12);
      ctx.lineTo(318, h - 12);
      ctx.stroke();

      drawRecoveredPreviewCharacter(ctx, 366, h - 18, 1.32, pair.recoveredId, recoveredFrame, false);
      ctx.fillStyle = darkBg ? '#7BD3B6' : '#1F6E61';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PULIH', 366, h - 4);
    } else {
      drawModularPreviewCharacter(ctx, 118, h - 18, 2.05, {
        headId: pair.headId,
        bodyId: pair.bodyId,
        facing,
        stride,
        benchStage,
        hideCollar: !showCollar,
        effects: pair.effects,
        showEffects,
        showAccessory: true,
        animTime,
      });

      ctx.strokeStyle = darkBg ? 'rgba(255,255,255,0.14)' : 'rgba(26,36,43,0.14)';
      ctx.beginPath();
      ctx.moveTo(242, 12);
      ctx.lineTo(242, h - 12);
      ctx.stroke();

      drawRecoveredPreviewCharacter(ctx, 326, h - 18, 1.95, pair.recoveredId, recoveredFrame, false);
      ctx.fillStyle = darkBg ? '#7BD3B6' : '#1F6E61';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PULIH', 326, h - 4);
    }
  }, [pair, facing, poseMode, darkBg, showEffects, showCollar, showAll4Dirs, recoveredFrame, atlasVersion, animTime]);

  return (
    <canvas
      ref={canvasRef}
      width={412}
      height={166}
      className="w-full h-auto rounded-lg border border-black/10 block"
    />
  );
};

export const DevSpritePreview: React.FC<DevSpritePreviewProps> = ({ onClose }) => {
  const [facing, setFacing] = useState<Direction>('E');
  const [poseMode, setPoseMode] = useState<PreviewPoseMode>('stand');
  const [animateWalk, setAnimateWalk] = useState(false);
  const [darkBg, setDarkBg] = useState(false);
  const [showEffects, setShowEffects] = useState(true);
  const [showCollar, setShowCollar] = useState(true);
  const [showAll4Dirs, setShowAll4Dirs] = useState(true);
  const [recoveredFrame, setRecoveredFrame] = useState(6);
  const [atlasVersion, setAtlasVersion] = useState(0);
  const [animTime, setAnimTime] = useState(1.2);
  const pipiSendiBenchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const collarStripCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const staffCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const singleCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const onReady = () => setAtlasVersion((v) => v + 1);
    spriteAtlasCache.loadAll(onReady);
    return () => spriteAtlasCache.unsubscribe(onReady);
  }, []);

  useEffect(() => {
    if (!animateWalk) return;
    let raf = 0;
    const tick = (now: number) => {
      const t = now / 1000;
      setAnimTime(t);
      setPoseMode(Math.floor(t * 3.2) % 2 === 1 ? 'stride' : 'stand');
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animateWalk]);

  // Spotlight 1: Pipi Belon head on seated Sendi Tanah Liat body across all 4 bench rotations + stand->half->seated sequence
  useEffect(() => {
    const canvas = pipiSendiBenchCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = darkBg ? '#18222C' : '#EFECE4';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const pipiSendi = resolveKesGabunganPair('pipi_belon', 'sendi_tanah_liat');
    const zoom = 1.65;

    const benchSlots: Array<{ label: string; rot: Rotation; stage: BenchVisualBodyStage; blend: number; cx: number }> = [
      { label: '1. Berdiri', rot: 0, stage: 'stand', blend: 0, cx: 76 },
      { label: '2. Separuh', rot: 0, stage: 'half', blend: 0.65, cx: 202 },
      { label: '3. Duduk S', rot: 0, stage: 'seated', blend: 1, cx: 328 },
      { label: '4. Duduk E', rot: 270, stage: 'seated', blend: 1, cx: 454 },
      { label: '5. Duduk N', rot: 180, stage: 'seated', blend: 1, cx: 580 },
      { label: '6. Duduk W', rot: 90, stage: 'seated', blend: 1, cx: 706 },
    ];

    // Draw subtle floor tile under each bench slot so foot-to-floor contact is immediately verifiable
    benchSlots.forEach((slot) => {
      const cam = { panX: slot.cx, panY: 132, zoom };
      const top = gridToScreen(0, 0, cam);
      const right = gridToScreen(1, 0, cam);
      const bot = gridToScreen(1, 1, cam);
      const left = gridToScreen(0, 1, cam);
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(right.x, right.y);
      ctx.lineTo(bot.x, bot.y);
      ctx.lineTo(left.x, left.y);
      ctx.closePath();
      ctx.fillStyle = darkBg ? '#263442' : '#E2DDD0';
      ctx.fill();
      ctx.strokeStyle = darkBg ? 'rgba(255,255,255,0.12)' : 'rgba(26,36,43,0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const geom = getBenchSlotGeometry({
        id: 'preview_bench',
        kind: 'bench',
        x: 0,
        y: 0,
        rotation: slot.rot,
        roomId: null,
        useTile: { x: 0, y: 1 },
      });

      // Layer 1: Bench base & rear backrest
      drawBenchParts(ctx, 0, 0, slot.rot, cam, 'base_and_back');

      // Layer 2: Pipi Belon head + Sendi Tanah Liat collar + Sendi seated/half/stand body
      const standPt = gridToScreen(geom.standGx, geom.standGy, cam);
      const seatBasePt = gridToScreen(geom.seatGx, geom.seatGy, cam);
      const seatScreenPos = { x: seatBasePt.x, y: seatBasePt.y - geom.seatHeightPx * zoom };

      drawModularPreviewCharacter(ctx, standPt.x, standPt.y, zoom, {
        headId: pipiSendi.headId,
        bodyId: pipiSendi.bodyId,
        facing: geom.facing,
        stride: false,
        benchStage: slot.stage,
        seatScreenPos,
        seatBlend01: slot.blend,
        hideCollar: !showCollar,
        effects: pipiSendi.effects,
        showEffects,
        showAccessory: true,
        animTime,
      });

      // Layer 3: Foreground backrest when bench faces N or W!
      if (geom.backrestInFront) {
        drawBenchParts(ctx, 0, 0, slot.rot, cam, 'foreground_backrest');
      }

      ctx.fillStyle = darkBg ? '#DCE6F0' : '#1A242B';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(slot.label, slot.cx, 198);
    });

    // Live animated sit-down & stand-up sample slot at far right
    const animSlotX = 858;
    const cycle = (animTime * 0.32) % 1;
    const sampled = sampleBenchTransitionStage(cycle);
    const camAnim = { panX: animSlotX, panY: 132, zoom };
    const geomA = getBenchSlotGeometry({
      id: 'anim_bench',
      kind: 'bench',
      x: 0,
      y: 0,
      rotation: 0,
      roomId: null,
      useTile: { x: 0, y: 1 },
    });
    drawBenchParts(ctx, 0, 0, 0, camAnim, 'base_and_back');
    const standA = gridToScreen(geomA.standGx, geomA.standGy, camAnim);
    const seatA = gridToScreen(geomA.seatGx, geomA.seatGy, camAnim);
    drawModularPreviewCharacter(ctx, standA.x, standA.y, zoom, {
      headId: pipiSendi.headId,
      bodyId: pipiSendi.bodyId,
      facing: geomA.facing,
      stride: false,
      benchStage: sampled.bodyStage,
      seatScreenPos: { x: seatA.x, y: seatA.y - geomA.seatHeightPx * zoom },
      seatBlend01: sampled.seatBlend01,
      hideCollar: !showCollar,
      showEffects: false,
      showAccessory: false,
      animTime,
    });
    ctx.fillStyle = darkBg ? '#DCE6F0' : '#1A242B';
    ctx.font = '600 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('Kitaran Duduk', animSlotX, 198);
    drawRecoveredPreviewCharacter(ctx, 972, 166, 1.55, pipiSendi.recoveredId, recoveredFrame, false);
    ctx.fillStyle = darkBg ? '#7BD3B6' : '#14594E';
    ctx.fillText('PULIH (headId)', 972, 198);
  }, [darkBg, showEffects, showCollar, recoveredFrame, atlasVersion, animTime]);

  // Spotlight 2: All 6 new Collar & Bench-Pose rows raw crop verification on light/dark background
  useEffect(() => {
    const canvas = collarStripCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = darkBg ? '#18222C' : '#EFECE4';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const baseRecolour = { id: 'base', mode: 'none' as const, hueDelta: 0, satScale: 1, lightDelta: 0 };
    ALL_MALADIES.forEach((mId, idx) => {
      const colX = 14 + idx * 172;
      const row = PATIENT_BENCH_ROWS[mId];
      const cF = spriteAtlasCache.getCollarPart(mId, false, baseRecolour);
      const cR = spriteAtlasCache.getCollarPart(mId, true, baseRecolour);
      const sF = spriteAtlasCache.getBenchBodyPart(mId, 'seat_front', baseRecolour);
      const hF = spriteAtlasCache.getBenchBodyPart(mId, 'half_front', baseRecolour);

      ctx.imageSmoothingEnabled = !row.pixelArt;
      if (cF) ctx.drawImage(cF.canvas, colX, 16, 44, (cF.h / cF.w) * 44);
      if (cR) ctx.drawImage(cR.canvas, colX + 48, 16, 44, (cR.h / cR.w) * 44);
      if (sF) {
        const sc = 56 / sF.h;
        ctx.drawImage(sF.canvas, colX + 4, 62, sF.w * sc, 56);
      }
      if (hF) {
        const sc = 58 / hF.h;
        ctx.drawImage(hF.canvas, colX + 76, 60, hF.w * sc, 58);
      }

      ctx.fillStyle = darkBg ? '#DCE6F0' : '#1A242B';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(mId, colX + 4, 134);
    });
  }, [darkBg, atlasVersion]);

  // Draw 5 modular staff rows + 6 single-malady rows
  useEffect(() => {
    const sCanvas = staffCanvasRef.current;
    if (sCanvas) {
      const ctx = sCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = darkBg ? '#18222C' : '#EFECE4';
        ctx.fillRect(0, 0, sCanvas.width, sCanvas.height);
        STAFF_ROWS.forEach((rowId, idx) => {
          const cx = 75 + idx * 140;
          const cy = 128;
          drawModularPreviewCharacter(ctx, cx, cy, 1.8, {
            headId: rowId,
            bodyId: rowId,
            facing,
            stride: poseMode === 'stride',
            showEffects: false,
            showAccessory: true,
            animTime,
          });
          ctx.fillStyle = darkBg ? '#DCE6F0' : '#1A242B';
          ctx.font = '600 11px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(rowId, cx, 148);
        });
      }
    }

    const pCanvas = singleCanvasRef.current;
    if (pCanvas) {
      const ctx = pCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = darkBg ? '#18222C' : '#EFECE4';
        ctx.fillRect(0, 0, pCanvas.width, pCanvas.height);
        const benchStage: BenchVisualBodyStage =
          poseMode === 'seated' ? 'seated' : poseMode === 'half' ? 'half' : 'stand';
        ALL_MALADIES.forEach((mId, idx) => {
          const cx = 64 + idx * 124;
          const cy = 128;
          drawModularPreviewCharacter(ctx, cx, cy, 1.65, {
            headId: mId,
            bodyId: mId,
            facing,
            stride: poseMode === 'stride',
            benchStage,
            effects: [{ malady: mId, anchor: MODULAR_ROWS[mId].effect.anchor, label: mId }],
            showEffects,
            showAccessory: true,
            animTime,
          });
          ctx.fillStyle = darkBg ? '#DCE6F0' : '#1A242B';
          ctx.font = '600 10px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(mId, cx, 148);
        });
      }
    }
  }, [facing, poseMode, darkBg, showEffects, atlasVersion, animTime]);

  return (
    <div className="fixed inset-0 z-50 bg-[#101820]/80 backdrop-blur-xs overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-7xl bg-[#F7F5EF] text-[#1A242B] rounded-2xl border border-[#CFCAC0] shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#DED9CC] flex flex-wrap items-center justify-between gap-3 bg-white">
          <div>
            <h2 className="font-display font-extrabold text-base text-[#143672]">
              Pratonton Pembangunan Sprite Modular, Kolar &amp; Pose Bangku
            </h2>
            <p className="text-xs text-[#5A6A74] mt-0.5">
              Semak semua 15 Kes Gabungan, sambungan kolar mengikut bodyId, urutan berdiri→separuh→duduk, dan latar terang/gelap.
            </p>
          </div>
          <button
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#1A242B] text-white rounded-lg hover:bg-[#2C3A45] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Tutup Pratonton
          </button>
        </div>

        {/* Controls Bar */}
        <div className="px-5 py-3 border-b border-[#DED9CC] bg-[#F5F2EA] flex flex-wrap items-center gap-2.5 text-xs">
          <div className="flex items-center gap-1">
            {DIRECTIONS.map((d) => (
              <button
                key={d.dir}
                onClick={() => setFacing(d.dir)}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                  facing === d.dir
                    ? 'bg-[#1D4E9E] text-white'
                    : 'bg-white border border-[#CFCAC0] text-[#2A3842]'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => setShowAll4Dirs((v) => !v)}
            className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
              showAll4Dirs ? 'bg-[#1F6E61] text-white' : 'bg-white border border-[#CFCAC0] text-[#2A3842]'
            }`}
          >
            {showAll4Dirs ? 'Paparan: Semua 4 Arah' : 'Paparan: Zum 2× Satu Arah'}
          </button>

          <select
            value={poseMode}
            onChange={(e) => {
              setAnimateWalk(false);
              setPoseMode(e.target.value as PreviewPoseMode);
            }}
            aria-label="Pilih Pose"
            className="px-2 py-1 bg-white border border-[#CFCAC0] rounded font-semibold text-[#2A3842]"
          >
            <option value="stand">Pose: Berdiri (Stand)</option>
            <option value="stride">Pose: Langkah (Stride)</option>
            <option value="half">Pose: Separuh Duduk (Half)</option>
            <option value="seated">Pose: Duduk Bangku (Seated)</option>
          </select>

          <button
            onClick={() => setAnimateWalk((v) => !v)}
            className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
              animateWalk ? 'bg-[#1D4E9E] text-white' : 'bg-white border border-[#CFCAC0] text-[#2A3842]'
            }`}
          >
            {animateWalk ? 'Henti Animasi' : 'Main Langkah'}
          </button>

          <button
            onClick={() => setDarkBg((v) => !v)}
            className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
              darkBg ? 'bg-[#18222C] text-white' : 'bg-white border border-[#CFCAC0] text-[#2A3842]'
            }`}
          >
            Latar: {darkBg ? 'Gelap (Uji Matte)' : 'Terang (Klinik)'}
          </button>

          <button
            onClick={() => setShowCollar((v) => !v)}
            className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
              showCollar ? 'bg-[#1F6E61] text-white' : 'bg-white border border-[#CFCAC0] text-[#2A3842]'
            }`}
          >
            Kolar: {showCollar ? 'Aktif' : 'Padam'}
          </button>

          <button
            onClick={() => setShowEffects((v) => !v)}
            className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
              showEffects ? 'bg-[#1F6E61] text-white' : 'bg-white border border-[#CFCAC0] text-[#2A3842]'
            }`}
          >
            Kesan: {showEffects ? 'Aktif' : 'Padam'}
          </button>

          <select
            value={recoveredFrame}
            onChange={(e) => setRecoveredFrame(Number(e.target.value))}
            className="px-2 py-1 bg-white border border-[#CFCAC0] rounded font-semibold text-[#2A3842]"
          >
            <option value={0}>Pulih: Jalan Hadapan 1</option>
            <option value={2}>Pulih: Jalan Belakang 1</option>
            <option value={4}>Pulih: Berdiri</option>
            <option value={6}>Pulih: Slip Discaj</option>
            <option value={7}>Pulih: Lambai</option>
          </select>
        </div>

        <div className="p-5 space-y-6">
          {/* Spotlight: Pipi Belon head on Seated Sendi Tanah Liat body on real KKM benches */}
          <section className="p-3 bg-white border border-[#DED9CC] rounded-xl space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display font-bold text-sm text-[#143672]">
                Ujian Bangku: Kepala Pipi Belon + Kolar &amp; Badan Duduk Sendi Tanah Liat (4 Arah Bangku &amp; Urutan Duduk)
              </h3>
              <span className="font-mono text-[11px] text-[#1F6E61]">
                headId: pipi_belon · collar/bodyId: sendi_tanah_liat · recoveredId: pipi_belon
              </span>
            </div>
            <canvas
              ref={pipiSendiBenchCanvasRef}
              width={1040}
              height={212}
              className="w-full h-auto rounded-lg border border-black/10 block"
            />
          </section>

          {/* All 6 Collar & Bench-Pose Raw Crops Check */}
          <section className="p-3 bg-white border border-[#DED9CC] rounded-xl space-y-2">
            <h3 className="font-display font-bold text-xs text-[#143672]">
              Semakan Potongan 6 Baris Atlas Kolar &amp; Bangku (Kolar Depan/Belakang, Duduk, Separuh Duduk)
            </h3>
            <canvas
              ref={collarStripCanvasRef}
              width={1040}
              height={144}
              className="w-full h-auto rounded-lg border border-black/10 block"
            />
          </section>

          {/* All 15 Kes Gabungan Pairs */}
          <section className="space-y-3">
            <h3 className="font-display font-bold text-sm text-[#143672]">
              Semua 15 Kombinasi Kes Gabungan (Semakan Kolar, Leher Tunggal &amp; 4 Arah)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {KES_GABUNGAN_PAIRS.map((pair) => {
                const rev = resolveKesGabunganPair(pair.maladies[1], pair.maladies[0]);
                const revMatches =
                  rev.headId === pair.headId &&
                  rev.bodyId === pair.bodyId &&
                  rev.recoveredId === pair.headId;
                return (
                  <div
                    key={pair.id}
                    className="p-3 bg-white border border-[#DED9CC] rounded-xl space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#143672]">
                        {pair.pairLabel}
                      </span>
                      <span
                        className={`font-mono text-[10px] font-semibold ${
                          revMatches ? 'text-[#1F6E61]' : 'text-[#C0392B]'
                        }`}
                      >
                        {revMatches ? 'A+B = B+A ✓' : 'RALAT'}
                      </span>
                    </div>

                    <PairCardCanvas
                      pair={pair}
                      facing={facing}
                      poseMode={poseMode}
                      darkBg={darkBg}
                      showEffects={showEffects}
                      showCollar={showCollar}
                      showAll4Dirs={showAll4Dirs}
                      recoveredFrame={recoveredFrame}
                      atlasVersion={atlasVersion}
                      animTime={animTime}
                    />

                    <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono">
                      <div className="px-2 py-1 bg-[#F5F2EA] rounded">
                        <div className="text-[9px] text-[#5E6E78]">headId</div>
                        <div className="font-semibold text-[#1A242B] truncate">{pair.headId}</div>
                      </div>
                      <div className="px-2 py-1 bg-[#F5F2EA] rounded">
                        <div className="text-[9px] text-[#5E6E78]">collar/bodyId</div>
                        <div className="font-semibold text-[#1A242B] truncate">{pair.bodyId}</div>
                      </div>
                      <div className="px-2 py-1 bg-[#EAF3F0] rounded">
                        <div className="text-[9px] text-[#1F6E61]">recoveredId</div>
                        <div className="font-semibold text-[#1F6E61] truncate">{pair.recoveredId}</div>
                      </div>
                    </div>
                    <div className="text-[10px] text-[#5A6A74]">
                      Kesan: {pair.effects.map((e) => `${MALADY_META[e.malady].name} (${e.anchor})`).join(' · ')}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 5 Staff Modular Rows + 6 Single-Malady Rows */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <section className="p-3 bg-white border border-[#DED9CC] rounded-xl space-y-2">
              <h3 className="font-display font-bold text-xs text-[#143672]">
                5 Baris Staf Modular (Kepala + Badan + Alat Kerja)
              </h3>
              <canvas
                ref={staffCanvasRef}
                width={710}
                height={158}
                className="w-full h-auto rounded-lg border border-black/10 block"
              />
            </section>

            <section className="p-3 bg-white border border-[#DED9CC] rounded-xl space-y-2">
              <h3 className="font-display font-bold text-xs text-[#143672]">
                6 Baris Pesakit Tunggal Modular (headId = bodyId = recoveredId)
              </h3>
              <canvas
                ref={singleCanvasRef}
                width={754}
                height={158}
                className="w-full h-auto rounded-lg border border-black/10 block"
              />
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};

