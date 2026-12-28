/** Colours of each world layer. Obstacles must stand out from both ground and sky. */
export interface LayerPalette {
  skyTop: number;
  skyMid: number;
  /** Also the fog colour. */
  horizon: number;
  sun: number;
  ground: number;
  groundLine: number;
  /** Light curtain in rewarded narrow gaps and lane borders. */
  reward: number;
  blockFront: number;
  blockSide: number;
  blockTop: number;
  blockLine: number;
  blockLight: number;
}

export const LAYER_IDS = ['city', 'forest', 'archive', 'dream'] as const;
export type LayerId = (typeof LAYER_IDS)[number];

/** In the order the player travels through them. */
export const LAYERS: readonly LayerPalette[] = [
  {
    skyTop: 0x5b7f95, skyMid: 0xf0a566, horizon: 0xffc987, sun: 0xfff1cf,
    ground: 0x0e4f5b, groundLine: 0x2f8d92, reward: 0xd6fff4,
    blockFront: 0x51243f, blockSide: 0x9c3f45, blockTop: 0xf0a077, blockLine: 0x2c1430, blockLight: 0xffdca0,
  },
  {
    skyTop: 0x1f5e4c, skyMid: 0x86b35a, horizon: 0xdcea96, sun: 0xfbffd2,
    ground: 0x11463a, groundLine: 0x4c9a63, reward: 0xf4ffc9,
    blockFront: 0x3b2418, blockSide: 0x7a4c26, blockTop: 0xb5d957, blockLine: 0x1c100b, blockLight: 0xe9ff8f,
  },
  {
    skyTop: 0xc58f7c, skyMid: 0xeccfa8, horizon: 0xf8e8ca, sun: 0xfffaf0,
    ground: 0xc79a70, groundLine: 0xecd0a6, reward: 0x0b6f6c,
    blockFront: 0x5c1526, blockSide: 0x8d2b38, blockTop: 0xeccaa0, blockLine: 0x2f0914, blockLight: 0xffe6bd,
  },
  {
    skyTop: 0x1c7f8c, skyMid: 0x5cc4bf, horizon: 0xb9ece0, sun: 0xffd9c2,
    ground: 0xf0a284, groundLine: 0xffd3ba, reward: 0xffffff,
    blockFront: 0x15405a, blockSide: 0x2a6d84, blockTop: 0xffc3a8, blockLine: 0x0b2536, blockLight: 0xffe0cc,
  },
];

/** Signs and the light dot look the same everywhere, so players always recognise them. */
export const SIGNS = { risky: 0x9c3f45, safe: 0x0e4f5b, text: 0xfffbe8 };
