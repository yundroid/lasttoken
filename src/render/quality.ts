import { tuning } from '../config/tuning';

/** Lowers the render resolution step by step while the frame rate stays low. */
export class QualityController {
  scale = 1;
  fps = 60;
  private time = 0;
  private frames = 0;

  /** Forget a partial sample, e.g. after a pause. */
  restart(): void {
    this.time = this.frames = 0;
  }

  /** Returns true when the scale changed. */
  sample(dt: number): boolean {
    const q = tuning.quality;
    this.time += dt;
    this.frames++;
    if (this.time < q.sampleTime) return false;
    this.fps = this.frames / this.time;
    this.restart();
    if (this.fps >= q.targetFps || this.scale <= q.minScale) return false;
    this.scale = Math.max(q.minScale, this.scale * q.stepDown);
    return true;
  }
}
