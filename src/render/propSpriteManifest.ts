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
      "anchorY": 235.5,
      "maxExtent": 4.7353,
      "shearY": -0.0771,
      "stretchY": 1.1541,
      "floorPlate": {
        "left": [
          8,
          252
        ],
        "right": [
          221,
          219
        ],
        "near": [
          60,
          278
        ]
      },
      "slopeDown": 0.5,
      "slopeUp": -0.3665
    },
    "rear": {
      "x": 8,
      "y": 13,
      "w": 239,
      "h": 277,
      "anchorX": 123,
      "anchorY": 232.5,
      "maxExtent": 5.4706,
      "shearY": -0.0776,
      "stretchY": 1.1553,
      "floorPlate": {
        "left": [
          15,
          259
        ],
        "right": [
          231,
          206
        ],
        "near": [
          45,
          274
        ]
      },
      "slopeDown": 0.5,
      "slopeUp": -0.3656
    }
  },
  "fast_reg_terminal": {
    "id": "fast_reg_terminal",
    "front": {
      "x": 257,
      "y": 35,
      "w": 151,
      "h": 254,
      "anchorX": 75.5,
      "anchorY": 219.5,
      "maxExtent": 2.5442,
      "shearY": 0.0079,
      "stretchY": 1.1412,
      "floorPlate": {
        "left": [
          5,
          227
        ],
        "right": [
          146,
          212
        ],
        "near": [
          59.5,
          250.5
        ]
      },
      "slopeDown": 0.4312,
      "slopeUp": -0.4451
    },
    "rear": {
      "x": 255,
      "y": 36,
      "w": 158,
      "h": 254,
      "anchorX": 79.5,
      "anchorY": 217.5,
      "maxExtent": 2.6618,
      "shearY": 0.0048,
      "stretchY": 1.1142,
      "floorPlate": {
        "left": [
          5,
          225
        ],
        "right": [
          154,
          210
        ],
        "near": [
          63.5,
          251
        ]
      },
      "slopeDown": 0.4444,
      "slopeUp": -0.453
    }
  },
  "consultation_desk": {
    "id": "consultation_desk",
    "front": {
      "x": 416,
      "y": 49,
      "w": 241,
      "h": 240,
      "anchorX": 120.25,
      "anchorY": 196.5,
      "maxExtent": 4.4412,
      "shearY": -0.0619,
      "stretchY": 1.225,
      "floorPlate": {
        "left": [
          17.5,
          211
        ],
        "right": [
          223,
          182
        ],
        "near": [
          72,
          236
        ]
      },
      "slopeDown": 0.4587,
      "slopeUp": -0.3576
    },
    "rear": {
      "x": 421,
      "y": 57,
      "w": 238,
      "h": 233,
      "anchorX": 117.75,
      "anchorY": 189.5,
      "maxExtent": 4.75,
      "shearY": -0.0807,
      "stretchY": 1.1879,
      "floorPlate": {
        "left": [
          14.5,
          207
        ],
        "right": [
          221,
          172
        ],
        "near": [
          59.5,
          229
        ]
      },
      "slopeDown": 0.4889,
      "slopeUp": -0.3529
    }
  },
  "vitals_trolley": {
    "id": "vitals_trolley",
    "front": {
      "x": 665,
      "y": 8,
      "w": 156,
      "h": 281,
      "anchorX": 80.5,
      "anchorY": 253,
      "maxExtent": 2.0442,
      "shearY": -0.0497,
      "stretchY": 1.1591,
      "floorPlate": {
        "left": [
          21.5,
          255
        ],
        "right": [
          139.5,
          251
        ],
        "near": [
          70,
          278
        ]
      },
      "slopeDown": 0.4742,
      "slopeUp": -0.3885
    },
    "rear": {
      "x": 667,
      "y": 8,
      "w": 161,
      "h": 282,
      "anchorX": 75.25,
      "anchorY": 252.5,
      "maxExtent": 1.9559,
      "shearY": -0.0661,
      "stretchY": 1.1541,
      "floorPlate": {
        "left": [
          15.5,
          252
        ],
        "right": [
          135,
          253
        ],
        "near": [
          68.5,
          278
        ]
      },
      "slopeDown": 0.4906,
      "slopeUp": -0.3759
    }
  },
  "exam_bed": {
    "id": "exam_bed",
    "front": {
      "x": 829,
      "y": 56,
      "w": 254,
      "h": 233,
      "anchorX": 124.75,
      "anchorY": 180.5,
      "maxExtent": 4.75,
      "shearY": -0.0003,
      "stretchY": 1.1208,
      "floorPlate": {
        "left": [
          16,
          204
        ],
        "right": [
          233.5,
          157
        ],
        "near": [
          72,
          229
        ]
      },
      "slopeDown": 0.4464,
      "slopeUp": -0.4458
    },
    "rear": {
      "x": 836,
      "y": 68,
      "w": 266,
      "h": 222,
      "anchorX": 132,
      "anchorY": 167,
      "maxExtent": 5.0148,
      "shearY": -0.0078,
      "stretchY": 1.119,
      "floorPlate": {
        "left": [
          17,
          191
        ],
        "right": [
          247,
          143
        ],
        "near": [
          76.5,
          218
        ]
      },
      "slopeDown": 0.4538,
      "slopeUp": -0.4399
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
      "anchorY": 190,
      "maxExtent": 3.9118,
      "shearY": 0.0454,
      "stretchY": 1.1159,
      "floorPlate": {
        "left": [
          26,
          206
        ],
        "right": [
          240,
          174
        ],
        "near": [
          107,
          239
        ]
      },
      "slopeDown": 0.4074,
      "slopeUp": -0.4887
    },
    "rear": {
      "x": 1110,
      "y": 76,
      "w": 269,
      "h": 214,
      "anchorX": 130.75,
      "anchorY": 157.5,
      "maxExtent": 4.2353,
      "shearY": 0.0264,
      "stretchY": 1.0985,
      "floorPlate": {
        "left": [
          17,
          174
        ],
        "right": [
          244.5,
          141
        ],
        "near": [
          100.5,
          210
        ]
      },
      "slopeDown": 0.4311,
      "slopeUp": -0.4792
    }
  },
  "pharmacy_counter": {
    "id": "pharmacy_counter",
    "front": {
      "x": 8,
      "y": 297,
      "w": 283,
      "h": 288,
      "anchorX": 140,
      "anchorY": 239.5,
      "maxExtent": 6.3677,
      "shearY": -0.1458,
      "stretchY": 1.1798,
      "floorPlate": {
        "left": [
          8,
          259
        ],
        "right": [
          272,
          220
        ],
        "near": [
          55.5,
          285
        ]
      },
      "slopeDown": 0.5474,
      "slopeUp": -0.3002
    },
    "rear": {
      "x": 8,
      "y": 328,
      "w": 264,
      "h": 261,
      "anchorX": 136,
      "anchorY": 215.5,
      "maxExtent": 5.6765,
      "shearY": -0.1644,
      "stretchY": 1.1566,
      "floorPlate": {
        "left": [
          16,
          230
        ],
        "right": [
          256,
          201
        ],
        "near": [
          63,
          257
        ]
      },
      "slopeDown": 0.5745,
      "slopeUp": -0.2902
    }
  },
  "med_shelf": {
    "id": "med_shelf",
    "front": {
      "x": 299,
      "y": 298,
      "w": 180,
      "h": 287,
      "anchorX": 88.5,
      "anchorY": 256.5,
      "maxExtent": 3.4118,
      "shearY": -0.1656,
      "stretchY": 1.141,
      "floorPlate": {
        "left": [
          12.5,
          263
        ],
        "right": [
          164.5,
          250
        ],
        "near": [
          48.5,
          284
        ]
      },
      "slopeDown": 0.5833,
      "slopeUp": -0.2931
    },
    "rear": {
      "x": 280,
      "y": 301,
      "w": 178,
      "h": 288,
      "anchorX": 88.75,
      "anchorY": 256,
      "maxExtent": 3.4853,
      "shearY": -0.1661,
      "stretchY": 1.0991,
      "floorPlate": {
        "left": [
          13,
          264
        ],
        "right": [
          164.5,
          248
        ],
        "near": [
          46,
          284
        ]
      },
      "slopeDown": 0.6061,
      "slopeUp": -0.3038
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
      "anchorY": 236.25,
      "maxExtent": 2.103,
      "shearY": -0.0428,
      "stretchY": 1.2108,
      "floorPlate": {
        "left": [
          6,
          240
        ],
        "right": [
          121,
          232.5
        ],
        "near": [
          49.5,
          259.5
        ]
      },
      "slopeDown": 0.4483,
      "slopeUp": -0.3776
    },
    "rear": {
      "x": 466,
      "y": 323,
      "w": 129,
      "h": 266,
      "anchorX": 64.5,
      "anchorY": 240,
      "maxExtent": 2.2795,
      "shearY": -0.0536,
      "stretchY": 1.2581,
      "floorPlate": {
        "left": [
          7,
          245.5
        ],
        "right": [
          122,
          234.5
        ],
        "near": [
          44.5,
          262
        ]
      },
      "slopeDown": 0.44,
      "slopeUp": -0.3548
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
      "anchorY": 237,
      "maxExtent": 3.0589,
      "shearY": -0.0939,
      "stretchY": 1.3624,
      "floorPlate": {
        "left": [
          18.5,
          244
        ],
        "right": [
          161.5,
          230
        ],
        "near": [
          57.5,
          261
        ]
      },
      "slopeDown": 0.4359,
      "slopeUp": -0.2981
    },
    "rear": {
      "x": 603,
      "y": 322,
      "w": 185,
      "h": 267,
      "anchorX": 91.75,
      "anchorY": 237.5,
      "maxExtent": 3.0442,
      "shearY": -0.0852,
      "stretchY": 1.2628,
      "floorPlate": {
        "left": [
          19.5,
          245
        ],
        "right": [
          164,
          230
        ],
        "near": [
          60.5,
          264
        ]
      },
      "slopeDown": 0.4634,
      "slopeUp": -0.3285
    }
  },
  "recliner_chair": {
    "id": "recliner_chair",
    "front": {
      "x": 815,
      "y": 328,
      "w": 229,
      "h": 257,
      "anchorX": 111.75,
      "anchorY": 217.25,
      "maxExtent": 2.9853,
      "shearY": -0.079,
      "stretchY": 1.2037,
      "floorPlate": {
        "left": [
          21.5,
          216
        ],
        "right": [
          202,
          218.5
        ],
        "near": [
          100.5,
          254
        ]
      },
      "slopeDown": 0.481,
      "slopeUp": -0.3498
    },
    "rear": {
      "x": 796,
      "y": 351,
      "w": 228,
      "h": 238,
      "anchorX": 116.5,
      "anchorY": 203,
      "maxExtent": 3.3971,
      "shearY": -0.1189,
      "stretchY": 1.3338,
      "floorPlate": {
        "left": [
          27.5,
          205
        ],
        "right": [
          205.5,
          201
        ],
        "near": [
          90,
          234
        ]
      },
      "slopeDown": 0.464,
      "slopeUp": -0.2857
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
      "anchorY": 264,
      "maxExtent": 1.5148,
      "shearY": 0,
      "stretchY": 1,
      "floorPlate": {
        "left": [
          4,
          264
        ],
        "right": [
          107,
          264
        ],
        "near": [
          55.5,
          284
        ]
      },
      "rounded": true
    },
    "rear": {
      "x": 1032,
      "y": 298,
      "w": 138,
      "h": 291,
      "anchorX": 84,
      "anchorY": 266,
      "maxExtent": 1.4706,
      "shearY": 0,
      "stretchY": 1,
      "floorPlate": {
        "left": [
          34,
          266
        ],
        "right": [
          134,
          266
        ],
        "near": [
          84,
          286
        ]
      },
      "rounded": true
    }
  },
  "waste_bin": {
    "id": "waste_bin",
    "front": {
      "x": 8,
      "y": 628,
      "w": 172,
      "h": 249,
      "anchorX": 84.5,
      "anchorY": 213.5,
      "maxExtent": 2.2206,
      "shearY": -0.0194,
      "stretchY": 1.0995,
      "floorPlate": {
        "left": [
          15,
          215
        ],
        "right": [
          154,
          212
        ],
        "near": [
          78.5,
          245
        ]
      },
      "slopeDown": 0.4724,
      "slopeUp": -0.4371
    },
    "rear": {
      "x": 8,
      "y": 624,
      "w": 168,
      "h": 250,
      "anchorX": 84.5,
      "anchorY": 216.5,
      "maxExtent": 2.5,
      "shearY": -0.0621,
      "stretchY": 1.1454,
      "floorPlate": {
        "left": [
          15,
          219.5
        ],
        "right": [
          154,
          213.5
        ],
        "near": [
          69,
          246
        ]
      },
      "slopeDown": 0.4907,
      "slopeUp": -0.3824
    }
  },
  "mop_bucket": {
    "id": "mop_bucket",
    "front": {
      "x": 188,
      "y": 593,
      "w": 193,
      "h": 284,
      "anchorX": 97.75,
      "anchorY": 254.5,
      "maxExtent": 2.3677,
      "shearY": 0.0011,
      "stretchY": 1.2605,
      "floorPlate": {
        "left": [
          33.5,
          261
        ],
        "right": [
          162,
          248
        ],
        "near": [
          81.5,
          280
        ]
      },
      "slopeDown": 0.3958,
      "slopeUp": -0.3975
    },
    "rear": {
      "x": 184,
      "y": 602,
      "w": 192,
      "h": 272,
      "anchorX": 94,
      "anchorY": 241,
      "maxExtent": 2.3971,
      "shearY": 0.008,
      "stretchY": 1.183,
      "floorPlate": {
        "left": [
          28,
          248
        ],
        "right": [
          160,
          234
        ],
        "near": [
          78.5,
          269
        ]
      },
      "slopeDown": 0.4158,
      "slopeUp": -0.4294
    }
  },
  "bench_base": {
    "id": "bench_base",
    "front": {
      "x": 389,
      "y": 694,
      "w": 231,
      "h": 183,
      "anchorX": 115,
      "anchorY": 136.5,
      "maxExtent": 3.8089,
      "shearY": -0.1116,
      "stretchY": 1.0702,
      "floorPlate": {
        "left": [
          17,
          141
        ],
        "right": [
          213,
          132
        ],
        "near": [
          83.5,
          179
        ]
      },
      "slopeDown": 0.5714,
      "slopeUp": -0.3629
    },
    "rear": {
      "x": 384,
      "y": 698,
      "w": 228,
      "h": 176,
      "anchorX": 115,
      "anchorY": 132,
      "maxExtent": 3.9559,
      "shearY": -0.0971,
      "stretchY": 1.1289,
      "floorPlate": {
        "left": [
          17.5,
          140
        ],
        "right": [
          212.5,
          124
        ],
        "near": [
          78,
          172
        ]
      },
      "slopeDown": 0.5289,
      "slopeUp": -0.3569
    }
  },
  "bench_backrest": {
    "id": "bench_backrest",
    "front": {
      "x": 628,
      "y": 707,
      "w": 197,
      "h": 170,
      "anchorX": 98.5,
      "anchorY": 144.5,
      "maxExtent": 2.8971,
      "shearY": 0,
      "stretchY": 1,
      "floorPlate": {
        "left": [
          0,
          145
        ],
        "right": [
          197,
          145
        ],
        "near": [
          99,
          170
        ]
      }
    },
    "rear": {
      "x": 620,
      "y": 703,
      "w": 209,
      "h": 171,
      "anchorX": 104.5,
      "anchorY": 145.4,
      "maxExtent": 3.0736,
      "shearY": 0,
      "stretchY": 1,
      "floorPlate": {
        "left": [
          0,
          145
        ],
        "right": [
          209,
          145
        ],
        "near": [
          105,
          171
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
      "anchorX": 95.5,
      "anchorY": 167,
      "maxExtent": 2.3236,
      "shearY": 0.0153,
      "stretchY": 0.9693,
      "floorPlate": {
        "left": [
          20,
          170
        ],
        "right": [
          171,
          164
        ],
        "near": [
          92,
          206
        ]
      },
      "slopeDown": 0.5,
      "slopeUp": -0.5316
    },
    "rear": {
      "x": 837,
      "y": 662,
      "w": 191,
      "h": 212,
      "anchorX": 94,
      "anchorY": 167.5,
      "maxExtent": 2.4118,
      "shearY": 0.0162,
      "stretchY": 0.9407,
      "floorPlate": {
        "left": [
          18,
          172
        ],
        "right": [
          170,
          163
        ],
        "near": [
          88,
          208
        ]
      },
      "slopeDown": 0.5143,
      "slopeUp": -0.5488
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
      "anchorY": 250,
      "maxExtent": 1.603,
      "shearY": 0,
      "stretchY": 1,
      "floorPlate": {
        "left": [
          4,
          250
        ],
        "right": [
          113,
          250
        ],
        "near": [
          58.5,
          275
        ]
      },
      "rounded": true
    },
    "rear": {
      "x": 1036,
      "y": 597,
      "w": 126,
      "h": 277,
      "anchorX": 67.5,
      "anchorY": 249,
      "maxExtent": 1.5148,
      "shearY": 0,
      "stretchY": 1,
      "floorPlate": {
        "left": [
          16,
          249
        ],
        "right": [
          119,
          249
        ],
        "near": [
          67.5,
          273
        ]
      },
      "rounded": true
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
      "anchorY": 247,
      "maxExtent": 2.603,
      "shearY": -0.1062,
      "stretchY": 1.2909,
      "floorPlate": {
        "left": [
          20.5,
          247
        ],
        "right": [
          166.5,
          247
        ],
        "near": [
          78,
          274
        ]
      },
      "slopeDown": 0.4696,
      "slopeUp": -0.3051
    },
    "rear": {
      "x": 8,
      "y": 882,
      "w": 190,
      "h": 278,
      "anchorX": 93.5,
      "anchorY": 247,
      "maxExtent": 2.5736,
      "shearY": -0.1556,
      "stretchY": 1.159,
      "floorPlate": {
        "left": [
          25,
          246
        ],
        "right": [
          162,
          248
        ],
        "near": [
          74.5,
          274
        ]
      },
      "slopeDown": 0.5657,
      "slopeUp": -0.2971
    }
  },
  "bius_beacon": {
    "id": "bius_beacon",
    "front": {
      "x": 214,
      "y": 926,
      "w": 166,
      "h": 237,
      "anchorX": 81,
      "anchorY": 209.5,
      "maxExtent": 2.3824,
      "shearY": -0.1265,
      "stretchY": 1.1635,
      "floorPlate": {
        "left": [
          21,
          212
        ],
        "right": [
          141,
          207
        ],
        "near": [
          60,
          233
        ]
      },
      "slopeDown": 0.5385,
      "slopeUp": -0.321
    },
    "rear": {
      "x": 206,
      "y": 923,
      "w": 165,
      "h": 237,
      "anchorX": 80.5,
      "anchorY": 207.5,
      "maxExtent": 2.3383,
      "shearY": -0.1114,
      "stretchY": 1.1032,
      "floorPlate": {
        "left": [
          20,
          210
        ],
        "right": [
          141,
          205
        ],
        "near": [
          61.5,
          233
        ]
      },
      "slopeDown": 0.5542,
      "slopeUp": -0.3522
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
      "anchorY": 232.9,
      "maxExtent": 2.7206,
      "shearY": 0,
      "stretchY": 1,
      "floorPlate": {
        "left": [
          0,
          233
        ],
        "right": [
          185,
          233
        ],
        "near": [
          93,
          274
        ]
      }
    },
    "rear": {
      "x": 379,
      "y": 885,
      "w": 183,
      "h": 275,
      "anchorX": 91.5,
      "anchorY": 233.8,
      "maxExtent": 2.6912,
      "shearY": 0,
      "stretchY": 1,
      "floorPlate": {
        "left": [
          0,
          234
        ],
        "right": [
          183,
          234
        ],
        "near": [
          92,
          275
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
      "anchorX": 108.5,
      "anchorY": 202.3,
      "maxExtent": 3.1912,
      "shearY": 0,
      "stretchY": 1,
      "floorPlate": {
        "left": [
          0,
          202
        ],
        "right": [
          217,
          202
        ],
        "near": [
          109,
          238
        ]
      }
    },
    "rear": {
      "x": 570,
      "y": 923,
      "w": 215,
      "h": 237,
      "anchorX": 107.5,
      "anchorY": 201.5,
      "maxExtent": 3.1618,
      "shearY": 0,
      "stretchY": 1,
      "floorPlate": {
        "left": [
          0,
          201
        ],
        "right": [
          215,
          201
        ],
        "near": [
          108,
          237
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
      "anchorX": 126.5,
      "anchorY": 133.5,
      "maxExtent": 3.7206,
      "shearY": 0,
      "stretchY": 1,
      "floorPlate": {
        "left": [
          0,
          133
        ],
        "right": [
          253,
          133
        ],
        "near": [
          127,
          157
        ]
      }
    },
    "rear": {
      "x": 793,
      "y": 1003,
      "w": 253,
      "h": 157,
      "anchorX": 126.5,
      "anchorY": 133.5,
      "maxExtent": 3.7206,
      "shearY": 0,
      "stretchY": 1,
      "floorPlate": {
        "left": [
          0,
          133
        ],
        "right": [
          253,
          133
        ],
        "near": [
          127,
          157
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
      "anchorX": 103,
      "anchorY": 199.5,
      "maxExtent": 3.1912,
      "shearY": -0.0353,
      "stretchY": 0.9887,
      "floorPlate": {
        "left": [
          15.5,
          207
        ],
        "right": [
          190.5,
          192
        ],
        "near": [
          82,
          243
        ]
      },
      "slopeDown": 0.5414,
      "slopeUp": -0.47
    },
    "rear": {
      "x": 1054,
      "y": 925,
      "w": 213,
      "h": 235,
      "anchorX": 105.25,
      "anchorY": 189.5,
      "maxExtent": 3.5589,
      "shearY": -0.1297,
      "stretchY": 0.9533,
      "floorPlate": {
        "left": [
          17.5,
          195
        ],
        "right": [
          193,
          184
        ],
        "near": [
          72,
          231
        ]
      },
      "slopeDown": 0.6606,
      "slopeUp": -0.3884
    }
  }
} as const;

export const BENCH_SPRITE_MOUNT: Record<'front' | 'rear', BenchMountCalibration> = {
  "front": {
    "baseSockets": [
      [
        33.5,
        48
      ],
      [
        135.5,
        15
      ]
    ],
    "backrestPosts": [
      [
        40.5,
        162
      ],
      [
        159,
        119
      ]
    ],
    "cushionAnchor": [
      118,
      68
    ]
  },
  "rear": {
    "baseSockets": [
      [
        101.5,
        104
      ],
      [
        199.5,
        68
      ]
    ],
    "backrestPosts": [
      [
        44,
        163
      ],
      [
        173.5,
        119
      ]
    ],
    "cushionAnchor": [
      116,
      56
    ]
  }
} as const;

export const CONSTRUCTION_ART_QUADS = {
  "wallPlusY": {
    "interiorPlaster": {
      "p1Bot": [
        170,
        144
      ],
      "p2Bot": [
        46,
        200
      ],
      "p1Top": [
        170,
        58
      ]
    }
  },
  "wallPlusX": {
    "interiorPlaster": {
      "p1Bot": [
        46,
        143
      ],
      "p2Bot": [
        170,
        200
      ],
      "p1Top": [
        46,
        58
      ]
    }
  },
  "doorPlusY": {
    "jamb0": {
      "p1Bot": [
        172,
        184
      ],
      "p2Bot": [
        154,
        190
      ],
      "p1Top": [
        172,
        26
      ]
    },
    "jamb1": {
      "p1Bot": [
        30,
        232
      ],
      "p2Bot": [
        12,
        232
      ],
      "p1Top": [
        30,
        64
      ]
    },
    "threshold": {
      "p1Bot": [
        148,
        222
      ],
      "p2Bot": [
        36,
        263
      ],
      "p1Top": [
        148,
        212
      ]
    }
  },
  "doorPlusX": {
    "jamb0": {
      "p1Bot": [
        12,
        184
      ],
      "p2Bot": [
        30,
        190
      ],
      "p1Top": [
        12,
        26
      ]
    },
    "jamb1": {
      "p1Bot": [
        154,
        232
      ],
      "p2Bot": [
        171,
        232
      ],
      "p1Top": [
        154,
        64
      ]
    },
    "threshold": {
      "p1Bot": [
        36,
        222
      ],
      "p2Bot": [
        148,
        263
      ],
      "p1Top": [
        36,
        212
      ]
    }
  },
  "floorTileInsetX": 16,
  "floorTileInsetY": 11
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
