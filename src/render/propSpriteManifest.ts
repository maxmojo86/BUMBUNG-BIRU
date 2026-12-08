// Auto-generated from supplied Front & Rear Clinic Prop Atlases via scripts/buildUiAndPropAssets.mjs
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

export interface PropCropRect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Ground base contact X inside crop */
  anchorX: number;
  /** Bottommost ground contact Y inside crop */
  anchorY: number;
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
  /** Vertical alignment lift/drop in screen px at zoom=1.0 relative to bottom tile vertex */
  offsetYPx: number;
  /**
   * Explicit per-rotation sprite view & horizontal mirror mapping matching rotateOffset(1, 0, rot):
   * - rot 0   = +X (East)  = screen SE (down-right)
   * - rot 90  = +Y (South) = screen SW (down-left)
   * - rot 180 = -X (West)  = screen NW (up-left)
   * - rot 270 = -Y (North) = screen NE (up-right)
   */
  rotations: Record<Rotation, { view: 'front' | 'rear'; flipX: boolean }>;
}

export const CLINIC_PROP_SHEETS = {
  front: '/assets/props/clinic_props_front.png',
  rear: '/assets/props/clinic_props_rear.png',
} as const;

export const CLINIC_PROP_MANIFEST: Record<ClinicPropSpriteId, ClinicPropEntry> = {
  "registration_counter": {
    "id": "registration_counter",
    "front": {
      "x": 8,
      "y": 8,
      "w": 288,
      "h": 222,
      "anchorX": 115,
      "anchorY": 219
    },
    "rear": {
      "x": 8,
      "y": 8,
      "w": 284,
      "h": 227,
      "anchorX": 93,
      "anchorY": 224
    }
  },
  "fast_reg_terminal": {
    "id": "fast_reg_terminal",
    "front": {
      "x": 304,
      "y": 24,
      "w": 171,
      "h": 206,
      "anchorX": 80,
      "anchorY": 203
    },
    "rear": {
      "x": 300,
      "y": 16,
      "w": 186,
      "h": 219,
      "anchorX": 85,
      "anchorY": 216
    }
  },
  "queue_sign": {
    "id": "queue_sign",
    "front": {
      "x": 483,
      "y": 13,
      "w": 149,
      "h": 217,
      "anchorX": 70,
      "anchorY": 214
    },
    "rear": {
      "x": 494,
      "y": 20,
      "w": 157,
      "h": 215,
      "anchorX": 73,
      "anchorY": 212
    }
  },
  "waiting_bench": {
    "id": "waiting_bench",
    "front": {
      "x": 640,
      "y": 43,
      "w": 281,
      "h": 187,
      "anchorX": 68,
      "anchorY": 184
    },
    "rear": {
      "x": 659,
      "y": 52,
      "w": 284,
      "h": 183,
      "anchorX": 67,
      "anchorY": 180
    }
  },
  "wall_fan": {
    "id": "wall_fan",
    "front": {
      "x": 929,
      "y": 16,
      "w": 155,
      "h": 214,
      "anchorX": 78,
      "anchorY": 211
    },
    "rear": {
      "x": 951,
      "y": 10,
      "w": 136,
      "h": 225,
      "anchorX": 68,
      "anchorY": 222
    }
  },
  "vitals_trolley": {
    "id": "vitals_trolley",
    "front": {
      "x": 8,
      "y": 264,
      "w": 210,
      "h": 211,
      "anchorX": 81,
      "anchorY": 208
    },
    "rear": {
      "x": 8,
      "y": 255,
      "w": 222,
      "h": 204,
      "anchorX": 86,
      "anchorY": 201
    }
  },
  "consultation_desk": {
    "id": "consultation_desk",
    "front": {
      "x": 226,
      "y": 270,
      "w": 282,
      "h": 205,
      "anchorX": 145,
      "anchorY": 202
    },
    "rear": {
      "x": 238,
      "y": 266,
      "w": 311,
      "h": 193,
      "anchorX": 161,
      "anchorY": 190
    }
  },
  "exam_bed": {
    "id": "exam_bed",
    "front": {
      "x": 516,
      "y": 270,
      "w": 251,
      "h": 205,
      "anchorX": 96,
      "anchorY": 202
    },
    "rear": {
      "x": 557,
      "y": 280,
      "w": 267,
      "h": 179,
      "anchorX": 87,
      "anchorY": 176
    }
  },
  "obs_bed": {
    "id": "obs_bed",
    "front": {
      "x": 775,
      "y": 238,
      "w": 274,
      "h": 237,
      "anchorX": 105,
      "anchorY": 234
    },
    "rear": {
      "x": 832,
      "y": 243,
      "w": 290,
      "h": 216,
      "anchorX": 107,
      "anchorY": 213
    }
  },
  "recliner_chair": {
    "id": "recliner_chair",
    "front": {
      "x": 1057,
      "y": 281,
      "w": 249,
      "h": 194,
      "anchorX": 107,
      "anchorY": 191
    },
    "rear": {
      "x": 1130,
      "y": 265,
      "w": 269,
      "h": 194,
      "anchorX": 115,
      "anchorY": 191
    }
  },
  "med_shelf": {
    "id": "med_shelf",
    "front": {
      "x": 8,
      "y": 492,
      "w": 266,
      "h": 228,
      "anchorX": 98,
      "anchorY": 225
    },
    "rear": {
      "x": 8,
      "y": 472,
      "w": 264,
      "h": 239,
      "anchorX": 89,
      "anchorY": 236
    }
  },
  "pharmacy_counter": {
    "id": "pharmacy_counter",
    "front": {
      "x": 282,
      "y": 483,
      "w": 278,
      "h": 237,
      "anchorX": 101,
      "anchorY": 234
    },
    "rear": {
      "x": 280,
      "y": 468,
      "w": 297,
      "h": 243,
      "anchorX": 97,
      "anchorY": 240
    }
  },
  "vending_machine": {
    "id": "vending_machine",
    "front": {
      "x": 568,
      "y": 492,
      "w": 212,
      "h": 228,
      "anchorX": 97,
      "anchorY": 225
    },
    "rear": {
      "x": 585,
      "y": 467,
      "w": 226,
      "h": 244,
      "anchorX": 90,
      "anchorY": 241
    }
  },
  "waste_bin": {
    "id": "waste_bin",
    "front": {
      "x": 788,
      "y": 531,
      "w": 177,
      "h": 189,
      "anchorX": 81,
      "anchorY": 186
    },
    "rear": {
      "x": 819,
      "y": 506,
      "w": 190,
      "h": 205,
      "anchorX": 88,
      "anchorY": 202
    }
  },
  "mop_bucket": {
    "id": "mop_bucket",
    "front": {
      "x": 973,
      "y": 488,
      "w": 207,
      "h": 232,
      "anchorX": 94,
      "anchorY": 229
    },
    "rear": {
      "x": 1017,
      "y": 477,
      "w": 246,
      "h": 234,
      "anchorX": 109,
      "anchorY": 231
    }
  },
  "clinic_door": {
    "id": "clinic_door",
    "front": {
      "x": 8,
      "y": 728,
      "w": 198,
      "h": 211,
      "anchorX": 72,
      "anchorY": 208
    },
    "rear": {
      "x": 8,
      "y": 719,
      "w": 231,
      "h": 220,
      "anchorX": 79,
      "anchorY": 217
    }
  },
  "half_wall": {
    "id": "half_wall",
    "front": {
      "x": 214,
      "y": 759,
      "w": 259,
      "h": 180,
      "anchorX": 70,
      "anchorY": 177
    },
    "rear": {
      "x": 247,
      "y": 741,
      "w": 278,
      "h": 198,
      "anchorX": 73,
      "anchorY": 195
    }
  },
  "floor_tile": {
    "id": "floor_tile",
    "front": {
      "x": 481,
      "y": 800,
      "w": 294,
      "h": 139,
      "anchorX": 140,
      "anchorY": 136
    },
    "rear": {
      "x": 533,
      "y": 790,
      "w": 304,
      "h": 149,
      "anchorX": 150,
      "anchorY": 146
    }
  },
  "bius_console": {
    "id": "bius_console",
    "front": {
      "x": 783,
      "y": 753,
      "w": 232,
      "h": 186,
      "anchorX": 99,
      "anchorY": 183
    },
    "rear": {
      "x": 845,
      "y": 749,
      "w": 252,
      "h": 190,
      "anchorX": 114,
      "anchorY": 187
    }
  },
  "bius_beacon": {
    "id": "bius_beacon",
    "front": {
      "x": 1023,
      "y": 766,
      "w": 272,
      "h": 173,
      "anchorX": 129,
      "anchorY": 170
    },
    "rear": {
      "x": 1105,
      "y": 747,
      "w": 281,
      "h": 192,
      "anchorX": 135,
      "anchorY": 189
    }
  }
} as const;

