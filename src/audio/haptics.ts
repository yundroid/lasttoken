import { tuning } from '../config/tuning';

/** Short vibrations. iPhones offer no vibration to web pages, so nothing happens there. */
export class Haptics {
  enabled = true;

  play(kind: keyof typeof tuning.haptics): void {
    if (!this.enabled || !('vibrate' in navigator)) return;
    navigator.vibrate(tuning.haptics[kind]);
  }
}
