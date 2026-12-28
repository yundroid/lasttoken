import type { SimTuning } from '../config/tuning';
import type { Dodge, Habits } from './habits';

/** Things the network says during a run. The UI maps them to text. */
export type Insight = 'knewRight' | 'knewLeft' | 'likesWide' | 'lost';

/** Decides when the network speaks up. Rare on purpose: each line has to be true and surprising. */
export class Commentator {
  private quiet = 0;
  private solved = false;
  private toldWide = false;

  reset(): void {
    this.quiet = 0;
    this.solved = this.toldWide = false;
  }

  tick(dt: number): void {
    this.quiet = Math.max(0, this.quiet - dt);
  }

  /** Call before the dodge is learned, so a hit was a real prediction. */
  comment(t: SimTuning, habits: Habits, dodge: Dodge, active: boolean): Insight | null {
    const p = habits.predictability;
    if (p === null || !active) return null;
    const { solvedAt, lostFrom, lostAt, insightPause } = t.adapt;
    let line: Insight | null = null;
    if (this.solved && p < lostAt) {
      this.solved = false;
      line = 'lost';
    } else if (Math.abs(habits.sideBias) >= solvedAt && Math.sign(habits.sideBias) === dodge.side) {
      line = dodge.side > 0 ? 'knewRight' : 'knewLeft';
    } else if (!this.toldWide && habits.wideBias >= solvedAt) {
      line = 'likesWide';
    }
    if (p >= lostFrom) this.solved = true;
    if (line === null || this.quiet > 0) return null;
    if (line === 'likesWide') this.toldWide = true;
    this.quiet = insightPause;
    return line;
  }
}

export type Analysis =
  | { kind: 'unknown' | 'wide' | 'late' | 'balanced' }
  | { kind: 'right' | 'left'; percent: number };

/** One honest sentence about the run, based on its plain counts. */
export function analyse(t: SimTuning, h: Habits): Analysis {
  const a = t.adapt;
  if (h.dodges < a.analysisDodges) return { kind: 'unknown' };
  const right = Math.round((h.dodgesRight / h.dodges) * 100);
  if (right >= a.analysisShare * 100) return { kind: 'right', percent: right };
  if (100 - right >= a.analysisShare * 100) return { kind: 'left', percent: 100 - right };
  if (h.gapChoices >= a.analysisDodges && h.gapChoicesWide / h.gapChoices >= a.analysisShare) return { kind: 'wide' };
  if (h.early <= a.lateBelow) return { kind: 'late' };
  return { kind: 'balanced' };
}
