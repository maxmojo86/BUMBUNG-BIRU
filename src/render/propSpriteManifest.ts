// Auto-generated from supplied Service, Waiting Room & Utility 4x4 Sprite Atlases via scripts/buildUiAndPropAssets.mjs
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
}

export interface BenchMountCalibration {
  baseMountX: number;
  baseMountY: number;
  backrestMountX: number;
  backrestMountY: number;
  backrestScaleRatio: number;
  cushionTopY: number;
}

export interface AffineSourceTri {
  p1Bot: readonly [number, number];
  p2Bot: readonly [number, number];
  p1Top: readonly [number, number];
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
      "w": 241,
      "h": 281,
      "anchorX": 114.5,
      "anchorY": 236,
      "maxExtent": 4.1324,
      "floorPlate": {
        "left": [
          8,
          253
        ],
        "right": [
          221,
          219
        ],
        "near": [
          62,
          278
        ]
      }
    },
    "rear": {
      "x": 8,
      "y": 13,
      "w": 239,
      "h": 277,
      "anchorX": 123,
      "anchorY": 233,
      "maxExtent": 4.7059,
      "floorPlate": {
        "left": [
          15,
          259
        ],
        "right": [
          231,
          207
        ],
        "near": [
          45,
          274
        ]
      }
    }
  },
  "fast_reg_terminal": {
    "id": "fast_reg_terminal",
    "front": {
      "x": 257,
      "y": 35,
      "w": 151,
      "h": 254,
      "anchorX": 75,
      "anchorY": 219.5,
      "maxExtent": 2.5295,
      "floorPlate": {
        "left": [
          4,
          227
        ],
        "right": [
          146,
          212
        ],
        "near": [
          60,
          251
        ]
      }
    },
    "rear": {
      "x": 255,
      "y": 36,
      "w": 158,
      "h": 254,
      "anchorX": 79,
      "anchorY": 217.5,
      "maxExtent": 2.6471,
      "floorPlate": {
        "left": [
          4,
          225
        ],
        "right": [
          154,
          210
        ],
        "near": [
          63,
          251
        ]
      }
    }
  },
  "consultation_desk": {
    "id": "consultation_desk",
    "front": {
      "x": 416,
      "y": 49,
      "w": 241,
      "h": 240,
      "anchorX": 120,
      "anchorY": 195.5,
      "maxExtent": 4.0295,
      "floorPlate": {
        "left": [
          12,
          210
        ],
        "right": [
          228,
          181
        ],
        "near": [
          73,
          236
        ]
      }
    },
    "rear": {
      "x": 421,
      "y": 57,
      "w": 238,
      "h": 233,
      "anchorX": 117.5,
      "anchorY": 188,
      "maxExtent": 4.1912,
      "floorPlate": {
        "left": [
          9,
          205
        ],
        "right": [
          226,
          171
        ],
        "near": [
          59,
          229
        ]
      }
    }
  },
  "vitals_trolley": {
    "id": "vitals_trolley",
    "front": {
      "x": 665,
      "y": 8,
      "w": 156,
      "h": 281,
      "anchorX": 82.5,
      "anchorY": 250,
      "maxExtent": 2.1618,
      "floorPlate": {
        "left": [
          15,
          253
        ],
        "right": [
          150,
          247
        ],
        "near": [
          71,
          278
        ]
      }
    },
    "rear": {
      "x": 667,
      "y": 8,
      "w": 161,
      "h": 282,
      "anchorX": 77.5,
      "anchorY": 249,
      "maxExtent": 2.103,
      "floorPlate": {
        "left": [
          8,
          250
        ],
        "right": [
          147,
          248
        ],
        "near": [
          69,
          278
        ]
      }
    }
  },
  "exam_bed": {
    "id": "exam_bed",
    "front": {
      "x": 829,
      "y": 56,
      "w": 254,
      "h": 233,
      "anchorX": 125.5,
      "anchorY": 178.5,
      "maxExtent": 4.8089,
      "floorPlate": {
        "left": [
          9,
          202
        ],
        "right": [
          242,
          155
        ],
        "near": [
          72,
          229
        ]
      }
    },
    "rear": {
      "x": 836,
      "y": 68,
      "w": 266,
      "h": 222,
      "anchorX": 132.5,
      "anchorY": 165.5,
      "maxExtent": 5.0148,
      "floorPlate": {
        "left": [
          11,
          190
        ],
        "right": [
          254,
          141
        ],
        "near": [
          76,
          218
        ]
      }
    }
  },
  "obs_bed": {
    "id": "obs_bed",
    "front": {
      "x": 1091,
      "y": 46,
      "w": 260,
      "h": 243,
      "anchorX": 133,
      "anchorY": 188.5,
      "maxExtent": 4.3236,
      "floorPlate": {
        "left": [
          19,
          205
        ],
        "right": [
          247,
          172
        ],
        "near": [
          107,
          239
        ]
      }
    },
    "rear": {
      "x": 1110,
      "y": 76,
      "w": 269,
      "h": 214,
      "anchorX": 130.5,
      "anchorY": 155,
      "maxExtent": 4.603,
      "floorPlate": {
        "left": [
          8,
          172
        ],
        "right": [
          253,
          138
        ],
        "near": [
          101,
          210
        ]
      }
    }
  },
  "pharmacy_counter": {
    "id": "pharmacy_counter",
    "front": {
      "x": 8,
      "y": 297,
      "w": 283,
      "h": 288,
      "anchorX": 140.5,
      "anchorY": 240,
      "maxExtent": 5.1324,
      "floorPlate": {
        "left": [
          9,
          260
        ],
        "right": [
          272,
          220
        ],
        "near": [
          56,
          285
        ]
      }
    },
    "rear": {
      "x": 8,
      "y": 328,
      "w": 264,
      "h": 261,
      "anchorX": 135,
      "anchorY": 216,
      "maxExtent": 4.5,
      "floorPlate": {
        "left": [
          15,
          230
        ],
        "right": [
          255,
          202
        ],
        "near": [
          64,
          257
        ]
      }
    }
  },
  "med_shelf": {
    "id": "med_shelf",
    "front": {
      "x": 299,
      "y": 298,
      "w": 180,
      "h": 287,
      "anchorX": 88,
      "anchorY": 255.5,
      "maxExtent": 2.853,
      "floorPlate": {
        "left": [
          6,
          262
        ],
        "right": [
          170,
          249
        ],
        "near": [
          48,
          284
        ]
      }
    },
    "rear": {
      "x": 280,
      "y": 301,
      "w": 178,
      "h": 288,
      "anchorX": 88.5,
      "anchorY": 255,
      "maxExtent": 2.9265,
      "floorPlate": {
        "left": [
          8,
          263
        ],
        "right": [
          169,
          247
        ],
        "near": [
          47,
          284
        ]
      }
    }
  },
  "queue_sign": {
    "id": "queue_sign",
    "front": {
      "x": 487,
      "y": 322,
      "w": 129,
      "h": 263,
      "anchorX": 63.5,
      "anchorY": 236,
      "maxExtent": 1.9559,
      "floorPlate": {
        "left": [
          5,
          240
        ],
        "right": [
          122,
          232
        ],
        "near": [
          50,
          260
        ]
      }
    },
    "rear": {
      "x": 466,
      "y": 323,
      "w": 129,
      "h": 266,
      "anchorX": 64.5,
      "anchorY": 239.5,
      "maxExtent": 2.0442,
      "floorPlate": {
        "left": [
          6,
          245
        ],
        "right": [
          123,
          234
        ],
        "near": [
          45,
          262
        ]
      }
    }
  },
  "vending_machine": {
    "id": "vending_machine",
    "front": {
      "x": 624,
      "y": 321,
      "w": 183,
      "h": 264,
      "anchorX": 90,
      "anchorY": 235.5,
      "maxExtent": 2.7059,
      "floorPlate": {
        "left": [
          11,
          242
        ],
        "right": [
          169,
          229
        ],
        "near": [
          58,
          261
        ]
      }
    },
    "rear": {
      "x": 603,
      "y": 322,
      "w": 185,
      "h": 267,
      "anchorX": 92,
      "anchorY": 236.5,
      "maxExtent": 2.7648,
      "floorPlate": {
        "left": [
          13,
          244
        ],
        "right": [
          171,
          229
        ],
        "near": [
          61,
          264
        ]
      }
    }
  },
  "recliner_chair": {
    "id": "recliner_chair",
    "front": {
      "x": 815,
      "y": 328,
      "w": 229,
      "h": 257,
      "anchorX": 118.5,
      "anchorY": 216.5,
      "maxExtent": 3.1324,
      "floorPlate": {
        "left": [
          15,
          215
        ],
        "right": [
          222,
          218
        ],
        "near": [
          100,
          254
        ]
      }
    },
    "rear": {
      "x": 796,
      "y": 351,
      "w": 228,
      "h": 238,
      "anchorX": 117,
      "anchorY": 201.5,
      "maxExtent": 2.9706,
      "floorPlate": {
        "left": [
          21,
          204
        ],
        "right": [
          213,
          199
        ],
        "near": [
          90,
          234
        ]
      }
    }
  },
  "wall_fan": {
    "id": "wall_fan",
    "front": {
      "x": 1052,
      "y": 297,
      "w": 141,
      "h": 288,
      "anchorX": 55.5,
      "anchorY": 263,
      "maxExtent": 1.5148,
      "floorPlate": {
        "left": [
          4,
          263
        ],
        "right": [
          107,
          263
        ],
        "near": [
          56,
          284
        ]
      }
    },
    "rear": {
      "x": 1032,
      "y": 298,
      "w": 138,
      "h": 291,
      "anchorX": 84.5,
      "anchorY": 266,
      "maxExtent": 1.4853,
      "floorPlate": {
        "left": [
          34,
          266
        ],
        "right": [
          135,
          266
        ],
        "near": [
          85,
          287
        ]
      }
    }
  },
  "waste_bin": {
    "id": "waste_bin",
    "front": {
      "x": 8,
      "y": 628,
      "w": 172,
      "h": 249,
      "anchorX": 85,
      "anchorY": 213.5,
      "maxExtent": 2.1471,
      "floorPlate": {
        "left": [
          15,
          215
        ],
        "right": [
          155,
          212
        ],
        "near": [
          79,
          245
        ]
      }
    },
    "rear": {
      "x": 8,
      "y": 624,
      "w": 168,
      "h": 250,
      "anchorX": 84.5,
      "anchorY": 216,
      "maxExtent": 2.25,
      "floorPlate": {
        "left": [
          14,
          219
        ],
        "right": [
          155,
          213
        ],
        "near": [
          70,
          246
        ]
      }
    }
  },
  "mop_bucket": {
    "id": "mop_bucket",
    "front": {
      "x": 188,
      "y": 593,
      "w": 193,
      "h": 284,
      "anchorX": 96,
      "anchorY": 252.5,
      "maxExtent": 2.4412,
      "floorPlate": {
        "left": [
          24,
          258
        ],
        "right": [
          168,
          247
        ],
        "near": [
          81,
          280
        ]
      }
    },
    "rear": {
      "x": 184,
      "y": 602,
      "w": 192,
      "h": 272,
      "anchorX": 93.5,
      "anchorY": 238.5,
      "maxExtent": 2.5442,
      "floorPlate": {
        "left": [
          20,
          245
        ],
        "right": [
          167,
          232
        ],
        "near": [
          78,
          269
        ]
      }
    }
  },
  "bench_base": {
    "id": "bench_base",
    "front": {
      "x": 389,
      "y": 694,
      "w": 231,
      "h": 183,
      "anchorX": 114.5,
      "anchorY": 134,
      "maxExtent": 3.5736,
      "floorPlate": {
        "left": [
          7,
          138
        ],
        "right": [
          222,
          130
        ],
        "near": [
          83,
          179
        ]
      }
    },
    "rear": {
      "x": 384,
      "y": 698,
      "w": 228,
      "h": 176,
      "anchorX": 115,
      "anchorY": 130.5,
      "maxExtent": 3.5589,
      "floorPlate": {
        "left": [
          9,
          138
        ],
        "right": [
          221,
          123
        ],
        "near": [
          78,
          172
        ]
      }
    }
  },
  "bench_backrest": {
    "id": "bench_backrest",
    "front": {
      "x": 628,
      "y": 707,
      "w": 197,
      "h": 170,
      "anchorX": 100,
      "anchorY": 141,
      "maxExtent": 3.3236,
      "floorPlate": {
        "left": [
          31,
          163
        ],
        "right": [
          169,
          119
        ],
        "near": [
          38,
          166
        ]
      }
    },
    "rear": {
      "x": 620,
      "y": 703,
      "w": 209,
      "h": 171,
      "anchorX": 94,
      "anchorY": 132,
      "maxExtent": 3.6471,
      "floorPlate": {
        "left": [
          5,
          145
        ],
        "right": [
          183,
          119
        ],
        "near": [
          42,
          168
        ]
      }
    }
  },
  "rest_table": {
    "id": "rest_table",
    "front": {
      "x": 833,
      "y": 667,
      "w": 194,
      "h": 210,
      "anchorX": 96,
      "anchorY": 165.5,
      "maxExtent": 2.5589,
      "floorPlate": {
        "left": [
          14,
          168
        ],
        "right": [
          178,
          163
        ],
        "near": [
          92,
          206
        ]
      }
    },
    "rear": {
      "x": 837,
      "y": 662,
      "w": 191,
      "h": 212,
      "anchorX": 95.5,
      "anchorY": 166,
      "maxExtent": 2.7206,
      "floorPlate": {
        "left": [
          13,
          171
        ],
        "right": [
          178,
          161
        ],
        "near": [
          88,
          208
        ]
      }
    }
  },
  "obs_monitor": {
    "id": "obs_monitor",
    "front": {
      "x": 1035,
      "y": 598,
      "w": 127,
      "h": 279,
      "anchorX": 58.5,
      "anchorY": 251,
      "maxExtent": 1.603,
      "floorPlate": {
        "left": [
          4,
          251
        ],
        "right": [
          113,
          251
        ],
        "near": [
          59,
          276
        ]
      }
    },
    "rear": {
      "x": 1036,
      "y": 597,
      "w": 126,
      "h": 277,
      "anchorX": 68,
      "anchorY": 248,
      "maxExtent": 1.5295,
      "floorPlate": {
        "left": [
          16,
          248
        ],
        "right": [
          120,
          248
        ],
        "near": [
          68,
          273
        ]
      }
    }
  },
  "bius_console": {
    "id": "bius_console",
    "front": {
      "x": 8,
      "y": 885,
      "w": 198,
      "h": 278,
      "anchorX": 93.5,
      "anchorY": 245,
      "maxExtent": 2.3971,
      "floorPlate": {
        "left": [
          12,
          245
        ],
        "right": [
          175,
          245
        ],
        "near": [
          79,
          274
        ]
      }
    },
    "rear": {
      "x": 8,
      "y": 882,
      "w": 190,
      "h": 278,
      "anchorX": 94.5,
      "anchorY": 244.5,
      "maxExtent": 2.3089,
      "floorPlate": {
        "left": [
          18,
          244
        ],
        "right": [
          171,
          245
        ],
        "near": [
          75,
          274
        ]
      }
    }
  },
  "bius_beacon": {
    "id": "bius_beacon",
    "front": {
      "x": 214,
      "y": 926,
      "w": 166,
      "h": 237,
      "anchorX": 81.5,
      "anchorY": 206.5,
      "maxExtent": 2.1912,
      "floorPlate": {
        "left": [
          12,
          209
        ],
        "right": [
          151,
          204
        ],
        "near": [
          60,
          233
        ]
      }
    },
    "rear": {
      "x": 206,
      "y": 923,
      "w": 165,
      "h": 237,
      "anchorX": 81.5,
      "anchorY": 204.5,
      "maxExtent": 2.2206,
      "floorPlate": {
        "left": [
          11,
          207
        ],
        "right": [
          152,
          202
        ],
        "near": [
          63,
          233
        ]
      }
    }
  },
  "clinic_door": {
    "id": "clinic_door",
    "front": {
      "x": 388,
      "y": 889,
      "w": 185,
      "h": 274,
      "anchorX": 92.5,
      "anchorY": 236,
      "maxExtent": 4.1618,
      "floorPlate": {
        "left": [
          5,
          263
        ],
        "right": [
          180,
          209
        ],
        "near": [
          23,
          271
        ]
      }
    },
    "rear": {
      "x": 379,
      "y": 885,
      "w": 183,
      "h": 275,
      "anchorX": 91,
      "anchorY": 236,
      "maxExtent": 4.1177,
      "floorPlate": {
        "left": [
          5,
          209
        ],
        "right": [
          177,
          263
        ],
        "near": [
          160,
          271
        ]
      }
    }
  },
  "half_wall": {
    "id": "half_wall",
    "front": {
      "x": 581,
      "y": 925,
      "w": 217,
      "h": 238,
      "anchorX": 106.5,
      "anchorY": 190,
      "maxExtent": 5.1912,
      "floorPlate": {
        "left": [
          4,
          227
        ],
        "right": [
          209,
          153
        ],
        "near": [
          23,
          235
        ]
      }
    },
    "rear": {
      "x": 570,
      "y": 923,
      "w": 215,
      "h": 237,
      "anchorX": 107.5,
      "anchorY": 190.5,
      "maxExtent": 5.0442,
      "floorPlate": {
        "left": [
          7,
          155
        ],
        "right": [
          208,
          226
        ],
        "near": [
          190,
          234
        ]
      }
    }
  },
  "floor_tile": {
    "id": "floor_tile",
    "front": {
      "x": 806,
      "y": 1006,
      "w": 253,
      "h": 157,
      "anchorX": 126,
      "anchorY": 80.5,
      "maxExtent": 4.2648,
      "floorPlate": {
        "left": [
          4,
          81
        ],
        "right": [
          248,
          80
        ],
        "near": [
          126,
          153
        ]
      }
    },
    "rear": {
      "x": 793,
      "y": 1003,
      "w": 253,
      "h": 157,
      "anchorX": 126,
      "anchorY": 81,
      "maxExtent": 4.3236,
      "floorPlate": {
        "left": [
          5,
          81
        ],
        "right": [
          247,
          81
        ],
        "near": [
          127,
          154
        ]
      }
    }
  },
  "waiting_bench": {
    "id": "waiting_bench",
    "front": {
      "x": 1067,
      "y": 917,
      "w": 206,
      "h": 246,
      "anchorX": 103.5,
      "anchorY": 198,
      "maxExtent": 3.2795,
      "floorPlate": {
        "left": [
          9,
          206
        ],
        "right": [
          198,
          190
        ],
        "near": [
          82,
          243
        ]
      }
    },
    "rear": {
      "x": 1054,
      "y": 925,
      "w": 213,
      "h": 235,
      "anchorX": 105.5,
      "anchorY": 188.5,
      "maxExtent": 3.4853,
      "floorPlate": {
        "left": [
          13,
          194
        ],
        "right": [
          198,
          183
        ],
        "near": [
          72,
          231
        ]
      }
    }
  }
} as const;

