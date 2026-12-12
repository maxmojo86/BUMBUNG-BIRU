export const TAP_MOVEMENT_THRESHOLD_PX = 8;
export const MIN_PINCH_DISTANCE_PX = 10;

export interface Point2D {
  x: number;
  y: number;
}

export interface Camera2D {
  panX: number;
  panY: number;
  zoom: number;
}

export interface PinchMetrics {
  distance: number;
  midX: number;
  midY: number;
}

export function supportsPointerEvents(): boolean {
  return typeof window !== 'undefined' && 'PointerEvent' in window;
}

export function safeSetPointerCapture(
  el: Element | null | undefined,
  pointerId: number
): void {
  if (!el || typeof el.setPointerCapture !== 'function') return;
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // Ignore synthetic or already-ended pointers without capture support
  }
}

export function safeReleasePointerCapture(
  el: Element | null | undefined,
  pointerId: number
): void {
  if (!el || typeof el.releasePointerCapture !== 'function') return;
  try {
    if (typeof el.hasPointerCapture === 'function') {
      if (!el.hasPointerCapture(pointerId)) return;
    }
    el.releasePointerCapture(pointerId);
  } catch {
    // Ignore already-released capture
  }
}

export function computePinchMetrics(p0: Point2D, p1: Point2D): PinchMetrics {
  return {
    distance: Math.max(MIN_PINCH_DISTANCE_PX, Math.hypot(p1.x - p0.x, p1.y - p0.y)),
    midX: (p0.x + p1.x) * 0.5,
    midY: (p0.y + p1.y) * 0.5,
  };
}

export function zoomCameraAtPoint(
  cam: Camera2D,
  targetZoom: number,
  pivotX: number,
  pivotY: number,
  minZoom: number,
  maxZoom: number
): Camera2D {
  const oldZoom = cam.zoom;
  const newZoom = Math.max(minZoom, Math.min(maxZoom, targetZoom));
  if (Math.abs(newZoom - oldZoom) < 0.0001) {
    return { ...cam, zoom: newZoom };
  }
  const scale = newZoom / oldZoom;
  return {
    panX: pivotX - (pivotX - cam.panX) * scale,
    panY: pivotY - (pivotY - cam.panY) * scale,
    zoom: newZoom,
  };
}

// ---------------------------------------------------------------------------
// Classic Clinic Canvas Gesture State Machine
// Shared between Pointer Events (standard) and Touch Events fallback (legacy)
// ---------------------------------------------------------------------------

export type ClassicToolKind = 'select' | 'build_room' | 'place_door' | 'place_fixture';
export type PointerKind = 'mouse' | 'touch' | 'pen';

export type ClassicGestureMode =
  | 'idle'
  | 'mouse_pan'
  | 'mouse_build_drag'
  | 'touch_tap_or_pan'
  | 'touch_pan'
  | 'touch_build_drag'
  | 'pinch'
  | 'suppressed';

export interface ActivePointerEntry {
  x: number;
  y: number;
  pointerType: PointerKind;
}

export interface ClassicGestureState {
  activePointers: Map<number, ActivePointerEntry>;
  mode: ClassicGestureMode;
  primaryPointerId: number | null;
  pointerType: PointerKind;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  exceededTapThreshold: boolean;
  hadMultiTouch: boolean;
  committed: boolean;
  pinchDist: number;
  pinchMidX: number;
  pinchMidY: number;
}

export function createClassicGestureState(): ClassicGestureState {
  return {
    activePointers: new Map(),
    mode: 'idle',
    primaryPointerId: null,
    pointerType: 'mouse',
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    exceededTapThreshold: false,
    hadMultiTouch: false,
    committed: false,
    pinchDist: 0,
    pinchMidX: 0,
    pinchMidY: 0,
  };
}

export function resetClassicGestureState(g: ClassicGestureState): void {
  g.activePointers.clear();
  g.mode = 'idle';
  g.primaryPointerId = null;
  g.startX = 0;
  g.startY = 0;
  g.lastX = 0;
  g.lastY = 0;
  g.exceededTapThreshold = false;
  g.hadMultiTouch = false;
  g.committed = false;
  g.pinchDist = 0;
  g.pinchMidX = 0;
  g.pinchMidY = 0;
}

export interface ClassicGestureCallbacks {
  getToolType: () => ClassicToolKind;
  onUpdateHover: (sx: number, sy: number) => void;
  onStartRoomDrag: (sx: number, sy: number) => void;
  onCancelRoomDrag: () => void;
  onCommitRoomDrag: (sx: number, sy: number) => void;
  onCommitTapAction: (sx: number, sy: number) => void;
  onPanBy: (dx: number, dy: number) => void;
  onPinchZoom: (factor: number, midX: number, midY: number, panDx: number, panDy: number) => void;
}

