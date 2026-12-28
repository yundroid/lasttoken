/** Turns variable frame times into a whole number of fixed steps. */
export class FixedLoop {
  private accumulator = 0;
  readonly dt: number;

  constructor(
    hz: number,
    private readonly maxFrame: number,
    private readonly step: () => void,
  ) {
    this.dt = 1 / hz;
  }

  reset(): void {
    this.accumulator = 0;
  }

  /** Returns the interpolation factor between the last two steps. */
  advance(frameTime: number): number {
    this.accumulator += Math.min(Math.max(frameTime, 0), this.maxFrame);
    while (this.accumulator >= this.dt) {
      this.accumulator -= this.dt;
      this.step();
    }
    return this.accumulator / this.dt;
  }
}