// Front working face points SE (+X, rot 0); rear working face points NW (-X, rot 180)
const FRONT_SE_REAR_NW: Record<Rotation, { view: 'front' | 'rear'; flipX: boolean }> = {
  0: { view: 'front', flipX: false },
  90: { view: 'front', flipX: true },
  180: { view: 'rear', flipX: false },
  270: { view: 'rear', flipX: true },
};

// Front working face points SW (+Y, rot 90); rear working face points NE (-Y, rot 270)
const FRONT_SW_REAR_NE: Record<Rotation, { view: 'front' | 'rear'; flipX: boolean }> = {
  90: { view: 'front', flipX: false },
  0: { view: 'front', flipX: true },
  270: { view: 'rear', flipX: false },
  180: { view: 'rear', flipX: true },
};

// Front working face points SE (+X, rot 0); rear working face points NE (-Y, rot 270)
const FRONT_SE_REAR_NE: Record<Rotation, { view: 'front' | 'rear'; flipX: boolean }> = {
  0: { view: 'front', flipX: false },
  90: { view: 'front', flipX: true },
  270: { view: 'rear', flipX: false },
  180: { view: 'rear', flipX: true },
};

// Front working face points SW (+Y, rot 90); rear working face points NW (-X, rot 180)
const FRONT_SW_REAR_NW: Record<Rotation, { view: 'front' | 'rear'; flipX: boolean }> = {
  90: { view: 'front', flipX: false },
  0: { view: 'front', flipX: true },
  180: { view: 'rear', flipX: false },
  270: { view: 'rear', flipX: true },
};