export interface ClassicPointerInput {
  pointerId: number;
  pointerType: PointerKind;
  button: number; // 0 primary, 1 middle, 2 right
  sx: number;
  sy: number;
}

export function normalizePointerKind(raw?: string): PointerKind {
  if (raw === 'touch' || raw === 'pen' || raw === 'mouse') return raw;
  return 'touch';
}

export function handleClassicPointerDown(
  g: ClassicGestureState,
  input: ClassicPointerInput,
  cb: ClassicGestureCallbacks
): { shouldCapture: boolean } {
  const { pointerId, pointerType, button, sx, sy } = input;

  // Desktop mouse: preserve right/middle-click pan and immediate left-click actions
  if (pointerType === 'mouse') {
    if (button === 1 || button === 2) {
      g.activePointers.set(pointerId, { x: sx, y: sy, pointerType });
      g.mode = 'mouse_pan';
      g.primaryPointerId = pointerId;
      g.pointerType = 'mouse';
      g.lastX = sx;
      g.lastY = sy;
      g.committed = false;
      return { shouldCapture: true };
    }
    if (button !== 0) {
      return { shouldCapture: false };
    }

    cb.onUpdateHover(sx, sy);
    const toolType = cb.getToolType();

    if (toolType === 'build_room') {
      g.activePointers.set(pointerId, { x: sx, y: sy, pointerType });
      g.mode = 'mouse_build_drag';
      g.primaryPointerId = pointerId;
      g.pointerType = 'mouse';
      g.startX = sx;
      g.startY = sy;
      g.lastX = sx;
      g.lastY = sy;
      g.exceededTapThreshold = false;
      g.hadMultiTouch = false;
      g.committed = false;
      cb.onStartRoomDrag(sx, sy);
      return { shouldCapture: true };
    }

    // Immediate mouse click for select / place_door / place_fixture (unchanged desktop feel)
    cb.onCommitTapAction(sx, sy);
    return { shouldCapture: false };
  }

  // Touch & pen input: track pointers and separate taps from drags/pinches
  g.activePointers.set(pointerId, { x: sx, y: sy, pointerType });

  if (g.activePointers.size === 1) {
    cb.onUpdateHover(sx, sy);
    const toolType = cb.getToolType();

    g.primaryPointerId = pointerId;
    g.pointerType = pointerType;
    g.startX = sx;
    g.startY = sy;
    g.lastX = sx;
    g.lastY = sy;
    g.exceededTapThreshold = false;
    g.hadMultiTouch = false;
    g.committed = false;

    if (toolType === 'build_room') {
      g.mode = 'touch_build_drag';
      cb.onStartRoomDrag(sx, sy);
    } else {
      g.mode = 'touch_tap_or_pan';
    }
    return { shouldCapture: true };
  }

  // Second (or more) finger down -> cancel any pending tap or room build and enter pinch/2-finger pan
  if (g.mode === 'touch_build_drag' || g.mode === 'mouse_build_drag') {
    cb.onCancelRoomDrag();
  }
  const pts = Array.from(g.activePointers.values());
  const pinch = computePinchMetrics(pts[0], pts[1]);
  g.mode = 'pinch';
  g.primaryPointerId = null;
  g.exceededTapThreshold = true;
  g.hadMultiTouch = true;
  g.pinchDist = pinch.distance;
  g.pinchMidX = pinch.midX;
  g.pinchMidY = pinch.midY;
  return { shouldCapture: true };
}

