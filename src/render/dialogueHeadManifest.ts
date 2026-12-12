// Auto-synced directly from public/assets/dialogue-heads/dialogue_head_manifest.json
import type { MaladyId, StaffSpriteRowId } from './spriteManifest';

export type DialogueExpression =
  | 'neutral'
  | 'amused'
  | 'worried'
  | 'annoyed'
  | 'rear'
  | 'look_at_player';

export const DIALOGUE_EXPRESSIONS: readonly DialogueExpression[] = [
  'neutral',
  'amused',
  'worried',
  'annoyed',
  'rear',
  'look_at_player',
];

export type StaffDialogueHeadId = StaffSpriteRowId | 'mo_faizal';
export type DialogueHeadAtlasKind = 'staff' | 'patient' | 'recovered';

export interface DialogueHeadFrameSpec {
  x: number;
  y: number;
  w: number;
  h: number;
  attachX: number;
  attachY: number;
  visibleBounds: { x: number; y: number; w: number; h: number };
  mouthAnchor: { x: number; y: number } | null;
  overheadAnchor: { x: number; y: number };
}

export interface DialogueHeadRowSpec {
  name: string;
  headSeatOffsetY: number;
  pixelArt: boolean;
  frames: Record<DialogueExpression, DialogueHeadFrameSpec>;
}

export interface DialogueHeadAtlasSpec<TRowId extends string> {
  file: string;
  width: number;
  height: number;
  rows: Record<TRowId, DialogueHeadRowSpec>;
}

export interface RecoveredHeadlessFrameSpec {
  x: number;
  y: number;
  w: number;
  h: number;
  footX: number;
  footY: number;
  neckX: number;
  neckY: number;
}

export interface RecoveredHeadlessRowSpec {
  targetHeightPx: number;
  frames: RecoveredHeadlessFrameSpec[];
}

export interface DialogueHeadManifest {
  version: number;
  basedOnCommit: string;
  cellSizePx: number;
  pixelsPerCanvasPixel: number;
  columns: readonly DialogueExpression[];
  staffHeadOverrides: Record<string, StaffDialogueHeadId>;
  atlases: {
    staff: DialogueHeadAtlasSpec<StaffDialogueHeadId>;
    patient: DialogueHeadAtlasSpec<MaladyId>;
    recovered: DialogueHeadAtlasSpec<MaladyId>;
  };
  recoveredBodies: {
    file: string;
    width: number;
    height: number;
    rows: Record<MaladyId, RecoveredHeadlessRowSpec>;
  };
}

export const DIALOGUE_HEAD_EXPRESSIONS: readonly DialogueExpression[] = [
  'neutral',
  'amused',
  'worried',
  'annoyed',
  'rear',
  'look_at_player',
] as const;

