import { analyse } from './adapt/insight';
import { DATA_CITY } from './config/layers';
import { tuning } from './config/tuning';
import { autopilotSteer } from './core/autopilot';
import { FixedLoop } from './core/loop';
import { Simulation } from './core/simulation';
import { analysisText, text } from './i18n/strings';
import { DigitalInput } from './input/digitalInput';
import { browserTiltEnvironment, TiltInput } from './input/tiltInput';
import { GameRenderer } from './render/gameRenderer';
import { loadSave, writeSave } from './storage/storage';
import type { DebugPanel } from './ui/debugPanel';
import { Ui, type Screen } from './ui/ui';

/** Wires input, simulation, rendering and UI together. The only owner of the app state. */
export class Game {
  readonly sim: Simulation;
  screen: Screen = 'menu';
  private readonly save = loadSave(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  private readonly tilt = new TiltInput(browserTiltEnvironment());
  private readonly digital = new DigitalInput();
  private readonly renderer: GameRenderer;
  private readonly ui: Ui;
  private readonly loop: FixedLoop;
  private readonly portrait = window.matchMedia('(orientation: portrait) and (pointer: coarse)');
  private readonly touchDevice = window.matchMedia('(pointer: coarse)').matches;
  private steer = 0;
  private lastFrame = 0;
  private countdown = 0;
  private crashTime = 0;
  private seenNearMisses = 0;
  private seenNarrowGaps = 0;
  private seenInsights = 0;
  /** Runs steered by the debug autopilot must not teach the network. */
  private autopilotUsed = false;
  private needsCalibration = true;
  /** Set when tilt was chosen but cannot be used in this session. */
  private tiltBlocked = false;
  private askedPermission = false;
  private lastControl = this.save.settings.control;
  private starting = false;
  private wakeLock: WakeLockSentinel | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    root: HTMLElement,
    private readonly fixedSeed: number | null,
    private readonly debug: DebugPanel | null,
  ) {
    this.renderer = new GameRenderer(canvas, DATA_CITY);
    this.sim = new Simulation(structuredClone(tuning.sim), this.nextSeed());
    this.loop = new FixedLoop(tuning.sim.stepHz, tuning.flow.maxFrame, () => this.sim.step(this.steer));
    this.ui = new Ui(root, this.save.settings, {
      start: () => {
        if (this.screen !== 'result' || this.restartUnlocked()) void this.start();
      },
      pause: () => this.pause(),
      resume: () => void this.resume(),
      recalibrate: () => (this.needsCalibration = true),
      settingsChanged: () => this.applySettings(),
    });
    this.applySettings();
    this.tilt.listen(window);
    this.digital.listen(window, canvas);
    this.listen();
    this.show('menu');
    requestAnimationFrame((now) => {
      this.lastFrame = now;
      this.frame(now);
    });
  }

  private get usesTilt(): boolean {
    return this.save.settings.control === 'tilt' && !this.tiltBlocked;
  }

  private show(screen: Screen): void {
    this.screen = screen;
    if (screen === 'menu') this.ui.setMenu(this.save.bestScore, this.controlHint());
    this.ui.show(screen);
  }

  private controlHint(): string {
    if (!this.touchDevice) return text('hintKeys');
    return text(this.usesTilt ? 'hintTilt' : 'hintTouch');
  }

  private applySettings(): void {
    const { control } = this.save.settings;
    if (control !== this.lastControl) {
      // Choosing tilt again is also the way to retry after a denied permission.
      this.lastControl = control;
      this.askedPermission = this.tiltBlocked = false;
      this.needsCalibration = true;
    }
    document.body.classList.toggle('reduce-motion', this.save.settings.reduceMotion);
    writeSave(this.save);
    this.ui.setMenu(this.save.bestScore, this.controlHint());
  }

  private nextSeed(): number {
    return this.fixedSeed ?? crypto.getRandomValues(new Uint32Array(1))[0]! >>> 0;
  }

  /** iOS shows its prompt only when asked straight from the tap that led here. */
  private async askForTilt(): Promise<void> {
    if (this.save.settings.control !== 'tilt' || this.askedPermission) return;
    this.askedPermission = true;
    const answer = await TiltInput.requestPermission();
    if (answer === 'granted') return;
    this.tiltBlocked = true;
    if (this.touchDevice) this.ui.showToast(text(answer === 'denied' ? 'tiltDenied' : 'tiltMissing'));
  }

