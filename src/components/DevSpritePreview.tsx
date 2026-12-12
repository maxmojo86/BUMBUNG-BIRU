import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { BIUS_MONSTER_DOSSIER } from '../bius/dossier';
import {
  getMonsterSpriteSheetImage,
  onMonsterSpritesLoaded,
  preloadMonsterSpriteSheets,
} from '../bius/monsterSpriteCache';
import { MONSTER_SPRITE_MANIFEST, type MonsterFrameIndex } from '../bius/monsterSpriteManifest';
import type { KaijuId } from '../bius/types';
import { Direction, Rotation } from '../sim/types';
import { BenchVisualBodyStage, getBenchSlotGeometry, sampleBenchTransitionStage } from '../render/benchSeating';
import {
  drawModularPreviewCharacter,
  drawRecoveredPreviewCharacter,
} from '../render/characterSprites';
import {
  DIALOGUE_EXPRESSIONS,
  type DialogueExpression,
  type StaffDialogueHeadId,
} from '../render/dialogueHeadManifest';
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

import {
  getPropSpriteSheetImage,
  onPropSpritesLoaded,
  preloadPropSpriteSheets,
} from '../render/propSpriteCache';
import { CLINIC_PROP_MANIFEST, type ClinicPropSpriteId } from '../render/propSpriteManifest';

interface DevSpritePreviewProps {
  onClose: () => void;
}

type PreviewPoseMode = 'stand' | 'stride' | 'half' | 'seated';
type PreviewTab = 'clinic' | 'monsters' | 'props';
type MonsterAnimPreviewMode = 'idle' | 'windup' | 'release' | 'hit' | 'defeat';

const DIRECTIONS: readonly { dir: Direction; label: string }[] = [
  { dir: 'E', label: 'E (Hadapan Kanan)' },
  { dir: 'S', label: 'S (Hadapan Kiri)' },
  { dir: 'N', label: 'N (Belakang Kanan)' },
  { dir: 'W', label: 'W (Belakang Kiri)' },
];

interface StaffPreviewSlot {
  label: string;
  bodyRow: StaffSpriteRowId;
  headRow: StaffSpriteRowId;
  dialogueHeadId: StaffDialogueHeadId;
  reliefRecolour?: boolean;
}

const STAFF_PREVIEW_SLOTS: readonly StaffPreviewSlot[] = [
  { label: 'mo_nadia', bodyRow: 'mo_nadia', headRow: 'mo_nadia', dialogueHeadId: 'mo_nadia' },
  { label: 'mo_faizal (staff_3)', bodyRow: 'mo_nadia', headRow: 'pharmacist', dialogueHeadId: 'mo_faizal' },
  { label: 'MO Gantian', bodyRow: 'mo_nadia', headRow: 'mo_nadia', dialogueHeadId: 'mo_nadia', reliefRecolour: true },
  { label: 'clerk', bodyRow: 'clerk', headRow: 'clerk', dialogueHeadId: 'clerk' },
  { label: 'nurse', bodyRow: 'nurse', headRow: 'nurse', dialogueHeadId: 'nurse' },
  { label: 'pharmacist', bodyRow: 'pharmacist', headRow: 'pharmacist', dialogueHeadId: 'pharmacist' },
  { label: 'general', bodyRow: 'general', headRow: 'general', dialogueHeadId: 'general' },
];

const EXPRESSION_LABELS: Record<DialogueExpression, string> = {
  neutral: 'Neutral',
  amused: 'Amused',
  worried: 'Worried',
  annoyed: 'Annoyed',
  rear: 'Rear',
  look_at_player: 'Eye contact',
};

const MONSTER_FRAME_LABELS = [
  '1: Idle A',
  '2: Idle B',
  '3: Wind-up',
  '4: Release',
  '5: Hit',
  '6: Stagger',
  '7: Defeat A',
  '8: Defeat B',
] as const;

interface MonsterRowStripProps {
  monsterId: KaijuId;
  darkBg: boolean;
  showAnchors: boolean;
  animMode: MonsterAnimPreviewMode;
  monsterAtlasVersion: number;
  animTime: number;
}