export const BENCH_SPRITE_MOUNT: Record<'front' | 'rear', BenchMountCalibration> = {
  "front": {
    "baseMountX": 84.1,
    "baseMountY": 43.5,
    "backrestMountX": 100.2,
    "backrestMountY": 143.5,
    "backrestScaleRatio": 0.844,
    "cushionTopY": 66
  },
  "rear": {
    "baseMountX": 150.8,
    "baseMountY": 94,
    "backrestMountX": 109.5,
    "backrestMountY": 144,
    "backrestScaleRatio": 0.757,
    "cushionTopY": 56
  }
} as const;

export const CONSTRUCTION_ART_QUADS = {
  "wallPlusY": {
    "exterior": {
      "p1Bot": [
        189,
        162
      ],
      "p2Bot": [
        27,
        233
      ],
      "p1Top": [
        189,
        5
      ]
    },
    "interior": {
      "p1Bot": [
        189,
        162
      ],
      "p2Bot": [
        27,
        233
      ],
      "p1Top": [
        189,
        44
      ]
    }
  },
  "wallPlusX": {
    "exterior": {
      "p1Bot": [
        27,
        163
      ],
      "p2Bot": [
        187,
        233
      ],
      "p1Top": [
        27,
        4
      ]
    },
    "interior": {
      "p1Bot": [
        27,
        163
      ],
      "p2Bot": [
        187,
        233
      ],
      "p1Top": [
        27,
        46
      ]
    }
  },
  "doorPlusY": {
    "jamb0": {
      "p1Bot": [
        173,
        212
      ],
      "p2Bot": [
        154,
        217
      ],
      "p1Top": [
        173,
        8
      ]
    },
    "jamb1": {
      "p1Bot": [
        32,
        267
      ],
      "p2Bot": [
        11,
        266
      ],
      "p1Top": [
        32,
        52
      ]
    },
    "threshold": {
      "p1Bot": [
        154,
        217
      ],
      "p2Bot": [
        32,
        267
      ],
      "p1Top": [
        154,
        200
      ]
    }
  },
  "doorPlusX": {
    "jamb0": {
      "p1Bot": [
        11,
        211
      ],
      "p2Bot": [
        29,
        216
      ],
      "p1Top": [
        11,
        9
      ]
    },
    "jamb1": {
      "p1Bot": [
        153,
        267
      ],
      "p2Bot": [
        171,
        266
      ],
      "p1Top": [
        153,
        54
      ]
    },
    "threshold": {
      "p1Bot": [
        29,
        216
      ],
      "p2Bot": [
        153,
        267
      ],
      "p1Top": [
        29,
        200
      ]
    }
  },
  "floorTileInsetPx": 2
} as const;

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
