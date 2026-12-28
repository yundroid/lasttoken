import { tuning } from '../config/tuning';

/** Keyboard and hold-left/right touch, eased so a tap is not a full-lock jerk. */
export class DigitalInput {
  private readonly keys = new Set<string>();
  private readonly touches = new Map<number, number>();
  private value = 0;

  listen(target: Window, surface: HTMLElement): void {
    target.addEventListener('keydown', (e) => {
      if (direction(e.code) !== 0) this.keys.add(e.code);
    });
    target.addEventListener('keyup', (e) => this.keys.delete(e.code));
    target.addEventListener('blur', () => this.clear());
    const press = (e: PointerEvent) => this.touches.set(e.pointerId, e.clientX < target.innerWidth / 2 ? -1 : 1);
    const release = (e: PointerEvent) => this.touches.delete(e.pointerId);
    surface.addEventListener('pointerdown', press);
    surface.addEventListener('pointermove', (e) => {
      if (this.touches.has(e.pointerId)) press(e);
    });
    target.addEventListener('pointerup', release);
    target.addEventListener('pointercancel', release);
  }

  clear(): void {
    this.keys.clear();
    this.touches.clear();
    this.value = 0;
  }

  /** `touch` is false while tilt is the active control, so stray touches do nothing. */
  update(dt: number, touch: boolean): number {
    let target = 0;
    for (const code of this.keys) target += direction(code);
    if (touch) for (const side of this.touches.values()) target += side;
    target = Math.min(1, Math.max(-1, target));
    const time = target === 0 ? tuning.digital.release : tuning.digital.attack;
    this.value += (target - this.value) * (1 - Math.exp(-dt / time));
    if (target === 0 && Math.abs(this.value) < 0.01) this.value = 0;
    return this.value;
  }
}

function direction(code: string): number {
  if (code === 'ArrowLeft' || code === 'KeyA') return -1;
  if (code === 'ArrowRight' || code === 'KeyD') return 1;
  return 0;
}