const MonsterRowStrip: React.FC<MonsterRowStripProps> = ({
  monsterId,
  darkBg,
  showAnchors,
  animMode,
  monsterAtlasVersion,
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
    ctx.fillStyle = darkBg ? '#131F2C' : '#EFECE4';
    ctx.fillRect(0, 0, w, h);

    const img = getMonsterSpriteSheetImage(monsterId);
    const entry = MONSTER_SPRITE_MANIFEST[monsterId];
    if (!img || !entry) {
      ctx.fillStyle = darkBg ? '#94A3B8' : '#52626D';
      ctx.font = '600 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('Memuatkan atlas raksasa...', w * 0.5, h * 0.5);
      return;
    }

    ctx.imageSmoothingEnabled = false;
    const cellW = 104;
    const groundY = h - 22;

    // Draw all 8 frames side-by-side aligned on a shared ground baseline
    for (let f = 0; f < 8; f++) {
      const fr = entry.frames[f as MonsterFrameIndex];
      const cx = 56 + f * cellW;
      const scale = Math.min(82 / Math.max(1, entry.nominalHeight), 92 / Math.max(1, fr.w));
      const dw = Math.round(fr.w * scale);
      const dh = Math.round(fr.h * scale);
      const dx = Math.round(cx - fr.anchorX * scale);
      const dy = Math.round(groundY - fr.anchorY * scale);

      ctx.drawImage(img, fr.x, fr.y, fr.w, fr.h, dx, dy, dw, dh);

      if (showAnchors) {
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - 10, groundY);
        ctx.lineTo(cx + 10, groundY);
        ctx.moveTo(cx, groundY - 8);
        ctx.lineTo(cx, groundY + 8);
        ctx.stroke();
      }

      ctx.fillStyle = darkBg ? '#9FB2C6' : '#52626D';
      ctx.font = '600 9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(MONSTER_FRAME_LABELS[f], cx, h - 6);
    }

    // Divider before animated playback slot
    const divX = 56 + 8 * cellW - 44;
    ctx.strokeStyle = darkBg ? 'rgba(255,255,255,0.16)' : 'rgba(26,36,43,0.16)';
    ctx.beginPath();
    ctx.moveTo(divX, 10);
    ctx.lineTo(divX, h - 10);
    ctx.stroke();

    // Animated playback tester cell
    const animCx = divX + 76;
    let activeFrame: MonsterFrameIndex = 0;
    const tick2 = Math.floor(animTime * 2.2) % 2;
    if (animMode === 'idle') activeFrame = tick2 === 0 ? 0 : 1;
    else if (animMode === 'windup') activeFrame = 2;
    else if (animMode === 'release') activeFrame = tick2 === 0 ? 2 : 3;
    else if (animMode === 'hit') activeFrame = tick2 === 0 ? 4 : 5;
    else if (animMode === 'defeat') activeFrame = tick2 === 0 ? 6 : 7;

    const aFr = entry.frames[activeFrame];
    const aScale = Math.min(88 / Math.max(1, entry.nominalHeight), 98 / Math.max(1, aFr.w));
    ctx.drawImage(
      img,
      aFr.x,
      aFr.y,
      aFr.w,
      aFr.h,
      Math.round(animCx - aFr.anchorX * aScale),
      Math.round(groundY - aFr.anchorY * aScale),
      Math.round(aFr.w * aScale),
      Math.round(aFr.h * aScale)
    );
    ctx.fillStyle = darkBg ? '#7DD3FC' : '#1D4E9E';
    ctx.font = '700 9px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`MAIN: ${animMode.toUpperCase()}`, animCx, h - 6);
  }, [monsterId, darkBg, showAnchors, animMode, monsterAtlasVersion, animTime]);

  return (
    <canvas
      ref={canvasRef}
      width={1000}
      height={122}
      className="w-full h-auto rounded-lg border border-black/10 block"
    />
  );
};

interface PairCardCanvasProps {
  pair: KesGabunganPairDef;
  facing: Direction;
  expression: DialogueExpression;
  recoveredEngaged: boolean;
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
  expression,
  recoveredEngaged,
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
          dialogueHeadAtlas: 'patient',
          dialogueHeadRowId: pair.headId,
          expression,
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

