/** Colours of each world layer. Obstacles must stand out from both ground and sky. */
export interface LayerPalette {
  skyTop: number;
  skyMid: number;
  /** Also the fog colour. */
  horizon: number;
  sun: number;
  ground: number;
  groundLine: number;
  blockFront: number;
  blockSide: number;
  blockTop: number;
  blockLine: number;
  blockLight: number;
  /** Light curtain in rewarded narrow gaps. */
  reward: number;
  token: number;
}

export const DATA_CITY: LayerPalette = {
  skyTop: 0x5b7f95,
  skyMid: 0xf0a566,
  horizon: 0xffc987,
  sun: 0xfff1cf,
  ground: 0x0e4f5b,
  groundLine: 0x2f8d92,
  blockFront: 0x51243f,
  blockSide: 0x9c3f45,
  blockTop: 0xf0a077,
  blockLine: 0x2c1430,
  blockLight: 0xffdca0,
  reward: 0xd6fff4,
  token: 0xfffbe8,
};