  private async start(): Promise<void> {
    if (this.starting) return;
    this.starting = true;
    const asked = this.askForTilt();
    this.enterFullscreen();
    await asked;
    this.starting = false;

    this.sim.reset(structuredClone(tuning.sim), this.nextSeed(), this.save.habits);
    this.seenNearMisses = this.seenNarrowGaps = this.seenInsights = 0;
    this.autopilotUsed = false;
    this.needsCalibration = true;
    this.begin();
    void this.keepAwake();
    if (document.hidden || this.portrait.matches) this.pause();
  }

  private begin(): void {
    this.digital.clear();
    this.loop.reset();
    this.renderer.quality.restart();
    this.show('run');
  }

  private pause(): void {
    if (this.screen !== 'run' && this.screen !== 'countdown') return;
    this.show('paused');
  }

  private async resume(): Promise<void> {
    if (this.screen !== 'paused') return;
    await this.askForTilt(); // the control type may have been switched to tilt meanwhile
    if (this.screen !== 'paused' || this.portrait.matches) return;
    this.countdown = tuning.flow.resumeCountdown;
    this.show('countdown');
    void this.keepAwake();
  }

  /** Back from the background: count down again and take the new grip as neutral. */
  private interrupted(): void {
    this.pause();
    this.needsCalibration = true;
    void this.resume();
  }

  private crash(): void {
    this.crashTime = 0;
    const { sim, save } = this;
    const isBest = Math.floor(sim.score) > Math.floor(save.bestScore);
    save.bestScore = Math.max(save.bestScore, sim.score);
    save.bestDistance = Math.max(save.bestDistance, sim.z);
    if (!this.autopilotUsed) save.habits = sim.habits.snapshot();
    writeSave(save);
    this.ui.setResult({
      score: sim.score,
      distance: sim.z,
      nearMisses: sim.nearMisses,
      bestCombo: sim.bestCombo,
      bestScore: save.bestScore,
      isBest,
      analysis: analysisText(analyse(sim.t, sim.habits)),
    });
    this.show('crash');
  }