      drawRecoveredPreviewCharacter(
        ctx,
        366,
        h - 18,
        1.32,
        pair.recoveredId,
        recoveredFrame,
        false,
        expression,
        recoveredEngaged
      );
      ctx.fillStyle = darkBg ? '#7BD3B6' : '#1F6E61';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PULIH', 366, h - 4);
    } else {
      drawModularPreviewCharacter(ctx, 118, h - 18, 2.05, {
        headId: pair.headId,
        dialogueHeadAtlas: 'patient',
        dialogueHeadRowId: pair.headId,
        expression,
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

      drawRecoveredPreviewCharacter(
        ctx,
        326,
        h - 18,
        1.95,
        pair.recoveredId,
        recoveredFrame,
        false,
        expression,
        recoveredEngaged
      );
      ctx.fillStyle = darkBg ? '#7BD3B6' : '#1F6E61';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PULIH', 326, h - 4);
    }
  }, [
    pair,
    facing,
    expression,
    recoveredEngaged,
    poseMode,
    darkBg,
    showEffects,
    showCollar,
    showAll4Dirs,
    recoveredFrame,
    atlasVersion,
    animTime,
  ]);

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
  const [tab, setTab] = useState<PreviewTab>('clinic');
  const [facing, setFacing] = useState<Direction>('E');
  const [expression, setExpression] = useState<DialogueExpression>('neutral');
  const [recoveredEngaged, setRecoveredEngaged] = useState(false);
  const [poseMode, setPoseMode] = useState<PreviewPoseMode>('stand');
  const [animateWalk, setAnimateWalk] = useState(false);
  const [darkBg, setDarkBg] = useState(true);
  const [showEffects, setShowEffects] = useState(true);
  const [showCollar, setShowCollar] = useState(true);
  const [showAll4Dirs, setShowAll4Dirs] = useState(true);
  const [showAnchors, setShowAnchors] = useState(true);
  const [monsterAnimMode, setMonsterAnimMode] = useState<MonsterAnimPreviewMode>('idle');
  const [recoveredFrame, setRecoveredFrame] = useState(6);
  const [atlasVersion, setAtlasVersion] = useState(0);
  const [monsterAtlasVersion, setMonsterAtlasVersion] = useState(0);
  const [propAtlasVersion, setPropAtlasVersion] = useState(0);
  const [animTime, setAnimTime] = useState(1.2);
  const expressionMatrixCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const recoveredStripCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pipiSendiBenchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const collarStripCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const staffCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const singleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const onReady = () => setAtlasVersion((v) => v + 1);
    spriteAtlasCache.loadAll(onReady);
    preloadPropSpriteSheets();
    const unsubProps = onPropSpritesLoaded(() => setPropAtlasVersion((v) => v + 1));
    preloadMonsterSpriteSheets();
    const unsubMonsters = onMonsterSpritesLoaded(() => setMonsterAtlasVersion((v) => v + 1));
    return () => {
      spriteAtlasCache.unsubscribe(onReady);
      unsubProps();
      unsubMonsters();
    };
  }, []);

  // Draw all 20 front & 20 rear cropped clinic props with ground anchor verification
  useEffect(() => {
    if (tab !== 'props') return;
    const canvas = propsCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = darkBg ? '#131F2C' : '#EFECE4';
    ctx.fillRect(0, 0, w, h);

    const frontImg = getPropSpriteSheetImage('front');
    const rearImg = getPropSpriteSheetImage('rear');
    if (!frontImg || !rearImg) {
      ctx.fillStyle = darkBg ? '#94A3B8' : '#52626D';
      ctx.font = '600 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('Memuatkan atlas perabot klinik...', w * 0.5, h * 0.5);
      return;
    }

    const ids = Object.keys(CLINIC_PROP_MANIFEST) as ClinicPropSpriteId[];
    const cols = 4;
    const cellW = w / cols;
    const cellH = 128;

    ids.forEach((id, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x0 = col * cellW;
      const y0 = row * cellH;
      const entry = CLINIC_PROP_MANIFEST[id];

      ctx.strokeStyle = darkBg ? 'rgba(255,255,255,0.08)' : 'rgba(26,36,43,0.08)';
      ctx.strokeRect(x0 + 4, y0 + 4, cellW - 8, cellH - 8);

      (['front', 'rear'] as const).forEach((view, vi) => {
        const img = view === 'front' ? frontImg : rearImg;
        const crop = entry[view];
        const cx = x0 + (vi === 0 ? cellW * 0.28 : cellW * 0.72);
        const footY = y0 + cellH - 28;
        const scale = Math.min(82 / Math.max(1, crop.w), 78 / Math.max(1, crop.h));
        const dx = cx - crop.anchorX * scale;
        const dy = footY - crop.anchorY * scale;
        ctx.drawImage(img, crop.x, crop.y, crop.w, crop.h, dx, dy, crop.w * scale, crop.h * scale);

        if (showAnchors) {
          ctx.strokeStyle = vi === 0 ? '#38BDF8' : '#FBBF24';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(cx - 8, footY);
          ctx.lineTo(cx + 8, footY);
          ctx.moveTo(cx, footY - 6);
          ctx.lineTo(cx, footY + 6);
          ctx.stroke();
        }
      });

      ctx.fillStyle = darkBg ? '#DCE6F0' : '#1A242B';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(id, x0 + cellW * 0.5, y0 + cellH - 10);
    });
  }, [tab, darkBg, showAnchors, propAtlasVersion]);

  useEffect(() => {
    if (!animateWalk && tab !== 'monsters') return;
    let raf = 0;
    const tick = (now: number) => {
      const t = now / 1000;
      setAnimTime(t);
      if (animateWalk) {
        setPoseMode(Math.floor(t * 3.2) % 2 === 1 ? 'stride' : 'stand');
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animateWalk, tab]);

  // Spotlight 1: Pipi Belon head on seated Sendi Tanah Liat body across all 4 bench rotations + stand->half->seated sequence
  useEffect(() => {
    if (tab !== 'clinic') return;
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

      drawBenchParts(ctx, 0, 0, slot.rot, cam, 'base_and_back');

      const standPt = gridToScreen(geom.standGx, geom.standGy, cam);
      const seatBasePt = gridToScreen(geom.seatGx, geom.seatGy, cam);
      const seatScreenPos = { x: seatBasePt.x, y: seatBasePt.y - geom.seatHeightPx * zoom };

      drawModularPreviewCharacter(ctx, standPt.x, standPt.y, zoom, {
        headId: pipiSendi.headId,
        dialogueHeadAtlas: 'patient',
        dialogueHeadRowId: pipiSendi.headId,
        expression,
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

      if (geom.backrestInFront) {
        drawBenchParts(ctx, 0, 0, slot.rot, cam, 'foreground_backrest');
      }

      ctx.fillStyle = darkBg ? '#DCE6F0' : '#1A242B';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(slot.label, slot.cx, 198);
    });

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
      dialogueHeadAtlas: 'patient',
      dialogueHeadRowId: pipiSendi.headId,
      expression,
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
    drawRecoveredPreviewCharacter(
      ctx,
      972,
      166,
      1.55,
      pipiSendi.recoveredId,
      recoveredFrame,
      false,
      expression,
      recoveredEngaged
    );
    ctx.fillStyle = darkBg ? '#7BD3B6' : '#14594E';
    ctx.fillText('PULIH (headId)', 972, 198);
  }, [tab, darkBg, expression, recoveredEngaged, showEffects, showCollar, recoveredFrame, atlasVersion, animTime]);

  // Spotlight 2: All 6 Collar & Bench-Pose rows raw crop verification
  useEffect(() => {
    if (tab !== 'clinic') return;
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
  }, [tab, darkBg, atlasVersion]);

  // Spotlight 0: 6-column expression matrix matching Sprite_Fit_Preview (Staff + Relief + Symptomatic + Recovered)
  useEffect(() => {
    if (tab !== 'clinic') return;
    const canvas = expressionMatrixCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = darkBg ? '#18222C' : '#EFECE4';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const headerH = 26;
    const labelColW = 168;
    const colW = (canvas.width - labelColW) / DIALOGUE_EXPRESSIONS.length;
    const rowH = 104;

    ctx.fillStyle = darkBg ? '#9FB2C6' : '#4A5C68';
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.textAlign = 'center';
    DIALOGUE_EXPRESSIONS.forEach((expr, ci) => {
      ctx.fillText(EXPRESSION_LABELS[expr], labelColW + ci * colW + colW * 0.5, 17);
    });

    type MatrixRow =
      | {
          kind: 'staff';
          title: string;
          subtitle: string;
          bodyRow: StaffSpriteRowId;
          headRow: StaffSpriteRowId;
          dialogueHeadId: StaffDialogueHeadId;
          relief?: boolean;
        }
      | {
          kind: 'patient';
          title: string;
          subtitle: string;
          malady: (typeof ALL_MALADIES)[number];
        }
      | {
          kind: 'recovered';
          title: string;
          subtitle: string;
          malady: (typeof ALL_MALADIES)[number];
        };

    const rows: MatrixRow[] = [
      { kind: 'staff', title: 'Dr. Nadia', subtitle: 'Staf · mo_nadia', bodyRow: 'mo_nadia', headRow: 'mo_nadia', dialogueHeadId: 'mo_nadia' },
      { kind: 'staff', title: 'Dr. Faizal', subtitle: 'Staf · staff_3 -> mo_faizal', bodyRow: 'mo_nadia', headRow: 'pharmacist', dialogueHeadId: 'mo_faizal' },
      { kind: 'staff', title: 'MO Gantian', subtitle: 'Staf Gantian (Badan shj)', bodyRow: 'mo_nadia', headRow: 'mo_nadia', dialogueHeadId: 'mo_nadia', relief: true },
      { kind: 'staff', title: 'Encik Razak', subtitle: 'Staf · general', bodyRow: 'general', headRow: 'general', dialogueHeadId: 'general' },
      { kind: 'patient', title: 'Pipi Belon', subtitle: 'Pesakit · pipi_belon', malady: 'pipi_belon' },
      { kind: 'patient', title: 'Demam Piksel', subtitle: 'Pesakit · pixelArt: true', malady: 'demam_piksel' },
      { kind: 'recovered', title: 'Bayang Tertinggal', subtitle: 'Pulih · kepala berasingan', malady: 'bayang_tertinggal' },
      { kind: 'recovered', title: 'Hujan Peribadi', subtitle: 'Pulih · kepala berasingan', malady: 'hujan_peribadi' },
    ];

    const reliefSpec = {
      id: 'relief_preview',
      mode: 'scrubs_shift' as const,
      hueDelta: 34,
      satScale: 1.05,
      lightDelta: -0.02,
    };

    rows.forEach((r, ri) => {
      const yTop = headerH + ri * rowH;
      ctx.strokeStyle = darkBg ? 'rgba(255,255,255,0.08)' : 'rgba(26,36,43,0.1)';
      ctx.beginPath();
      ctx.moveTo(10, yTop);
      ctx.lineTo(canvas.width - 10, yTop);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = darkBg ? '#E2ECF5' : '#143672';
      ctx.font = '700 12px ui-sans-serif, system-ui, sans-serif';
      ctx.fillText(r.title, 14, yTop + 44);
      ctx.fillStyle = darkBg ? '#8EA4B8' : '#5A6A74';
      ctx.font = '500 10px ui-monospace, monospace';
      ctx.fillText(r.subtitle, 14, yTop + 60);

      DIALOGUE_EXPRESSIONS.forEach((expr, ci) => {
        const cx = labelColW + ci * colW + colW * 0.5;
        const cy = yTop + rowH - 12;
        const dir: Direction = expr === 'rear' ? 'N' : 'E';
        if (r.kind === 'staff') {
          drawModularPreviewCharacter(ctx, cx, cy, 1.48, {
            headId: r.headRow,
            dialogueHeadAtlas: 'staff',
            dialogueHeadRowId: r.dialogueHeadId,
            expression: expr,
            bodyId: r.bodyRow,
            facing: dir,
            stride: false,
            recolour: r.relief ? reliefSpec : undefined,
            showEffects: false,
            showAccessory: false,
            animTime,
          });
        } else if (r.kind === 'patient') {
          drawModularPreviewCharacter(ctx, cx, cy, 1.48, {
            headId: r.malady,
            dialogueHeadAtlas: 'patient',
            dialogueHeadRowId: r.malady,
            expression: expr,
            bodyId: r.malady,
            facing: dir,
            stride: false,
            showEffects: false,
            showAccessory: false,
            animTime,
          });
        } else {
          const recFrame = expr === 'rear' ? 2 : 4;
          drawRecoveredPreviewCharacter(
            ctx,
            cx,
            cy,
            1.42,
            r.malady,
            recFrame,
            false,
            expr,
            true
          );
        }
      });
    });
  }, [tab, darkBg, atlasVersion, animTime]);

  // Spotlight 0b: Recovered patients across walk/blink/slip/wave with expression + engaged state
  useEffect(() => {
    if (tab !== 'clinic') return;
    const canvas = recoveredStripCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = darkBg ? '#18222C' : '#EFECE4';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const frameCols = [
      { frame: 0, label: '0: Jalan F1' },
      { frame: 2, label: '2: Jalan R1' },
      { frame: 4, label: '4: Berdiri' },
      { frame: 5, label: '5: Kelip (Blink)' },
      { frame: 6, label: '6: Slip Discaj' },
      { frame: 7, label: '7: Lambai' },
    ];
    const labelW = 148;
    const colW = (canvas.width - labelW) / frameCols.length;
    const rowH = 92;
    const headH = 24;

    ctx.fillStyle = darkBg ? '#9FB2C6' : '#4A5C68';
    ctx.font = '700 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    frameCols.forEach((fc, ci) => {
      ctx.fillText(fc.label, labelW + ci * colW + colW * 0.5, 16);
    });

    ALL_MALADIES.forEach((mId, ri) => {
      const yTop = headH + ri * rowH;
      ctx.strokeStyle = darkBg ? 'rgba(255,255,255,0.08)' : 'rgba(26,36,43,0.1)';
      ctx.beginPath();
      ctx.moveTo(8, yTop);
      ctx.lineTo(canvas.width - 8, yTop);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = darkBg ? '#E2ECF5' : '#143672';
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.fillText(mId, 12, yTop + 48);

      frameCols.forEach((fc, ci) => {
        const cx = labelW + ci * colW + colW * 0.5;
        const cy = yTop + rowH - 10;
        drawRecoveredPreviewCharacter(
          ctx,
          cx,
          cy,
          1.34,
          mId,
          fc.frame,
          false,
          expression,
          recoveredEngaged
        );
      });
    });
  }, [tab, darkBg, expression, recoveredEngaged, atlasVersion]);

  // Draw 7 staff previews (including Dr. Faizal mo_faizal + Relief MO) + 6 single-malady rows
  useEffect(() => {
    if (tab !== 'clinic') return;
    const sCanvas = staffCanvasRef.current;
    if (sCanvas) {
      const ctx = sCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = darkBg ? '#18222C' : '#EFECE4';
        ctx.fillRect(0, 0, sCanvas.width, sCanvas.height);
        const reliefRecolour = {
          id: 'relief_strip',
          mode: 'scrubs_shift' as const,
          hueDelta: 36,
          satScale: 1.05,
          lightDelta: -0.02,
        };
        const stepX = sCanvas.width / STAFF_PREVIEW_SLOTS.length;
        STAFF_PREVIEW_SLOTS.forEach((slot, idx) => {
          const cx = stepX * 0.5 + idx * stepX;
          const cy = 128;
          drawModularPreviewCharacter(ctx, cx, cy, 1.65, {
            headId: slot.headRow,
            dialogueHeadAtlas: 'staff',
            dialogueHeadRowId: slot.dialogueHeadId,
            expression,
            bodyId: slot.bodyRow,
            facing,
            stride: poseMode === 'stride',
            recolour: slot.reliefRecolour ? reliefRecolour : undefined,
            showEffects: false,
            showAccessory: true,
            animTime,
          });
          ctx.fillStyle = darkBg ? '#DCE6F0' : '#1A242B';
          ctx.font = '600 10px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(slot.label, cx, 148);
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
            dialogueHeadAtlas: 'patient',
            dialogueHeadRowId: mId,
            expression,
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
  }, [tab, facing, expression, poseMode, darkBg, showEffects, atlasVersion, animTime]);

  return (
    <div className="fixed inset-0 z-50 bg-[#101820]/80 backdrop-blur-xs overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-7xl bg-[#F7F5EF] text-[#1A242B] rounded-2xl border border-[#CFCAC0] shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#DED9CC] flex flex-wrap items-center justify-between gap-3 bg-white">
          <div>
            <h2 className="font-display font-extrabold text-base text-[#143672]">
              Pratonton Pembangunan Sprite — Klinik &amp; 12 Raksasa BIUS!
            </h2>
            <p className="text-xs text-[#5A6A74] mt-0.5">
              Semak semua 12 baris raksasa BIUS! (8 bingkai, matte latar terang/gelap, titik sauh tanah) dan sprite modular klinik.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTab('monsters')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                tab === 'monsters'
                  ? 'bg-[#1D4E9E] text-white'
                  : 'bg-[#F5F2EA] border border-[#CFCAC0] text-[#2A3842]'
              }`}
            >
              12 Raksasa BIUS! (8 Bingkai)
            </button>
            <button
              onClick={() => setTab('clinic')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                tab === 'clinic'
                  ? 'bg-[#1D4E9E] text-white'
                  : 'bg-[#F5F2EA] border border-[#CFCAC0] text-[#2A3842]'
              }`}
            >
              Staf &amp; Pesakit Klinik
            </button>
            <button
              onClick={() => setTab('props')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                tab === 'props'
                  ? 'bg-[#1D4E9E] text-white'
                  : 'bg-[#F5F2EA] border border-[#CFCAC0] text-[#2A3842]'
              }`}
            >
              Perabot Klinik (Depan/Belakang)
            </button>
            <button
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#1A242B] text-white rounded-lg hover:bg-[#2C3A45] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Tutup
            </button>
          </div>
        </div>

        {tab === 'props' ? (
          <>
            <div className="px-5 py-3 border-b border-[#DED9CC] bg-[#F5F2EA] flex flex-wrap items-center gap-2.5 text-xs">
              <button
                onClick={() => setDarkBg((v) => !v)}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                  darkBg ? 'bg-[#18222C] text-white' : 'bg-white border border-[#CFCAC0] text-[#2A3842]'
                }`}
              >
                Latar: {darkBg ? 'Gelap (Uji Matte)' : 'Terang (Klinik)'}
              </button>
              <button
                onClick={() => setShowAnchors((v) => !v)}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                  showAnchors ? 'bg-[#1F6E61] text-white' : 'bg-white border border-[#CFCAC0] text-[#2A3842]'
                }`}
              >
                Titik Sauh Tanah: {showAnchors ? 'Aktif' : 'Padam'}
              </button>
              <span className="text-[#5A6A74]">
                Kiri setiap petak: Hadapan (biru) · Kanan setiap petak: Belakang (kuning)
              </span>
            </div>
            <div className="p-5">
              <canvas
                ref={propsCanvasRef}
                width={1080}
                height={640}
                className="w-full h-auto rounded-xl border border-black/10 block"
              />
            </div>
          </>
        ) : tab === 'monsters' ? (
          <>
            <div className="px-5 py-3 border-b border-[#DED9CC] bg-[#F5F2EA] flex flex-wrap items-center gap-2.5 text-xs">
              <button
                onClick={() => setDarkBg((v) => !v)}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                  darkBg ? 'bg-[#18222C] text-white' : 'bg-white border border-[#CFCAC0] text-[#2A3842]'
                }`}
              >
                Latar: {darkBg ? 'Gelap (Uji Matte)' : 'Terang (Klinik)'}
              </button>
              <button
                onClick={() => setShowAnchors((v) => !v)}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                  showAnchors ? 'bg-[#1F6E61] text-white' : 'bg-white border border-[#CFCAC0] text-[#2A3842]'
                }`}
              >
                Garis Sauh Tanah: {showAnchors ? 'Aktif' : 'Padam'}
              </button>
              <div className="flex items-center gap-1">
                {(
                  [
                    ['idle', 'Idle (1–2)'],
                    ['windup', 'Wind-up (3)'],
                    ['release', 'Release (3→4)'],
                    ['hit', 'Hit/Stagger (5–6)'],
                    ['defeat', 'Defeat (7–8)'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    onClick={() => setMonsterAnimMode(mode)}
                    className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                      monsterAnimMode === mode
                        ? 'bg-[#1D4E9E] text-white'
                        : 'bg-white border border-[#CFCAC0] text-[#2A3842]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-5 space-y-3">
              {BIUS_MONSTER_DOSSIER.map((m) => (
                <section
                  key={m.id}
                  className="p-3 bg-white border border-[#DED9CC] rounded-xl space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="font-display font-bold text-[#143672]">
                      #{m.number} {m.nameBm} ({m.category}) — {m.titleEn}
                    </div>
                    <div className="font-mono text-[10px] text-[#5E6E78]">
                      sheet: {MONSTER_SPRITE_MANIFEST[m.id].sheetKey} · nominalH:{' '}
                      {MONSTER_SPRITE_MANIFEST[m.id].nominalHeight}px
                    </div>
                  </div>
                  <MonsterRowStrip
                    monsterId={m.id}
                    darkBg={darkBg}
                    showAnchors={showAnchors}
                    animMode={monsterAnimMode}
                    monsterAtlasVersion={monsterAtlasVersion}
                    animTime={animTime}
                  />
                </section>
              ))}
            </div>
          </>
        ) : (
          <>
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
                value={expression}
                onChange={(e) => setExpression(e.target.value as DialogueExpression)}
                aria-label="Pilih Ekspresi Kepala"
                className="px-2 py-1 bg-white border border-[#1D4E9E] rounded font-semibold text-[#143672]"
              >
                {DIALOGUE_EXPRESSIONS.map((expr) => (
                  <option key={expr} value={expr}>
                    Ekspresi: {EXPRESSION_LABELS[expr]} ({expr})
                  </option>
                ))}
              </select>

              <button
                onClick={() => setRecoveredEngaged((v) => !v)}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                  recoveredEngaged ? 'bg-[#1D4E9E] text-white' : 'bg-white border border-[#CFCAC0] text-[#2A3842]'
                }`}
              >
                Pulih Terlibat Bual: {recoveredEngaged ? 'Ya' : 'Tidak (Kelip Asal)'}
              </button>

              <select
                value={recoveredFrame}
                onChange={(e) => setRecoveredFrame(Number(e.target.value))}
                className="px-2 py-1 bg-white border border-[#CFCAC0] rounded font-semibold text-[#2A3842]"
              >
                <option value={0}>Pulih: Jalan Hadapan 1</option>
                <option value={2}>Pulih: Jalan Belakang 1</option>
                <option value={4}>Pulih: Berdiri</option>
                <option value={5}>Pulih: Kelip Mata (Blink)</option>
                <option value={6}>Pulih: Slip Discaj</option>
                <option value={7}>Pulih: Lambai</option>
              </select>
            </div>

            <div className="p-5 space-y-6">
              <section className="p-3 bg-white border border-[#DED9CC] rounded-xl space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-sm text-[#143672]">
                    Matriks 6 Ekspresi Kepala (Staf, Dr. Faizal, Gantian, Pesakit &amp; Pulih)
                  </h3>
                  <span className="font-mono text-[11px] text-[#1F6E61]">
                    headScale = zoom / 4 · look_at_player tanpa cermin · kepala gantian kekal asli
                  </span>
                </div>
                <canvas
                  ref={expressionMatrixCanvasRef}
                  width={1040}
                  height={864}
                  className="w-full h-auto rounded-lg border border-black/10 block"
                />
              </section>

              <section className="p-3 bg-white border border-[#DED9CC] rounded-xl space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-sm text-[#143672]">
                    Semakan Pesakit Pulih (Badan Tanpa Kepala + Kepala Ekspresi, Kelip Bingkai 5, Slip &amp; Lambai)
                  </h3>
                  <span className="font-mono text-[11px] text-[#1F6E61]">
                    Ekspresi: {expression} · Terlibat Bual: {recoveredEngaged ? 'Ya' : 'Tidak'}
                  </span>
                </div>
                <canvas
                  ref={recoveredStripCanvasRef}
                  width={1040}
                  height={582}
                  className="w-full h-auto rounded-lg border border-black/10 block"
                />
              </section>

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
                          expression={expression}
                          recoveredEngaged={recoveredEngaged}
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

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <section className="p-3 bg-white border border-[#DED9CC] rounded-xl space-y-2">
                  <h3 className="font-display font-bold text-xs text-[#143672]">
                    7 Baris Staf Modular (Termasuk Dr. Faizal mo_faizal &amp; Staf Gantian)
                  </h3>
                  <canvas
                    ref={staffCanvasRef}
                    width={820}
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
          </>
        )}
      </div>
    </div>
  );
};
