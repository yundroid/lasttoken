import { LOOKS, PERKS, type LookId, type PerkId } from '../config/shop';
import type { SimTuning } from '../config/tuning';

/** What the player owns. Points are earned by playing only. */
export interface Progress {
  points: number;
  looks: LookId[];
  look: LookId;
  perks: Record<PerkId, number>;
}

export function newProgress(): Progress {
  return { points: 0, looks: ['dot'], look: 'dot', perks: { readyMind: 0, longFlow: 0, deepFocus: 0, secondThought: 0 } };
}

/** Price of the next level, or null when the feature is complete. */
export function nextPrice(p: Progress, id: PerkId): number | null {
  return PERKS.find((perk) => perk.id === id)!.prices[p.perks[id]] ?? null;
}

/** Buys one level. Returns false and changes nothing when it is too expensive or complete. */
export function buyPerk(p: Progress, id: PerkId): boolean {
  const price = nextPrice(p, id);
  if (price === null || p.points < price) return false;
  p.points -= price;
  p.perks[id]++;
  return true;
}

/** Selects a look and buys it first if needed. */
export function chooseLook(p: Progress, id: LookId): boolean {
  if (!p.looks.includes(id)) {
    const { price } = LOOKS.find((look) => look.id === id)!;
    if (p.points < price) return false;
    p.points -= price;
    p.looks.push(id);
  }
  p.look = id;
  return true;
}

export function canBuyAnything(p: Progress): boolean {
  return LOOKS.some((look) => !p.looks.includes(look.id) && look.price <= p.points)
    || PERKS.some((perk) => (nextPrice(p, perk.id) ?? Infinity) <= p.points);
}

/** Writes the bought features into the tuning of one run. */
export function applyPerks(t: SimTuning, perks: Readonly<Record<PerkId, number>>): SimTuning {
  const value = (id: PerkId) => PERKS.find((perk) => perk.id === id)!.values[perks[id] - 1];
  t.focus.startEnergy = value('readyMind') ?? t.focus.startEnergy;
  t.score.comboWindow = value('longFlow') ?? t.score.comboWindow;
  t.focus.duration = value('deepFocus') ?? t.focus.duration;
  t.rescue.count = value('secondThought') ?? t.rescue.count;
  return t;
}
