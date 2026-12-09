// Auto-generated from original monster sprite sheets via scripts/buildMonsterSprites.mjs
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

export const MONSTER_SPRITE_MANIFEST: Record<KaijuId, MonsterAtlasEntry> = {
  "dengue": {
    "monsterId": "dengue",
    "sheetKey": "sheet1_1_3",
    "sourcePath": "/assets/aistudio/Pixel_Monster_Tactics_Animation_Atlas-2_87f67f5c.png",
    "derivedPath": "/assets/monsters/bius_monsters_1_3.png",
    "nominalHeight": 193,
    "frames": [
      {
        "x": 6,
        "y": 19,
        "w": 188,
        "h": 194,
        "anchorX": 95,
        "anchorY": 191
      },
      {
        "x": 200,
        "y": 22,
        "w": 170,
        "h": 191,
        "anchorX": 101,
        "anchorY": 188
      },
      {
        "x": 376,
        "y": 4,
        "w": 214,
        "h": 209,
        "anchorX": 119,
        "anchorY": 206
      },
      {
        "x": 596,
        "y": 6,
        "w": 224,
        "h": 207,
        "anchorX": 79,
        "anchorY": 197
      },
      {
        "x": 826,
        "y": 20,
        "w": 244,
        "h": 193,
        "anchorX": 152,
        "anchorY": 190
      },
      {
        "x": 1076,
        "y": 74,
        "w": 183,
        "h": 139,
        "anchorX": 104,
        "anchorY": 136
      },
      {
        "x": 1265,
        "y": 67,
        "w": 207,
        "h": 146,
        "anchorX": 118,
        "anchorY": 143
      },
      {
        "x": 1478,
        "y": 109,
        "w": 176,
        "h": 104,
        "anchorX": 73,
        "anchorY": 101
      }
    ]
  },
  "diabetes_mellitus": {
    "monsterId": "diabetes_mellitus",
    "sheetKey": "sheet1_1_3",
    "sourcePath": "/assets/aistudio/Pixel_Monster_Tactics_Animation_Atlas-2_87f67f5c.png",
    "derivedPath": "/assets/monsters/bius_monsters_1_3.png",
    "nominalHeight": 209,
    "frames": [
      {
        "x": 6,
        "y": 227,
        "w": 203,
        "h": 209,
        "anchorX": 92,
        "anchorY": 206
      },
      {
        "x": 215,
        "y": 227,
        "w": 194,
        "h": 209,
        "anchorX": 92,
        "anchorY": 206
      },
      {
        "x": 415,
        "y": 226,
        "w": 209,
        "h": 210,
        "anchorX": 93,
        "anchorY": 207
      },
      {
        "x": 630,
        "y": 224,
        "w": 216,
        "h": 212,
        "anchorX": 96,
        "anchorY": 209
      },
      {
        "x": 852,
        "y": 219,
        "w": 218,
        "h": 217,
        "anchorX": 91,
        "anchorY": 214
      },
      {
        "x": 1076,
        "y": 253,
        "w": 190,
        "h": 183,
        "anchorX": 75,
        "anchorY": 180
      },
      {
        "x": 1272,
        "y": 280,
        "w": 209,
        "h": 156,
        "anchorX": 107,
        "anchorY": 153
      },
      {
        "x": 1487,
        "y": 312,
        "w": 190,
        "h": 124,
        "anchorX": 95,
        "anchorY": 121
      }
    ]
  },
  "hypertension": {
    "monsterId": "hypertension",
    "sheetKey": "sheet1_1_3",
    "sourcePath": "/assets/aistudio/Pixel_Monster_Tactics_Animation_Atlas-2_87f67f5c.png",
    "derivedPath": "/assets/monsters/bius_monsters_1_3.png",
    "nominalHeight": 221,
    "frames": [
      {
        "x": 6,
        "y": 446,
        "w": 213,
        "h": 219,
        "anchorX": 92,
        "anchorY": 216
      },
      {
        "x": 225,
        "y": 443,
        "w": 200,
        "h": 222,
        "anchorX": 87,
        "anchorY": 219
      },
      {
        "x": 431,
        "y": 442,
        "w": 218,
        "h": 223,
        "anchorX": 70,
        "anchorY": 220
      },
      {
        "x": 655,
        "y": 443,
        "w": 264,
        "h": 222,
        "anchorX": 144,
        "anchorY": 219
      },
      {
        "x": 925,
        "y": 446,
        "w": 215,
        "h": 219,
        "anchorX": 83,
        "anchorY": 216
      },
      {
        "x": 1146,
        "y": 473,
        "w": 188,
        "h": 192,
        "anchorX": 81,
        "anchorY": 189
      },
      {
        "x": 1340,
        "y": 477,
        "w": 212,
        "h": 188,
        "anchorX": 105,
        "anchorY": 185
      },
      {
        "x": 1558,
        "y": 533,
        "w": 204,
        "h": 132,
        "anchorX": 92,
        "anchorY": 129
      }
    ]
  },
  "asthma": {
    "monsterId": "asthma",
    "sheetKey": "sheet2_4_6",
    "sourcePath": "/assets/aistudio/BIUS_Disease_Monster_Pixel_Atlas-3_7a567462.png",
    "derivedPath": "/assets/monsters/bius_monsters_4_6.png",
    "nominalHeight": 194,
    "frames": [
      {
        "x": 6,
        "y": 20,
        "w": 163,
        "h": 196,
        "anchorX": 68,
        "anchorY": 193
      },
      {
        "x": 175,
        "y": 24,
        "w": 160,
        "h": 192,
        "anchorX": 70,
        "anchorY": 189
      },
      {
        "x": 341,
        "y": 4,
        "w": 201,
        "h": 212,
        "anchorX": 86,
        "anchorY": 209
      },
      {
        "x": 548,
        "y": 25,
        "w": 298,
        "h": 191,
        "anchorX": 225,
        "anchorY": 188
      },
      {
        "x": 852,
        "y": 38,
        "w": 196,
        "h": 178,
        "anchorX": 87,
        "anchorY": 175
      },
      {
        "x": 1054,
        "y": 34,
        "w": 154,
        "h": 182,
        "anchorX": 53,
        "anchorY": 179
      },
      {
        "x": 1214,
        "y": 31,
        "w": 159,
        "h": 185,
        "anchorX": 86,
        "anchorY": 180
      },
      {
        "x": 1379,
        "y": 42,
        "w": 162,
        "h": 174,
        "anchorX": 79,
        "anchorY": 162
      }
    ]
  },
  "chronic_kidney_disease": {
    "monsterId": "chronic_kidney_disease",
    "sheetKey": "sheet2_4_6",
    "sourcePath": "/assets/aistudio/BIUS_Disease_Monster_Pixel_Atlas-3_7a567462.png",
    "derivedPath": "/assets/monsters/bius_monsters_4_6.png",
    "nominalHeight": 222,
    "frames": [
      {
        "x": 6,
        "y": 230,
        "w": 190,
        "h": 220,
        "anchorX": 92,
        "anchorY": 217
      },
      {
        "x": 202,
        "y": 227,
        "w": 186,
        "h": 223,
        "anchorX": 90,
        "anchorY": 220
      },
      {
        "x": 394,
        "y": 230,
        "w": 200,
        "h": 220,
        "anchorX": 85,
        "anchorY": 217
      },
      {
        "x": 600,
        "y": 243,
        "w": 297,
        "h": 207,
        "anchorX": 89,
        "anchorY": 204
      },
      {
        "x": 903,
        "y": 222,
        "w": 199,
        "h": 228,
        "anchorX": 91,
        "anchorY": 225
      },
      {
        "x": 1108,
        "y": 246,
        "w": 189,
        "h": 204,
        "anchorX": 76,
        "anchorY": 201
      },
      {
        "x": 1303,
        "y": 278,
        "w": 216,
        "h": 172,
        "anchorX": 111,
        "anchorY": 169
      },
      {
        "x": 1525,
        "y": 363,
        "w": 204,
        "h": 87,
        "anchorX": 128,
        "anchorY": 83
      }
    ]
  },
  "hyperlipidaemia": {
    "monsterId": "hyperlipidaemia",
    "sheetKey": "sheet2_4_6",
    "sourcePath": "/assets/aistudio/BIUS_Disease_Monster_Pixel_Atlas-3_7a567462.png",
    "derivedPath": "/assets/monsters/bius_monsters_4_6.png",
    "nominalHeight": 210,
    "frames": [
      {
        "x": 6,
        "y": 478,
        "w": 191,
        "h": 209,
        "anchorX": 86,
        "anchorY": 206
      },
      {
        "x": 203,
        "y": 477,
        "w": 189,
        "h": 210,
        "anchorX": 86,
        "anchorY": 207
      },
      {
        "x": 398,
        "y": 456,
        "w": 180,
        "h": 231,
        "anchorX": 82,
        "anchorY": 228
      },
      {
        "x": 584,
        "y": 516,
        "w": 265,
        "h": 171,
        "anchorX": 64,
        "anchorY": 168
      },
      {
        "x": 855,
        "y": 477,
        "w": 207,
        "h": 210,
        "anchorX": 92,
        "anchorY": 207
      },
      {
        "x": 1068,
        "y": 494,
        "w": 184,
        "h": 193,
        "anchorX": 77,
        "anchorY": 190
      },
      {
        "x": 1258,
        "y": 547,
        "w": 230,
        "h": 140,
        "anchorX": 128,
        "anchorY": 136
      },
      {
        "x": 1494,
        "y": 587,
        "w": 209,
        "h": 100,
        "anchorX": 103,
        "anchorY": 88
      }
    ]
  },
  "pneumonia": {
    "monsterId": "pneumonia",
    "sheetKey": "sheet3_7_9",
    "sourcePath": "/assets/aistudio/Pixel_Art_Monster_Animation_Atlas-4_369d10ae.png",
    "derivedPath": "/assets/monsters/bius_monsters_7_9.png",
    "nominalHeight": 203,
    "frames": [
      {
        "x": 6,
        "y": 19,
        "w": 201,
        "h": 200,
        "anchorX": 91,
        "anchorY": 197
      },
      {
        "x": 213,
        "y": 14,
        "w": 202,
        "h": 205,
        "anchorX": 90,
        "anchorY": 202
      },
      {
        "x": 421,
        "y": 4,
        "w": 226,
        "h": 215,
        "anchorX": 100,
        "anchorY": 212
      },
      {
        "x": 653,
        "y": 5,
        "w": 239,
        "h": 214,
        "anchorX": 119,
        "anchorY": 211
      },
      {
        "x": 898,
        "y": 15,
        "w": 178,
        "h": 204,
        "anchorX": 82,
        "anchorY": 201
      },
      {
        "x": 1082,
        "y": 21,
        "w": 202,
        "h": 198,
        "anchorX": 90,
        "anchorY": 195
      },
      {
        "x": 1290,
        "y": 70,
        "w": 218,
        "h": 149,
        "anchorX": 104,
        "anchorY": 146
      },
      {
        "x": 1514,
        "y": 133,
        "w": 204,
        "h": 86,
        "anchorX": 104,
        "anchorY": 83
      }
    ]
  },
  "heart_failure": {
    "monsterId": "heart_failure",
    "sheetKey": "sheet3_7_9",
    "sourcePath": "/assets/aistudio/Pixel_Art_Monster_Animation_Atlas-4_369d10ae.png",
    "derivedPath": "/assets/monsters/bius_monsters_7_9.png",
    "nominalHeight": 208,
    "frames": [
      {
        "x": 6,
        "y": 233,
        "w": 214,
        "h": 208,
        "anchorX": 92,
        "anchorY": 205
      },
      {
        "x": 226,
        "y": 233,
        "w": 202,
        "h": 208,
        "anchorX": 83,
        "anchorY": 205
      },
      {
        "x": 434,
        "y": 225,
        "w": 219,
        "h": 216,
        "anchorX": 90,
        "anchorY": 213
      },
      {
        "x": 659,
        "y": 232,
        "w": 236,
        "h": 209,
        "anchorX": 113,
        "anchorY": 206
      },
      {
        "x": 901,
        "y": 238,
        "w": 177,
        "h": 203,
        "anchorX": 71,
        "anchorY": 200
      },
      {
        "x": 1084,
        "y": 243,
        "w": 203,
        "h": 198,
        "anchorX": 91,
        "anchorY": 195
      },
      {
        "x": 1293,
        "y": 275,
        "w": 219,
        "h": 166,
        "anchorX": 110,
        "anchorY": 163
      },
      {
        "x": 1518,
        "y": 342,
        "w": 215,
        "h": 99,
        "anchorX": 117,
        "anchorY": 96
      }
    ]
  },
  "gout": {
    "monsterId": "gout",
    "sheetKey": "sheet3_7_9",
    "sourcePath": "/assets/aistudio/Pixel_Art_Monster_Animation_Atlas-4_369d10ae.png",
    "derivedPath": "/assets/monsters/bius_monsters_7_9.png",
    "nominalHeight": 227,
    "frames": [
      {
        "x": 6,
        "y": 452,
        "w": 214,
        "h": 226,
        "anchorX": 87,
        "anchorY": 223
      },
      {
        "x": 226,
        "y": 451,
        "w": 217,
        "h": 227,
        "anchorX": 93,
        "anchorY": 224
      },
      {
        "x": 449,
        "y": 447,
        "w": 216,
        "h": 231,
        "anchorX": 90,
        "anchorY": 228
      },
      {
        "x": 671,
        "y": 471,
        "w": 232,
        "h": 207,
        "anchorX": 117,
        "anchorY": 204
      },
      {
        "x": 909,
        "y": 454,
        "w": 200,
        "h": 224,
        "anchorX": 88,
        "anchorY": 221
      },
      {
        "x": 1115,
        "y": 469,
        "w": 209,
        "h": 209,
        "anchorX": 95,
        "anchorY": 206
      },
      {
        "x": 1330,
        "y": 526,
        "w": 219,
        "h": 152,
        "anchorX": 104,
        "anchorY": 149
      },
      {
        "x": 1555,
        "y": 579,
        "w": 213,
        "h": 99,
        "anchorX": 110,
        "anchorY": 95
      }
    ]
  },
  "osteoarthritis": {
    "monsterId": "osteoarthritis",
    "sheetKey": "sheet4_10_12",
    "sourcePath": "/assets/aistudio/BIUS_disease_monster_attack_atlas-1_4300835e.png",
    "derivedPath": "/assets/monsters/bius_monsters_10_12.png",
    "nominalHeight": 220,
    "frames": [
      {
        "x": 6,
        "y": 13,
        "w": 217,
        "h": 220,
        "anchorX": 71,
        "anchorY": 217
      },
      {
        "x": 229,
        "y": 14,
        "w": 216,
        "h": 219,
        "anchorX": 71,
        "anchorY": 216
      },
      {
        "x": 451,
        "y": 4,
        "w": 238,
        "h": 229,
        "anchorX": 66,
        "anchorY": 226
      },
      {
        "x": 695,
        "y": 27,
        "w": 247,
        "h": 206,
        "anchorX": 143,
        "anchorY": 203
      },
      {
        "x": 948,
        "y": 13,
        "w": 208,
        "h": 220,
        "anchorX": 58,
        "anchorY": 217
      },
      {
        "x": 1162,
        "y": 18,
        "w": 205,
        "h": 215,
        "anchorX": 69,
        "anchorY": 212
      },
      {
        "x": 1373,
        "y": 42,
        "w": 232,
        "h": 191,
        "anchorX": 117,
        "anchorY": 188
      },
      {
        "x": 1611,
        "y": 140,
        "w": 231,
        "h": 93,
        "anchorX": 73,
        "anchorY": 90
      }
    ]
  },
  "gerd": {
    "monsterId": "gerd",
    "sheetKey": "sheet4_10_12",
    "sourcePath": "/assets/aistudio/BIUS_disease_monster_attack_atlas-1_4300835e.png",
    "derivedPath": "/assets/monsters/bius_monsters_10_12.png",
    "nominalHeight": 170,
    "frames": [
      {
        "x": 6,
        "y": 273,
        "w": 233,
        "h": 170,
        "anchorX": 108,
        "anchorY": 167
      },
      {
        "x": 245,
        "y": 273,
        "w": 229,
        "h": 170,
        "anchorX": 109,
        "anchorY": 167
      },
      {
        "x": 480,
        "y": 245,
        "w": 216,
        "h": 198,
        "anchorX": 109,
        "anchorY": 195
      },
      {
        "x": 702,
        "y": 276,
        "w": 294,
        "h": 167,
        "anchorX": 159,
        "anchorY": 164
      },
      {
        "x": 1002,
        "y": 239,
        "w": 220,
        "h": 204,
        "anchorX": 70,
        "anchorY": 201
      },
      {
        "x": 1228,
        "y": 272,
        "w": 226,
        "h": 171,
        "anchorX": 111,
        "anchorY": 168
      },
      {
        "x": 1460,
        "y": 307,
        "w": 252,
        "h": 136,
        "anchorX": 175,
        "anchorY": 133
      },
      {
        "x": 1718,
        "y": 358,
        "w": 238,
        "h": 85,
        "anchorX": 151,
        "anchorY": 82
      }
    ]
  },
  "tuberculosis": {
    "monsterId": "tuberculosis",
    "sheetKey": "sheet4_10_12",
    "sourcePath": "/assets/aistudio/BIUS_disease_monster_attack_atlas-1_4300835e.png",
    "derivedPath": "/assets/monsters/bius_monsters_10_12.png",
    "nominalHeight": 214,
    "frames": [
      {
        "x": 6,
        "y": 467,
        "w": 189,
        "h": 213,
        "anchorX": 79,
        "anchorY": 210
      },
      {
        "x": 201,
        "y": 466,
        "w": 205,
        "h": 214,
        "anchorX": 83,
        "anchorY": 211
      },
      {
        "x": 412,
        "y": 457,
        "w": 246,
        "h": 223,
        "anchorX": 85,
        "anchorY": 220
      },
      {
        "x": 664,
        "y": 457,
        "w": 277,
        "h": 223,
        "anchorX": 101,
        "anchorY": 220
      },
      {
        "x": 947,
        "y": 449,
        "w": 230,
        "h": 231,
        "anchorX": 98,
        "anchorY": 228
      },
      {
        "x": 1183,
        "y": 479,
        "w": 208,
        "h": 201,
        "anchorX": 99,
        "anchorY": 198
      },
      {
        "x": 1397,
        "y": 492,
        "w": 247,
        "h": 188,
        "anchorX": 129,
        "anchorY": 185
      },
      {
        "x": 1650,
        "y": 512,
        "w": 194,
        "h": 168,
        "anchorX": 98,
        "anchorY": 165
      }
    ]
  }
} as const;