  private readonly frame = (now: number): void => {
    requestAnimationFrame(this.frame);
    const gap = Math.max(0, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    // Not every web view announces that it was frozen, so a long gap counts as an interruption too.
    if (gap > tuning.flow.interruptGap && (this.screen === 'run' || this.screen === 'countdown')) this.interrupted();
    // Time spent in the background must not eat the countdown or any other timer.
    const dt = Math.min(gap, tuning.flow.maxFrame);
    const { sim } = this;

    let alpha = 1;
    let crash = 0;
    if (this.screen === 'run') {
      this.steer = this.readSteer(dt);
      alpha = this.loop.advance(dt);
      if (sim.nearMisses > this.seenNearMisses) {
        this.seenNearMisses = sim.nearMisses;
        this.ui.showPoints(text('nearMiss'), sim.lastNearMissPoints);
        this.renderer.flash();
      }
      if (sim.narrowGaps > this.seenNarrowGaps) {
        this.seenNarrowGaps = sim.narrowGaps;
        this.ui.showPoints(text('narrowGap'), sim.lastNarrowPoints);
        this.renderer.flash();
      }
      if (sim.insights > this.seenInsights && sim.insight) {
        this.seenInsights = sim.insights;
        this.ui.showInsight(text(sim.insight));
      }
      if (sim.crashed) {
        alpha = 1;
        this.crash();
      }
    } else if (this.screen === 'menu') {
      // The menu shows a live world played by the autopilot.
      this.steer = autopilotSteer(sim);
      alpha = this.loop.advance(dt);
    } else if (this.screen === 'countdown') {
      this.countdown -= dt;
      if (this.countdown <= 0) this.begin();
      else this.ui.setCountdown(Math.ceil(this.countdown));
    } else if (this.screen === 'crash' || this.screen === 'result') {
      this.crashTime += dt;
      if (this.screen === 'crash' && this.crashTime >= tuning.crash.effectTime) this.show('result');
    }
    if (this.screen === 'crash') crash = Math.max(0.001, this.crashTime / tuning.crash.effectTime);
    if (this.screen === 'result') crash = 1;

    this.ui.setHud(sim.score, sim.combo, sim.comboTime / sim.t.score.comboWindow);
    this.ui.setSpeed(sim.speed, sim.speed / sim.t.speed.max);
    this.ui.setPrediction(sim.networkActive ? sim.habits.predictability : null, sim.novelty);
    if (this.debug) this.updateDebug(now, this.debug);
    const active = this.screen === 'run' || this.screen === 'menu';
    if (active && this.renderer.quality.sample(dt)) this.renderer.resize();
    this.renderer.render(sim, {
      alpha,
      dt,
      steer: active || this.screen === 'countdown' ? this.steer : 0,
      crash,
      reduceMotion: this.save.settings.reduceMotion,
    });
  };

  private readSteer(dt: number): number {
    if (this.usesTilt) {
      if (this.tilt.available && this.needsCalibration) {
        this.tilt.calibrate();
        this.needsCalibration = false;
      } else if (!this.tilt.available && this.sim.time > tuning.sensorTimeout) {
        this.tiltBlocked = true;
        if (this.touchDevice) this.ui.showToast(text('tiltMissing'));
      }
    }
    const { sensitivity, invert } = this.save.settings;
    const tilt = this.usesTilt && this.tilt.available ? this.tilt.update(dt, sensitivity, invert) : 0;
    const digital = this.digital.update(dt, !this.usesTilt);
    if (this.debug?.options.autopilot) {
      this.autopilotUsed = true;
      return autopilotSteer(this.sim);
    }
    return digital !== 0 ? digital : tilt;
  }

  private updateDebug(now: number, panel: DebugPanel): void {
    this.renderer.ribbon.mesh.visible = panel.options.showPath;
    panel.update(now, {
      fps: this.renderer.quality.fps,
      resolution: this.renderer.quality.scale,
      seed: this.sim.seed,
      speed: this.sim.speed,
      time: this.sim.time,
      tiltAngle: this.tilt.angle,
      steer: this.steer,
      habits: this.sim.habits,
      pressure: this.sim.pressure.sideAt(this.sim.z),
    });
  }

  private listen(): void {
    window.addEventListener('resize', () => this.renderer.resize());
    this.portrait.addEventListener('change', () => {
      if (this.portrait.matches) this.pause();
    });
    let pausedByHide = false;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        pausedByHide = this.screen === 'run' || this.screen === 'countdown';
        this.digital.clear();
        this.pause();
      } else if (pausedByHide) {
        pausedByHide = false;
        this.interrupted();
      }
    });
    // A tap during the crash effect restarts too, once accidental touches are ruled out.
    window.addEventListener('pointerdown', () => {
      if (this.canSkipCrash()) void this.start();
    });
    window.addEventListener('keydown', (e) => {
      if (e.repeat || this.ui.settingsOpen) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.screen === 'paused') void this.resume();
        else this.pause();
      } else if (e.code === 'Space' || e.code === 'Enter') {
        if (e.target instanceof HTMLButtonElement) return; // the button handles it
        if (this.screen === 'paused') void this.resume();
        else if (this.screen === 'menu' || this.screen === 'result' || this.canSkipCrash()) void this.start();
      }
    });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private canSkipCrash(): boolean {
    return this.screen === 'crash' && this.restartUnlocked();
  }

  private restartUnlocked(): boolean {
    return this.crashTime >= (this.usesTilt ? tuning.crash.inputLock : tuning.crash.inputLockTouch);
  }

  /** Android browsers: full screen locked to landscape. iPhones have neither API; the app needs none. */
  private enterFullscreen(): void {
    const root = document.documentElement;
    const needsPrompt = 'requestPermission' in (window.DeviceOrientationEvent ?? {});
    const isApp = 'Capacitor' in window;
    if (isApp || !this.touchDevice || needsPrompt || document.fullscreenElement || !root.requestFullscreen) return;
    const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    root.requestFullscreen({ navigationUI: 'hide' })
      .then(() => orientation.lock?.('landscape'))
      .catch(() => undefined);
  }

  /** Tilt players never touch the screen, so it would dim in the middle of a run. */
  private async keepAwake(): Promise<void> {
    if (this.wakeLock && !this.wakeLock.released) return;
    try {
      this.wakeLock = (await navigator.wakeLock?.request('screen')) ?? null;
    } catch {
      this.wakeLock = null;
    }
  }
}