/**
 * Explicit mapping from game FixtureKind to verified clinic prop sprites.
 * - Bench ('bench', 'backrest_bench') intentionally stays on split-layer drawBenchParts
 *   so seated patients interleave cleanly between seat base and foreground backrest!
 * - Specialist & combination machines keep their color-coded malady procedural art
 *   so players can immediately tell each malady unit apart.
 */
export const FIXTURE_SPRITE_BINDINGS: Partial<Record<FixtureKind, FixtureSpriteBinding>> = {
  registration_desk: { propId: 'registration_counter', displayWidthPx: 72, offsetYPx: -1, rotations: FRONT_SE_REAR_NW },
  fast_reg_terminal: { propId: 'fast_reg_terminal', displayWidthPx: 50, offsetYPx: -1, rotations: FRONT_SE_REAR_NW },
  sign: { propId: 'queue_sign', displayWidthPx: 44, offsetYPx: -1, rotations: FRONT_SE_REAR_NW },
  wall_fan: { propId: 'wall_fan', displayWidthPx: 44, offsetYPx: -2, rotations: FRONT_SW_REAR_NW },
  vitals_trolley: { propId: 'vitals_trolley', displayWidthPx: 54, offsetYPx: -1, rotations: FRONT_SE_REAR_NW },
  vitals_monitor: { propId: 'vitals_trolley', displayWidthPx: 48, offsetYPx: -1, rotations: FRONT_SE_REAR_NW },
  consultation_desk: { propId: 'consultation_desk', displayWidthPx: 72, offsetYPx: -1, rotations: FRONT_SW_REAR_NE },
  screening_desk: { propId: 'consultation_desk', displayWidthPx: 66, offsetYPx: -1, rotations: FRONT_SW_REAR_NE },
  exam_bed: { propId: 'exam_bed', displayWidthPx: 68, offsetYPx: -1, rotations: FRONT_SE_REAR_NE },
  obs_bed: { propId: 'obs_bed', displayWidthPx: 70, offsetYPx: -1, rotations: FRONT_SE_REAR_NW },
  recliner_chair: { propId: 'recliner_chair', displayWidthPx: 64, offsetYPx: -1, rotations: FRONT_SE_REAR_NW },
  rest_chair: { propId: 'recliner_chair', displayWidthPx: 56, offsetYPx: -1, rotations: FRONT_SE_REAR_NW },
  extra_obs_chair: { propId: 'recliner_chair', displayWidthPx: 60, offsetYPx: -1, rotations: FRONT_SE_REAR_NW },
  med_shelf: { propId: 'med_shelf', displayWidthPx: 66, offsetYPx: -1, rotations: FRONT_SE_REAR_NW },
  prepack_med_rack: { propId: 'med_shelf', displayWidthPx: 68, offsetYPx: -1, rotations: FRONT_SE_REAR_NW },
  pharmacy_counter: { propId: 'pharmacy_counter', displayWidthPx: 72, offsetYPx: -1, rotations: FRONT_SE_REAR_NW },
  vending_machine: { propId: 'vending_machine', displayWidthPx: 56, offsetYPx: -1, rotations: FRONT_SE_REAR_NW },
  integrated_exam_set: { propId: 'bius_console', displayWidthPx: 58, offsetYPx: -1, rotations: FRONT_SE_REAR_NW },
};