export const DIALOGUE_HEAD_MANIFEST: DialogueHeadManifest = {
  "version": 1,
  "basedOnCommit": "1fdb135fa63af7b1b43564c7cac3aec26ccac6f3",
  "cellSizePx": 144,
  "pixelsPerCanvasPixel": 4,
  "columns": [
    "neutral",
    "amused",
    "worried",
    "annoyed",
    "rear",
    "look_at_player"
  ],
  "staffHeadOverrides": {
    "staff_3": "mo_faizal"
  },
  "atlases": {
    "staff": {
      "file": "staff_heads.png",
      "width": 864,
      "height": 864,
      "rows": {
        "mo_nadia": {
          "name": "Dr. Nadia",
          "headSeatOffsetY": 3.5,
          "pixelArt": false,
          "frames": {
            "neutral": {
              "x": 0,
              "y": 0,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 22,
                "y": 19,
                "w": 101,
                "h": 105
              },
              "mouthAnchor": {
                "x": 97,
                "y": 100
              },
              "overheadAnchor": {
                "x": 73,
                "y": 19
              }
            },
            "amused": {
              "x": 144,
              "y": 0,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 22,
                "y": 19,
                "w": 101,
                "h": 105
              },
              "mouthAnchor": {
                "x": 97,
                "y": 100
              },
              "overheadAnchor": {
                "x": 73,
                "y": 19
              }
            },
            "worried": {
              "x": 288,
              "y": 0,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 22,
                "y": 19,
                "w": 101,
                "h": 105
              },
              "mouthAnchor": {
                "x": 97,
                "y": 100
              },
              "overheadAnchor": {
                "x": 73,
                "y": 19
              }
            },
            "annoyed": {
              "x": 432,
              "y": 0,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 21,
                "y": 19,
                "w": 102,
                "h": 105
              },
              "mouthAnchor": {
                "x": 96,
                "y": 100
              },
              "overheadAnchor": {
                "x": 72,
                "y": 19
              }
            },
            "rear": {
              "x": 576,
              "y": 0,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 32,
                "y": 19,
                "w": 91,
                "h": 105
              },
              "mouthAnchor": null,
              "overheadAnchor": {
                "x": 78,
                "y": 19
              }
            },
            "look_at_player": {
              "x": 720,
              "y": 0,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 23,
                "y": 19,
                "w": 98,
                "h": 105
              },
              "mouthAnchor": {
                "x": 72,
                "y": 100
              },
              "overheadAnchor": {
                "x": 72,
                "y": 19
              }
            }
          }
        },
        "clerk": {
          "name": "Puan Salmah",
          "headSeatOffsetY": 3,
          "pixelArt": false,
          "frames": {
            "neutral": {
              "x": 0,
              "y": 144,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 3,
                "y": 22,
                "w": 118,
                "h": 101
              },
              "mouthAnchor": {
                "x": 90,
                "y": 100
              },
              "overheadAnchor": {
                "x": 62,
                "y": 22
              }
            },
            "amused": {
              "x": 144,
              "y": 144,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 5,
                "y": 22,
                "w": 116,
                "h": 101
              },
              "mouthAnchor": {
                "x": 91,
                "y": 100
              },
              "overheadAnchor": {
                "x": 63,
                "y": 22
              }
            },
            "worried": {
              "x": 288,
              "y": 144,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 5,
                "y": 22,
                "w": 116,
                "h": 101
              },
              "mouthAnchor": {
                "x": 91,
                "y": 100
              },
              "overheadAnchor": {
                "x": 63,
                "y": 22
              }
            },
            "annoyed": {
              "x": 432,
              "y": 144,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 3,
                "y": 22,
                "w": 118,
                "h": 101
              },
              "mouthAnchor": {
                "x": 90,
                "y": 100
              },
              "overheadAnchor": {
                "x": 62,
                "y": 22
              }
            },
            "rear": {
              "x": 576,
              "y": 144,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 27,
                "y": 21,
                "w": 101,
                "h": 102
              },
              "mouthAnchor": null,
              "overheadAnchor": {
                "x": 78,
                "y": 21
              }
            },
            "look_at_player": {
              "x": 720,
              "y": 144,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 16,
                "y": 22,
                "w": 113,
                "h": 101
              },
              "mouthAnchor": {
                "x": 73,
                "y": 100
              },
              "overheadAnchor": {
                "x": 73,
                "y": 22
              }
            }
          }
        },
        "nurse": {
          "name": "Jururawat Aina",
          "headSeatOffsetY": 3,
          "pixelArt": false,
          "frames": {
            "neutral": {
              "x": 0,
              "y": 288,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 7,
                "y": 22,
                "w": 108,
                "h": 102
              },
              "mouthAnchor": {
                "x": 87,
                "y": 101
              },
              "overheadAnchor": {
                "x": 61,
                "y": 22
              }
            },
            "amused": {
              "x": 144,
              "y": 288,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 8,
                "y": 22,
                "w": 107,
                "h": 102
              },
              "mouthAnchor": {
                "x": 87,
                "y": 101
              },
              "overheadAnchor": {
                "x": 62,
                "y": 22
              }
            },
            "worried": {
              "x": 288,
              "y": 288,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 8,
                "y": 22,
                "w": 107,
                "h": 102
              },
              "mouthAnchor": {
                "x": 87,
                "y": 101
              },
              "overheadAnchor": {
                "x": 62,
                "y": 22
              }
            },
            "annoyed": {
              "x": 432,
              "y": 288,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 8,
                "y": 22,
                "w": 107,
                "h": 102
              },
              "mouthAnchor": {
                "x": 87,
                "y": 101
              },
              "overheadAnchor": {
                "x": 62,
                "y": 22
              }
            },
            "rear": {
              "x": 576,
              "y": 288,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 21,
                "y": 23,
                "w": 102,
                "h": 101
              },
              "mouthAnchor": null,
              "overheadAnchor": {
                "x": 72,
                "y": 23
              }
            },
            "look_at_player": {
              "x": 720,
              "y": 288,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 21,
                "y": 22,
                "w": 103,
                "h": 102
              },
              "mouthAnchor": {
                "x": 73,
                "y": 101
              },
              "overheadAnchor": {
                "x": 73,
                "y": 22
              }
            }
          }
        },
        "pharmacist": {
          "name": "Encik Hafiz",
          "headSeatOffsetY": 3,
          "pixelArt": false,
          "frames": {
            "neutral": {
              "x": 0,
              "y": 432,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 5,
                "y": 22,
                "w": 119,
                "h": 101
              },
              "mouthAnchor": {
                "x": 93,
                "y": 100
              },
              "overheadAnchor": {
                "x": 65,
                "y": 22
              }
            },
            "amused": {
              "x": 144,
              "y": 432,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 5,
                "y": 22,
                "w": 118,
                "h": 101
              },
              "mouthAnchor": {
                "x": 92,
                "y": 100
              },
              "overheadAnchor": {
                "x": 64,
                "y": 22
              }
            },
            "worried": {
              "x": 288,
              "y": 432,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 5,
                "y": 22,
                "w": 118,
                "h": 101
              },
              "mouthAnchor": {
                "x": 92,
                "y": 100
              },
              "overheadAnchor": {
                "x": 64,
                "y": 22
              }
            },
            "annoyed": {
              "x": 432,
              "y": 432,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 5,
                "y": 22,
                "w": 119,
                "h": 101
              },
              "mouthAnchor": {
                "x": 93,
                "y": 100
              },
              "overheadAnchor": {
                "x": 65,
                "y": 22
              }
            },
            "rear": {
              "x": 576,
              "y": 432,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 7,
                "y": 21,
                "w": 122,
                "h": 102
              },
              "mouthAnchor": null,
              "overheadAnchor": {
                "x": 68,
                "y": 21
              }
            },
            "look_at_player": {
              "x": 720,
              "y": 432,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 15,
                "y": 22,
                "w": 114,
                "h": 101
              },
              "mouthAnchor": {
                "x": 72,
                "y": 100
              },
              "overheadAnchor": {
                "x": 72,
                "y": 22
              }
            }
          }
        },
        "general": {
          "name": "Encik Razak",
          "headSeatOffsetY": 3,
          "pixelArt": false,
          "frames": {
            "neutral": {
              "x": 0,
              "y": 576,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 11,
                "y": 25,
                "w": 117,
                "h": 98
              },
              "mouthAnchor": {
                "x": 98,
                "y": 100
              },
              "overheadAnchor": {
                "x": 70,
                "y": 25
              }
            },
            "amused": {
              "x": 144,
              "y": 576,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 11,
                "y": 25,
                "w": 117,
                "h": 98
              },
              "mouthAnchor": {
                "x": 98,
                "y": 100
              },
              "overheadAnchor": {
                "x": 70,
                "y": 25
              }
            },
            "worried": {
              "x": 288,
              "y": 576,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 11,
                "y": 25,
                "w": 117,
                "h": 98
              },
              "mouthAnchor": {
                "x": 98,
                "y": 100
              },
              "overheadAnchor": {
                "x": 70,
                "y": 25
              }
            },
            "annoyed": {
              "x": 432,
              "y": 576,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 11,
                "y": 25,
                "w": 117,
                "h": 98
              },
              "mouthAnchor": {
                "x": 98,
                "y": 100
              },
              "overheadAnchor": {
                "x": 70,
                "y": 25
              }
            },
            "rear": {
              "x": 576,
              "y": 576,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 20,
                "y": 25,
                "w": 112,
                "h": 95
              },
              "mouthAnchor": null,
              "overheadAnchor": {
                "x": 76,
                "y": 25
              }
            },
            "look_at_player": {
              "x": 720,
              "y": 576,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 19,
                "y": 25,
                "w": 106,
                "h": 98
              },
              "mouthAnchor": {
                "x": 72,
                "y": 100
              },
              "overheadAnchor": {
                "x": 72,
                "y": 25
              }
            }
          }
        },
        "mo_faizal": {
          "name": "Dr. Faizal",
          "headSeatOffsetY": 3,
          "pixelArt": false,
          "frames": {
            "neutral": {
              "x": 0,
              "y": 720,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 5,
                "y": 22,
                "w": 118,
                "h": 101
              },
              "mouthAnchor": {
                "x": 92,
                "y": 100
              },
              "overheadAnchor": {
                "x": 64,
                "y": 22
              }
            },
            "amused": {
              "x": 144,
              "y": 720,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 5,
                "y": 22,
                "w": 118,
                "h": 101
              },
              "mouthAnchor": {
                "x": 92,
                "y": 100
              },
              "overheadAnchor": {
                "x": 64,
                "y": 22
              }
            },
            "worried": {
              "x": 288,
              "y": 720,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 5,
                "y": 22,
                "w": 118,
                "h": 101
              },
              "mouthAnchor": {
                "x": 92,
                "y": 100
              },
              "overheadAnchor": {
                "x": 64,
                "y": 22
              }
            },
            "annoyed": {
              "x": 432,
              "y": 720,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 5,
                "y": 22,
                "w": 118,
                "h": 101
              },
              "mouthAnchor": {
                "x": 92,
                "y": 100
              },
              "overheadAnchor": {
                "x": 64,
                "y": 22
              }
            },
            "rear": {
              "x": 576,
              "y": 720,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 10,
                "y": 21,
                "w": 117,
                "h": 102
              },
              "mouthAnchor": null,
              "overheadAnchor": {
                "x": 69,
                "y": 21
              }
            },
            "look_at_player": {
              "x": 720,
              "y": 720,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 17,
                "y": 22,
                "w": 111,
                "h": 101
              },
              "mouthAnchor": {
                "x": 73,
                "y": 100
              },
              "overheadAnchor": {
                "x": 73,
                "y": 22
              }
            }
          }
        }
      }
    },
    "patient": {
      "file": "patient_heads.png",
      "width": 864,
      "height": 864,
      "rows": {
        "bayang_tertinggal": {
          "name": "Bayang Tertinggal",
          "headSeatOffsetY": 3.5,
          "pixelArt": false,
          "frames": {
            "neutral": {
              "x": 0,
              "y": 0,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 25,
                "y": 21,
                "w": 94,
                "h": 106
              },
              "mouthAnchor": {
                "x": 95,
                "y": 103
              },
              "overheadAnchor": {
                "x": 72,
                "y": 21
              }
            },
            "amused": {
              "x": 144,
              "y": 0,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 25,
                "y": 21,
                "w": 94,
                "h": 106
              },
              "mouthAnchor": {
                "x": 95,
                "y": 103
              },
              "overheadAnchor": {
                "x": 72,
                "y": 21
              }
            },
            "worried": {
              "x": 288,
              "y": 0,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 25,
                "y": 21,
                "w": 94,
                "h": 106
              },
              "mouthAnchor": {
                "x": 95,
                "y": 103
              },
              "overheadAnchor": {
                "x": 72,
                "y": 21
              }
            },
            "annoyed": {
              "x": 432,
              "y": 0,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 25,
                "y": 21,
                "w": 94,
                "h": 106
              },
              "mouthAnchor": {
                "x": 95,
                "y": 103
              },
              "overheadAnchor": {
                "x": 72,
                "y": 21
              }
            },
            "rear": {
              "x": 576,
              "y": 0,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 31,
                "y": 22,
                "w": 85,
                "h": 106
              },
              "mouthAnchor": null,
              "overheadAnchor": {
                "x": 74,
                "y": 22
              }
            },
            "look_at_player": {
              "x": 720,
              "y": 0,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 23,
                "y": 21,
                "w": 98,
                "h": 106
              },
              "mouthAnchor": {
                "x": 72,
                "y": 103
              },
              "overheadAnchor": {
                "x": 72,
                "y": 21
              }
            }
          }
        },
        "otot_onomatopia": {
          "name": "Otot Onomatopia",
          "headSeatOffsetY": 3,
          "pixelArt": false,
          "frames": {
            "neutral": {
              "x": 0,
              "y": 144,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 27,
                "y": 29,
                "w": 91,
                "h": 94
              },
              "mouthAnchor": {
                "x": 94,
                "y": 101
              },
              "overheadAnchor": {
                "x": 73,
                "y": 29
              }
            },
            "amused": {
              "x": 144,
              "y": 144,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 27,
                "y": 29,
                "w": 91,
                "h": 94
              },
              "mouthAnchor": {
                "x": 94,
                "y": 101
              },
              "overheadAnchor": {
                "x": 73,
                "y": 29
              }
            },
            "worried": {
              "x": 288,
              "y": 144,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 27,
                "y": 29,
                "w": 92,
                "h": 94
              },
              "mouthAnchor": {
                "x": 95,
                "y": 101
              },
              "overheadAnchor": {
                "x": 73,
                "y": 29
              }
            },
            "annoyed": {
              "x": 432,
              "y": 144,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 27,
                "y": 29,
                "w": 92,
                "h": 94
              },
              "mouthAnchor": {
                "x": 95,
                "y": 101
              },
              "overheadAnchor": {
                "x": 73,
                "y": 29
              }
            },
            "rear": {
              "x": 576,
              "y": 144,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 30,
                "y": 28,
                "w": 87,
                "h": 94
              },
              "mouthAnchor": null,
              "overheadAnchor": {
                "x": 74,
                "y": 28
              }
            },
            "look_at_player": {
              "x": 720,
              "y": 144,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 32,
                "y": 29,
                "w": 81,
                "h": 94
              },
              "mouthAnchor": {
                "x": 73,
                "y": 101
              },
              "overheadAnchor": {
                "x": 73,
                "y": 29
              }
            }
          }
        },
        "pipi_belon": {
          "name": "Pipi Belon",
          "headSeatOffsetY": 3.5,
          "pixelArt": false,
          "frames": {
            "neutral": {
              "x": 0,
              "y": 288,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 26,
                "y": 17,
                "w": 100,
                "h": 105
              },
              "mouthAnchor": {
                "x": 100,
                "y": 98
              },
              "overheadAnchor": {
                "x": 76,
                "y": 17
              }
            },
            "amused": {
              "x": 144,
              "y": 288,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 27,
                "y": 17,
                "w": 99,
                "h": 105
              },
              "mouthAnchor": {
                "x": 100,
                "y": 98
              },
              "overheadAnchor": {
                "x": 77,
                "y": 17
              }
            },
            "worried": {
              "x": 288,
              "y": 288,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 27,
                "y": 17,
                "w": 99,
                "h": 105
              },
              "mouthAnchor": {
                "x": 100,
                "y": 98
              },
              "overheadAnchor": {
                "x": 77,
                "y": 17
              }
            },
            "annoyed": {
              "x": 432,
              "y": 288,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 27,
                "y": 17,
                "w": 99,
                "h": 105
              },
              "mouthAnchor": {
                "x": 100,
                "y": 98
              },
              "overheadAnchor": {
                "x": 77,
                "y": 17
              }
            },
            "rear": {
              "x": 576,
              "y": 288,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 32,
                "y": 17,
                "w": 90,
                "h": 105
              },
              "mouthAnchor": null,
              "overheadAnchor": {
                "x": 77,
                "y": 17
              }
            },
            "look_at_player": {
              "x": 720,
              "y": 288,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 26,
                "y": 17,
                "w": 93,
                "h": 105
              },
              "mouthAnchor": {
                "x": 73,
                "y": 98
              },
              "overheadAnchor": {
                "x": 73,
                "y": 17
              }
            }
          }
        },
        "sendi_tanah_liat": {
          "name": "Sendi Tanah Liat",
          "headSeatOffsetY": 3,
          "pixelArt": false,
          "frames": {
            "neutral": {
              "x": 0,
              "y": 432,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 16,
                "y": 23,
                "w": 101,
                "h": 101
              },
              "mouthAnchor": {
                "x": 91,
                "y": 101
              },
              "overheadAnchor": {
                "x": 67,
                "y": 23
              }
            },
            "amused": {
              "x": 144,
              "y": 432,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 16,
                "y": 23,
                "w": 100,
                "h": 101
              },
              "mouthAnchor": {
                "x": 90,
                "y": 101
              },
              "overheadAnchor": {
                "x": 66,
                "y": 23
              }
            },
            "worried": {
              "x": 288,
              "y": 432,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 16,
                "y": 23,
                "w": 101,
                "h": 101
              },
              "mouthAnchor": {
                "x": 91,
                "y": 101
              },
              "overheadAnchor": {
                "x": 67,
                "y": 23
              }
            },
            "annoyed": {
              "x": 432,
              "y": 432,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 16,
                "y": 23,
                "w": 101,
                "h": 101
              },
              "mouthAnchor": {
                "x": 91,
                "y": 101
              },
              "overheadAnchor": {
                "x": 67,
                "y": 23
              }
            },
            "rear": {
              "x": 576,
              "y": 432,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 22,
                "y": 23,
                "w": 99,
                "h": 99
              },
              "mouthAnchor": null,
              "overheadAnchor": {
                "x": 72,
                "y": 23
              }
            },
            "look_at_player": {
              "x": 720,
              "y": 432,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 25,
                "y": 23,
                "w": 95,
                "h": 101
              },
              "mouthAnchor": {
                "x": 73,
                "y": 101
              },
              "overheadAnchor": {
                "x": 73,
                "y": 23
              }
            }
          }
        },
        "demam_piksel": {
          "name": "Demam Piksel",
          "headSeatOffsetY": 2.5,
          "pixelArt": true,
          "frames": {
            "neutral": {
              "x": 0,
              "y": 576,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 16,
                "y": 24,
                "w": 104,
                "h": 96
              },
              "mouthAnchor": {
                "x": 93,
                "y": 97
              },
              "overheadAnchor": {
                "x": 68,
                "y": 24
              }
            },
            "amused": {
              "x": 144,
              "y": 576,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 16,
                "y": 24,
                "w": 100,
                "h": 96
              },
              "mouthAnchor": {
                "x": 90,
                "y": 97
              },
              "overheadAnchor": {
                "x": 66,
                "y": 24
              }
            },
            "worried": {
              "x": 288,
              "y": 576,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 16,
                "y": 24,
                "w": 104,
                "h": 96
              },
              "mouthAnchor": {
                "x": 93,
                "y": 97
              },
              "overheadAnchor": {
                "x": 68,
                "y": 24
              }
            },
            "annoyed": {
              "x": 432,
              "y": 576,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 16,
                "y": 24,
                "w": 104,
                "h": 96
              },
              "mouthAnchor": {
                "x": 93,
                "y": 97
              },
              "overheadAnchor": {
                "x": 68,
                "y": 24
              }
            },
            "rear": {
              "x": 576,
              "y": 576,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 16,
                "y": 24,
                "w": 100,
                "h": 96
              },
              "mouthAnchor": null,
              "overheadAnchor": {
                "x": 66,
                "y": 24
              }
            },
            "look_at_player": {
              "x": 720,
              "y": 576,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 20,
                "y": 24,
                "w": 104,
                "h": 96
              },
              "mouthAnchor": {
                "x": 72,
                "y": 97
              },
              "overheadAnchor": {
                "x": 72,
                "y": 24
              }
            }
          }
        },
        "hujan_peribadi": {
          "name": "Hujan Peribadi",
          "headSeatOffsetY": 3.5,
          "pixelArt": false,
          "frames": {
            "neutral": {
              "x": 0,
              "y": 720,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 14,
                "y": 18,
                "w": 112,
                "h": 106
              },
              "mouthAnchor": {
                "x": 97,
                "y": 100
              },
              "overheadAnchor": {
                "x": 70,
                "y": 18
              }
            },
            "amused": {
              "x": 144,
              "y": 720,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 15,
                "y": 18,
                "w": 111,
                "h": 106
              },
              "mouthAnchor": {
                "x": 97,
                "y": 100
              },
              "overheadAnchor": {
                "x": 71,
                "y": 18
              }
            },
            "worried": {
              "x": 288,
              "y": 720,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 15,
                "y": 18,
                "w": 110,
                "h": 106
              },
              "mouthAnchor": {
                "x": 96,
                "y": 100
              },
              "overheadAnchor": {
                "x": 70,
                "y": 18
              }
            },
            "annoyed": {
              "x": 432,
              "y": 720,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 15,
                "y": 18,
                "w": 111,
                "h": 106
              },
              "mouthAnchor": {
                "x": 97,
                "y": 100
              },
              "overheadAnchor": {
                "x": 71,
                "y": 18
              }
            },
            "rear": {
              "x": 576,
              "y": 720,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 24,
                "y": 18,
                "w": 105,
                "h": 104
              },
              "mouthAnchor": null,
              "overheadAnchor": {
                "x": 77,
                "y": 18
              }
            },
            "look_at_player": {
              "x": 720,
              "y": 720,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 18,
                "y": 18,
                "w": 109,
                "h": 106
              },
              "mouthAnchor": {
                "x": 73,
                "y": 100
              },
              "overheadAnchor": {
                "x": 73,
                "y": 18
              }
            }
          }
        }
      }
    },
    "recovered": {
      "file": "recovered_heads.png",
      "width": 864,
      "height": 864,
      "rows": {
        "bayang_tertinggal": {
          "name": "Bayang Tertinggal",
          "headSeatOffsetY": 1.12,
          "pixelArt": false,
          "frames": {
            "neutral": {
              "x": 0,
              "y": 0,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 20,
                "y": 26,
                "w": 100,
                "h": 92
              },
              "mouthAnchor": {
                "x": 94,
                "y": 97
              },
              "overheadAnchor": {
                "x": 70,
                "y": 26
              }
            },
            "amused": {
              "x": 144,
              "y": 0,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 20,
                "y": 26,
                "w": 100,
                "h": 92
              },
              "mouthAnchor": {
                "x": 94,
                "y": 97
              },
              "overheadAnchor": {
                "x": 70,
                "y": 26
              }
            },
            "worried": {
              "x": 288,
              "y": 0,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 20,
                "y": 26,
                "w": 100,
                "h": 92
              },
              "mouthAnchor": {
                "x": 94,
                "y": 97
              },
              "overheadAnchor": {
                "x": 70,
                "y": 26
              }
            },
            "annoyed": {
              "x": 432,
              "y": 0,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 20,
                "y": 26,
                "w": 100,
                "h": 92
              },
              "mouthAnchor": {
                "x": 94,
                "y": 97
              },
              "overheadAnchor": {
                "x": 70,
                "y": 26
              }
            },
            "rear": {
              "x": 576,
              "y": 0,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 21,
                "y": 27,
                "w": 99,
                "h": 91
              },
              "mouthAnchor": null,
              "overheadAnchor": {
                "x": 71,
                "y": 27
              }
            },
            "look_at_player": {
              "x": 720,
              "y": 0,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 29,
                "y": 26,
                "w": 87,
                "h": 92
              },
              "mouthAnchor": {
                "x": 73,
                "y": 97
              },
              "overheadAnchor": {
                "x": 73,
                "y": 26
              }
            }
          }
        },
        "otot_onomatopia": {
          "name": "Otot Onomatopia",
          "headSeatOffsetY": 0.32,
          "pixelArt": false,
          "frames": {
            "neutral": {
              "x": 0,
              "y": 144,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 21,
                "y": 36,
                "w": 92,
                "h": 81
              },
              "mouthAnchor": {
                "x": 89,
                "y": 99
              },
              "overheadAnchor": {
                "x": 67,
                "y": 36
              }
            },
            "amused": {
              "x": 144,
              "y": 144,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 21,
                "y": 36,
                "w": 92,
                "h": 81
              },
              "mouthAnchor": {
                "x": 89,
                "y": 99
              },
              "overheadAnchor": {
                "x": 67,
                "y": 36
              }
            },
            "worried": {
              "x": 288,
              "y": 144,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 21,
                "y": 36,
                "w": 92,
                "h": 81
              },
              "mouthAnchor": {
                "x": 89,
                "y": 99
              },
              "overheadAnchor": {
                "x": 67,
                "y": 36
              }
            },
            "annoyed": {
              "x": 432,
              "y": 144,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 21,
                "y": 36,
                "w": 92,
                "h": 81
              },
              "mouthAnchor": {
                "x": 89,
                "y": 99
              },
              "overheadAnchor": {
                "x": 67,
                "y": 36
              }
            },
            "rear": {
              "x": 576,
              "y": 144,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 31,
                "y": 34,
                "w": 90,
                "h": 83
              },
              "mouthAnchor": null,
              "overheadAnchor": {
                "x": 76,
                "y": 34
              }
            },
            "look_at_player": {
              "x": 720,
              "y": 144,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 28,
                "y": 36,
                "w": 88,
                "h": 81
              },
              "mouthAnchor": {
                "x": 72,
                "y": 99
              },
              "overheadAnchor": {
                "x": 72,
                "y": 36
              }
            }
          }
        },
        "pipi_belon": {
          "name": "Pipi Belon",
          "headSeatOffsetY": 0.45,
          "pixelArt": false,
          "frames": {
            "neutral": {
              "x": 0,
              "y": 288,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 20,
                "y": 21,
                "w": 95,
                "h": 96
              },
              "mouthAnchor": {
                "x": 90,
                "y": 95
              },
              "overheadAnchor": {
                "x": 68,
                "y": 21
              }
            },
            "amused": {
              "x": 144,
              "y": 288,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 20,
                "y": 21,
                "w": 95,
                "h": 96
              },
              "mouthAnchor": {
                "x": 90,
                "y": 95
              },
              "overheadAnchor": {
                "x": 68,
                "y": 21
              }
            },
            "worried": {
              "x": 288,
              "y": 288,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 20,
                "y": 21,
                "w": 95,
                "h": 96
              },
              "mouthAnchor": {
                "x": 90,
                "y": 95
              },
              "overheadAnchor": {
                "x": 68,
                "y": 21
              }
            },
            "annoyed": {
              "x": 432,
              "y": 288,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 20,
                "y": 21,
                "w": 95,
                "h": 96
              },
              "mouthAnchor": {
                "x": 90,
                "y": 95
              },
              "overheadAnchor": {
                "x": 68,
                "y": 21
              }
            },
            "rear": {
              "x": 576,
              "y": 288,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 26,
                "y": 22,
                "w": 89,
                "h": 95
              },
              "mouthAnchor": null,
              "overheadAnchor": {
                "x": 71,
                "y": 22
              }
            },
            "look_at_player": {
              "x": 720,
              "y": 288,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 27,
                "y": 21,
                "w": 91,
                "h": 96
              },
              "mouthAnchor": {
                "x": 73,
                "y": 95
              },
              "overheadAnchor": {
                "x": 73,
                "y": 21
              }
            }
          }
        },
        "sendi_tanah_liat": {
          "name": "Sendi Tanah Liat",
          "headSeatOffsetY": 0.45,
          "pixelArt": false,
          "frames": {
            "neutral": {
              "x": 0,
              "y": 432,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 19,
                "y": 30,
                "w": 100,
                "h": 87
              },
              "mouthAnchor": {
                "x": 93,
                "y": 97
              },
              "overheadAnchor": {
                "x": 69,
                "y": 30
              }
            },
            "amused": {
              "x": 144,
              "y": 432,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 19,
                "y": 30,
                "w": 100,
                "h": 87
              },
              "mouthAnchor": {
                "x": 93,
                "y": 97
              },
              "overheadAnchor": {
                "x": 69,
                "y": 30
              }
            },
            "worried": {
              "x": 288,
              "y": 432,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 19,
                "y": 30,
                "w": 100,
                "h": 87
              },
              "mouthAnchor": {
                "x": 93,
                "y": 97
              },
              "overheadAnchor": {
                "x": 69,
                "y": 30
              }
            },
            "annoyed": {
              "x": 432,
              "y": 432,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 19,
                "y": 30,
                "w": 100,
                "h": 87
              },
              "mouthAnchor": {
                "x": 93,
                "y": 97
              },
              "overheadAnchor": {
                "x": 69,
                "y": 30
              }
            },
            "rear": {
              "x": 576,
              "y": 432,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 21,
                "y": 31,
                "w": 98,
                "h": 86
              },
              "mouthAnchor": null,
              "overheadAnchor": {
                "x": 70,
                "y": 31
              }
            },
            "look_at_player": {
              "x": 720,
              "y": 432,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 27,
                "y": 30,
                "w": 91,
                "h": 87
              },
              "mouthAnchor": {
                "x": 73,
                "y": 97
              },
              "overheadAnchor": {
                "x": 73,
                "y": 30
              }
            }
          }
        },
        "demam_piksel": {
          "name": "Demam Piksel",
          "headSeatOffsetY": 0.52,
          "pixelArt": false,
          "frames": {
            "neutral": {
              "x": 0,
              "y": 576,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 20,
                "y": 31,
                "w": 100,
                "h": 86
              },
              "mouthAnchor": {
                "x": 94,
                "y": 97
              },
              "overheadAnchor": {
                "x": 70,
                "y": 31
              }
            },
            "amused": {
              "x": 144,
              "y": 576,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 19,
                "y": 31,
                "w": 101,
                "h": 86
              },
              "mouthAnchor": {
                "x": 94,
                "y": 97
              },
              "overheadAnchor": {
                "x": 70,
                "y": 31
              }
            },
            "worried": {
              "x": 288,
              "y": 576,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 20,
                "y": 31,
                "w": 99,
                "h": 86
              },
              "mouthAnchor": {
                "x": 93,
                "y": 97
              },
              "overheadAnchor": {
                "x": 70,
                "y": 31
              }
            },
            "annoyed": {
              "x": 432,
              "y": 576,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 19,
                "y": 31,
                "w": 101,
                "h": 86
              },
              "mouthAnchor": {
                "x": 94,
                "y": 97
              },
              "overheadAnchor": {
                "x": 70,
                "y": 31
              }
            },
            "rear": {
              "x": 576,
              "y": 576,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 19,
                "y": 33,
                "w": 96,
                "h": 84
              },
              "mouthAnchor": null,
              "overheadAnchor": {
                "x": 67,
                "y": 33
              }
            },
            "look_at_player": {
              "x": 720,
              "y": 576,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 23,
                "y": 31,
                "w": 99,
                "h": 86
              },
              "mouthAnchor": {
                "x": 73,
                "y": 97
              },
              "overheadAnchor": {
                "x": 73,
                "y": 31
              }
            }
          }
        },
        "hujan_peribadi": {
          "name": "Hujan Peribadi",
          "headSeatOffsetY": 0.7,
          "pixelArt": false,
          "frames": {
            "neutral": {
              "x": 0,
              "y": 720,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 19,
                "y": 26,
                "w": 98,
                "h": 92
              },
              "mouthAnchor": {
                "x": 92,
                "y": 97
              },
              "overheadAnchor": {
                "x": 68,
                "y": 26
              }
            },
            "amused": {
              "x": 144,
              "y": 720,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 19,
                "y": 26,
                "w": 98,
                "h": 92
              },
              "mouthAnchor": {
                "x": 92,
                "y": 97
              },
              "overheadAnchor": {
                "x": 68,
                "y": 26
              }
            },
            "worried": {
              "x": 288,
              "y": 720,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 19,
                "y": 26,
                "w": 98,
                "h": 92
              },
              "mouthAnchor": {
                "x": 92,
                "y": 97
              },
              "overheadAnchor": {
                "x": 68,
                "y": 26
              }
            },
            "annoyed": {
              "x": 432,
              "y": 720,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 19,
                "y": 26,
                "w": 98,
                "h": 92
              },
              "mouthAnchor": {
                "x": 92,
                "y": 97
              },
              "overheadAnchor": {
                "x": 68,
                "y": 26
              }
            },
            "rear": {
              "x": 576,
              "y": 720,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 27,
                "y": 28,
                "w": 92,
                "h": 90
              },
              "mouthAnchor": null,
              "overheadAnchor": {
                "x": 73,
                "y": 28
              }
            },
            "look_at_player": {
              "x": 720,
              "y": 720,
              "w": 144,
              "h": 144,
              "attachX": 72,
              "attachY": 111,
              "visibleBounds": {
                "x": 29,
                "y": 26,
                "w": 87,
                "h": 92
              },
              "mouthAnchor": {
                "x": 73,
                "y": 97
              },
              "overheadAnchor": {
                "x": 73,
                "y": 26
              }
            }
          }
        }
      }
    }
  },
  "recoveredBodies": {
    "file": "recovered_bodies.png",
    "width": 1024,
    "height": 1152,
    "rows": {
      "bayang_tertinggal": {
        "targetHeightPx": 54,
        "frames": [
          {
            "x": 4,
            "y": 4,
            "w": 106,
            "h": 175,
            "footX": 64,
            "footY": 172,
            "neckX": 60,
            "neckY": 73
          },
          {
            "x": 132,
            "y": 4,
            "w": 103,
            "h": 175,
            "footX": 67,
            "footY": 172,
            "neckX": 56,
            "neckY": 73
          },
          {
            "x": 260,
            "y": 4,
            "w": 99,
            "h": 176,
            "footX": 41,
            "footY": 173,
            "neckX": 52,
            "neckY": 74
          },
          {
            "x": 388,
            "y": 4,
            "w": 99,
            "h": 174,
            "footX": 48,
            "footY": 171,
            "neckX": 51,
            "neckY": 74
          },
          {
            "x": 516,
            "y": 4,
            "w": 92,
            "h": 174,
            "footX": 54,
            "footY": 171,
            "neckX": 49,
            "neckY": 73
          },
          {
            "x": 644,
            "y": 4,
            "w": 92,
            "h": 174,
            "footX": 54,
            "footY": 171,
            "neckX": 49,
            "neckY": 73
          },
          {
            "x": 772,
            "y": 4,
            "w": 95,
            "h": 174,
            "footX": 57,
            "footY": 171,
            "neckX": 52,
            "neckY": 72
          },
          {
            "x": 900,
            "y": 4,
            "w": 111,
            "h": 174,
            "footX": 54,
            "footY": 171,
            "neckX": 49,
            "neckY": 73
          }
        ]
      },
      "otot_onomatopia": {
        "targetHeightPx": 55,
        "frames": [
          {
            "x": 4,
            "y": 196,
            "w": 104,
            "h": 180,
            "footX": 63,
            "footY": 177,
            "neckX": 55,
            "neckY": 68
          },
          {
            "x": 132,
            "y": 196,
            "w": 93,
            "h": 178,
            "footX": 58,
            "footY": 175,
            "neckX": 49,
            "neckY": 68
          },
          {
            "x": 260,
            "y": 196,
            "w": 95,
            "h": 178,
            "footX": 33,
            "footY": 175,
            "neckX": 45,
            "neckY": 68
          },
          {
            "x": 388,
            "y": 196,
            "w": 92,
            "h": 177,
            "footX": 39,
            "footY": 174,
            "neckX": 48,
            "neckY": 68
          },
          {
            "x": 516,
            "y": 196,
            "w": 86,
            "h": 179,
            "footX": 45,
            "footY": 176,
            "neckX": 47,
            "neckY": 67
          },
          {
            "x": 644,
            "y": 196,
            "w": 86,
            "h": 179,
            "footX": 45,
            "footY": 176,
            "neckX": 46,
            "neckY": 68
          },
          {
            "x": 772,
            "y": 196,
            "w": 85,
            "h": 180,
            "footX": 44,
            "footY": 177,
            "neckX": 46,
            "neckY": 68
          },
          {
            "x": 900,
            "y": 196,
            "w": 108,
            "h": 179,
            "footX": 49,
            "footY": 176,
            "neckX": 47,
            "neckY": 68
          }
        ]
      },
      "pipi_belon": {
        "targetHeightPx": 54,
        "frames": [
          {
            "x": 4,
            "y": 388,
            "w": 99,
            "h": 179,
            "footX": 56,
            "footY": 176,
            "neckX": 54,
            "neckY": 78
          },
          {
            "x": 132,
            "y": 388,
            "w": 94,
            "h": 180,
            "footX": 56,
            "footY": 177,
            "neckX": 50,
            "neckY": 78
          },
          {
            "x": 260,
            "y": 388,
            "w": 99,
            "h": 178,
            "footX": 40,
            "footY": 175,
            "neckX": 49,
            "neckY": 79
          },
          {
            "x": 388,
            "y": 388,
            "w": 96,
            "h": 174,
            "footX": 40,
            "footY": 171,
            "neckX": 48,
            "neckY": 79
          },
          {
            "x": 516,
            "y": 388,
            "w": 90,
            "h": 176,
            "footX": 48,
            "footY": 173,
            "neckX": 46,
            "neckY": 79
          },
          {
            "x": 644,
            "y": 388,
            "w": 90,
            "h": 176,
            "footX": 48,
            "footY": 173,
            "neckX": 46,
            "neckY": 79
          },
          {
            "x": 772,
            "y": 388,
            "w": 94,
            "h": 176,
            "footX": 52,
            "footY": 173,
            "neckX": 48,
            "neckY": 79
          },
          {
            "x": 900,
            "y": 388,
            "w": 108,
            "h": 177,
            "footX": 51,
            "footY": 174,
            "neckX": 47,
            "neckY": 79
          }
        ]
      },
      "sendi_tanah_liat": {
        "targetHeightPx": 53,
        "frames": [
          {
            "x": 4,
            "y": 580,
            "w": 103,
            "h": 176,
            "footX": 61,
            "footY": 173,
            "neckX": 53,
            "neckY": 72
          },
          {
            "x": 132,
            "y": 580,
            "w": 93,
            "h": 175,
            "footX": 51,
            "footY": 172,
            "neckX": 47,
            "neckY": 71
          },
          {
            "x": 260,
            "y": 580,
            "w": 94,
            "h": 174,
            "footX": 34,
            "footY": 171,
            "neckX": 48,
            "neckY": 70
          },
          {
            "x": 388,
            "y": 580,
            "w": 94,
            "h": 173,
            "footX": 38,
            "footY": 170,
            "neckX": 46,
            "neckY": 70
          },
          {
            "x": 516,
            "y": 580,
            "w": 93,
            "h": 172,
            "footX": 55,
            "footY": 169,
            "neckX": 48,
            "neckY": 70
          },
          {
            "x": 644,
            "y": 580,
            "w": 94,
            "h": 172,
            "footX": 56,
            "footY": 169,
            "neckX": 49,
            "neckY": 71
          },
          {
            "x": 772,
            "y": 580,
            "w": 100,
            "h": 173,
            "footX": 56,
            "footY": 170,
            "neckX": 49,
            "neckY": 70
          },
          {
            "x": 900,
            "y": 580,
            "w": 110,
            "h": 172,
            "footX": 54,
            "footY": 169,
            "neckX": 48,
            "neckY": 71
          }
        ]
      },
      "demam_piksel": {
        "targetHeightPx": 53,
        "frames": [
          {
            "x": 4,
            "y": 772,
            "w": 95,
            "h": 178,
            "footX": 57,
            "footY": 175,
            "neckX": 54,
            "neckY": 74
          },
          {
            "x": 132,
            "y": 772,
            "w": 91,
            "h": 178,
            "footX": 55,
            "footY": 175,
            "neckX": 47,
            "neckY": 72
          },
          {
            "x": 260,
            "y": 772,
            "w": 89,
            "h": 175,
            "footX": 40,
            "footY": 172,
            "neckX": 47,
            "neckY": 70
          },
          {
            "x": 388,
            "y": 772,
            "w": 86,
            "h": 173,
            "footX": 34,
            "footY": 170,
            "neckX": 44,
            "neckY": 70
          },
          {
            "x": 516,
            "y": 772,
            "w": 91,
            "h": 176,
            "footX": 50,
            "footY": 173,
            "neckX": 48,
            "neckY": 72
          },
          {
            "x": 644,
            "y": 772,
            "w": 90,
            "h": 175,
            "footX": 47,
            "footY": 172,
            "neckX": 47,
            "neckY": 72
          },
          {
            "x": 772,
            "y": 772,
            "w": 91,
            "h": 174,
            "footX": 47,
            "footY": 171,
            "neckX": 47,
            "neckY": 72
          },
          {
            "x": 900,
            "y": 772,
            "w": 108,
            "h": 176,
            "footX": 51,
            "footY": 173,
            "neckX": 48,
            "neckY": 72
          }
        ]
      },
      "hujan_peribadi": {
        "targetHeightPx": 53,
        "frames": [
          {
            "x": 4,
            "y": 964,
            "w": 103,
            "h": 178,
            "footX": 56,
            "footY": 175,
            "neckX": 56,
            "neckY": 74
          },
          {
            "x": 132,
            "y": 964,
            "w": 97,
            "h": 177,
            "footX": 58,
            "footY": 174,
            "neckX": 52,
            "neckY": 75
          },
          {
            "x": 260,
            "y": 964,
            "w": 102,
            "h": 177,
            "footX": 42,
            "footY": 174,
            "neckX": 49,
            "neckY": 75
          },
          {
            "x": 388,
            "y": 964,
            "w": 96,
            "h": 176,
            "footX": 42,
            "footY": 173,
            "neckX": 48,
            "neckY": 75
          },
          {
            "x": 516,
            "y": 964,
            "w": 92,
            "h": 176,
            "footX": 52,
            "footY": 173,
            "neckX": 49,
            "neckY": 75
          },
          {
            "x": 644,
            "y": 964,
            "w": 92,
            "h": 176,
            "footX": 53,
            "footY": 173,
            "neckX": 49,
            "neckY": 75
          },
          {
            "x": 772,
            "y": 964,
            "w": 97,
            "h": 176,
            "footX": 54,
            "footY": 173,
            "neckX": 50,
            "neckY": 75
          },
          {
            "x": 900,
            "y": 964,
            "w": 112,
            "h": 176,
            "footX": 55,
            "footY": 173,
            "neckX": 50,
            "neckY": 75
          }
        ]
      }
    }
  }
};

export function getStaffDialogueHeadRow(rowId: StaffDialogueHeadId): DialogueHeadRowSpec {
  return DIALOGUE_HEAD_MANIFEST.atlases.staff.rows[rowId];
}

export function getPatientDialogueHeadRow(maladyId: MaladyId): DialogueHeadRowSpec {
  return DIALOGUE_HEAD_MANIFEST.atlases.patient.rows[maladyId];
}

export function getRecoveredDialogueHeadRow(maladyId: MaladyId): DialogueHeadRowSpec {
  return DIALOGUE_HEAD_MANIFEST.atlases.recovered.rows[maladyId];
}

export function getRecoveredHeadlessBodyRow(maladyId: MaladyId): RecoveredHeadlessRowSpec {
  return DIALOGUE_HEAD_MANIFEST.recoveredBodies.rows[maladyId];
}
