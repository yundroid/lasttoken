/** Everything points can buy. Prices are first guesses, see the PR of stage 4. */
export type LookId = 'dot' | 'ring' | 'spark' | 'diamond' | 'ember' | 'twin';
export type PerkId = 'readyMind' | 'longFlow' | 'deepFocus' | 'secondThought';

export interface Look {
  id: LookId;
  price: number;
  /** Shape number used by the token shader. */
  shape: number;
  color: number;
  halo: number;
}

export const LOOKS: readonly Look[] = [
  { id: 'dot', price: 0, shape: 0, color: 0xfffbe8, halo: 0x51243f },
  { id: 'ring', price: 800, shape: 1, color: 0xe6fff8, halo: 0x0e4f5b },
  { id: 'spark', price: 2000, shape: 2, color: 0xfff0a8, halo: 0x7a3b12 },
  { id: 'diamond', price: 4500, shape: 3, color: 0xd9f4ff, halo: 0x1f3f73 },
  { id: 'ember', price: 9000, shape: 4, color: 0xffc9a0, halo: 0x8c2418 },
  { id: 'twin', price: 16000, shape: 5, color: 0xffffff, halo: 0x0c5f59 },
];

export interface Perk {
  id: PerkId;
  /** One price and one value per level. */
  prices: readonly number[];
  values: readonly number[];
}

export const PERKS: readonly Perk[] = [
  /** Share of focus energy at the start of a run. */
  { id: 'readyMind', prices: [1000, 3000, 7000], values: [0.4, 0.7, 1] },
  /** Combo window in seconds. */
  { id: 'longFlow', prices: [1200, 3500, 8000], values: [2.4, 2.8, 3.2] },
  /** Focus duration in seconds. */
  { id: 'deepFocus', prices: [1500, 4000, 9000], values: [3, 3.5, 4] },
  /** Forgiven crashes per run. */
  { id: 'secondThought', prices: [12000], values: [1] },
];
