import React, { useEffect, useRef, useState } from 'react';
import { drawDialogueHeadPortrait } from '../render/characterSprites';
import type {
  DialogueExpression,
  DialogueHeadAtlasKind,
  StaffDialogueHeadId,
} from '../render/dialogueHeadManifest';
import { spriteAtlasCache } from '../render/spriteCache';
import type { MaladyId, ModularRowId } from '../render/spriteManifest';

interface ActorHeadPortraitProps {
  atlasKind: DialogueHeadAtlasKind;
  rowId: StaffDialogueHeadId | MaladyId;
  expression: DialogueExpression;
  fallbackModularRowId?: ModularRowId;
  size?: number;
  className?: string;
  alt?: string;
}

export const ActorHeadPortrait: React.FC<ActorHeadPortraitProps> = ({
  atlasKind,
  rowId,
  expression,
  fallbackModularRowId,
  size = 48,
  className = '',
  alt = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [atlasTick, setAtlasTick] = useState(0);

  useEffect(() => {
    const onReady = () => setAtlasTick((v) => v + 1);
    spriteAtlasCache.loadAll(onReady);
    return () => spriteAtlasCache.unsubscribe(onReady);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const px = Math.round(size * dpr);
    if (canvas.width !== px || canvas.height !== px) {
      canvas.width = px;
      canvas.height = px;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawDialogueHeadPortrait(ctx, size, atlasKind, rowId, expression, fallbackModularRowId);
  }, [atlasKind, rowId, expression, fallbackModularRowId, size, atlasTick]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      style={{ width: `${size}px`, height: `${size}px` }}
      className={`shrink-0 block ${className}`}
    />
  );
};