export function handleClassicPointerMove(
  g: ClassicGestureState,
  input: Pick<ClassicPointerInput, 'pointerId' | 'pointerType' | 'sx' | 'sy'>,
  cb: ClassicGestureCallbacks
): void {
  const { pointerId, pointerType, sx, sy } = input;

  if (g.activePointers.has(pointerId)) {
    g.activePointers.set(pointerId, { x: sx, y: sy, pointerType });
  }

  // Right/middle mouse panning
  if (g.mode === 'mouse_pan' && g.primaryPointerId === pointerId) {
    const dx = sx - g.lastX;
    const dy = sy - g.lastY;
    g.lastX = sx;
    g.lastY = sy;
    cb.onPanBy(dx, dy);
    return;
  }

  // Two-finger pinch zoom & pan around live midpoint (works in all tool modes)
  if (g.mode === 'pinch' && g.activePointers.size >= 2) {
    const pts = Array.from(g.activePointers.values());
    const next = computePinchMetrics(pts[0], pts[1]);
    const panDx = next.midX - g.pinchMidX;
    const panDy = next.midY - g.pinchMidY;
    const factor = next.distance / Math.max(MIN_PINCH_DISTANCE_PX, g.pinchDist);
    g.pinchDist = next.distance;
    g.pinchMidX = next.midX;
    g.pinchMidY = next.midY;
    cb.onPinchZoom(factor, next.midX, next.midY, panDx, panDy);
    return;
  }

  // Room drag preview (mouse or single-finger touch)
  if (
    (g.mode === 'mouse_build_drag' || g.mode === 'touch_build_drag') &&
    g.primaryPointerId === pointerId
  ) {
    g.lastX = sx;
    g.lastY = sy;
    cb.onUpdateHover(sx, sy);
    return;
  }

  // Single-finger touch/pen tap-versus-pan tracking
  if (
    (g.mode === 'touch_tap_or_pan' || g.mode === 'touch_pan') &&
    g.primaryPointerId === pointerId &&
    g.activePointers.size === 1
  ) {
    const totalMove = Math.hypot(sx - g.startX, sy - g.startY);
    const dx = sx - g.lastX;
    const dy = sy - g.lastY;
    g.lastX = sx;
    g.lastY = sy;

    if (totalMove >= TAP_MOVEMENT_THRESHOLD_PX) {
      g.exceededTapThreshold = true;
      if (cb.getToolType() === 'select') {
        g.mode = 'touch_pan';
      }
    }

    if (g.mode === 'touch_pan') {
      cb.onPanBy(dx, dy);
    } else if (!g.exceededTapThreshold) {
      cb.onUpdateHover(sx, sy);
    }
    return;
  }

  // Idle mouse hover readout
  if (pointerType === 'mouse' && g.activePointers.size === 0) {
    cb.onUpdateHover(sx, sy);
  }
}

export function handleClassicPointerUp(
  g: ClassicGestureState,
  input: Pick<ClassicPointerInput, 'pointerId' | 'sx' | 'sy'>,
  cb: ClassicGestureCallbacks
): void {
  const { pointerId, sx, sy } = input;
  const wasTracked = g.activePointers.has(pointerId);
  g.activePointers.delete(pointerId);

  if (!wasTracked) {
    if (g.activePointers.size === 0 && g.mode !== 'idle') {
      cb.onCancelRoomDrag();
      resetClassicGestureState(g);
    }
    return;
  }

  // If another finger is still down (e.g., lifting one finger after a pinch), suppress commits until all lift
  if (g.activePointers.size > 0) {
    if (g.mode === 'touch_build_drag' || g.mode === 'mouse_build_drag') {
      cb.onCancelRoomDrag();
    }
    g.mode = 'suppressed';
    g.primaryPointerId = null;
    g.exceededTapThreshold = true;
    g.hadMultiTouch = true;
    return;
  }

  // Final pointer lifted — evaluate whether to commit exactly one action
  const shouldCommitRoom =
    (g.mode === 'mouse_build_drag' || g.mode === 'touch_build_drag') &&
    g.primaryPointerId === pointerId &&
    !g.hadMultiTouch &&
    !g.committed;

  const shouldCommitTap =
    g.mode === 'touch_tap_or_pan' &&
    g.primaryPointerId === pointerId &&
    !g.exceededTapThreshold &&
    !g.hadMultiTouch &&
    !g.committed;

  if (shouldCommitRoom) {
    g.committed = true;
    resetClassicGestureState(g);
    cb.onCommitRoomDrag(sx, sy);
    return;
  }

  if (shouldCommitTap) {
    g.committed = true;
    resetClassicGestureState(g);
    cb.onCommitTapAction(sx, sy);
    return;
  }

  // Pan, pinch, suppressed, or threshold-exceeded placement -> clean up without committing
  cb.onCancelRoomDrag();
  resetClassicGestureState(g);
}

export function handleClassicPointerCancel(
  g: ClassicGestureState,
  pointerId: number,
  cb: Pick<ClassicGestureCallbacks, 'onCancelRoomDrag'>
): void {
  if (!g.activePointers.has(pointerId)) return;
  g.activePointers.delete(pointerId);
  cb.onCancelRoomDrag();

  if (g.activePointers.size === 0) {
    resetClassicGestureState(g);
  } else {
    g.mode = 'suppressed';
    g.primaryPointerId = null;
    g.exceededTapThreshold = true;
    g.hadMultiTouch = true;
  }
}
