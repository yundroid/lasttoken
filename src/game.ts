import { AudioEngine } from './audio/audioEngine';
import type { EffectName } from './audio/synth';
import { Haptics } from './audio/haptics';
import { analyse } from './adapt/insight';
import { DATA_CITY } from './config/layers';
import { tuning } from './config/tuning';
import { autopilotSteer } from './core/autopilot';
import { FixedLoop } from './core/loop';
import { Simulation } from './core/simulation';
import { Tutorial, tutorialTuning } from './core/tutorial';
import { analysisText, formatNumber, text } from './i18n/strings';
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
  private seenHallucinations = 0;
  private seenLanes = 0;
  private wasFocused = false;
  private tutorial: Tutorial | null = null;
  private lastTap = { time: -Infinity, x: 0, y: 0 };
  private readonly audio = new AudioEngine();
  private readonly haptics = new Haptics();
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
    this.renderer = new GameRenderer(canvas, DATA_CITY, (lane) => [
      `%${formatNumber(lane.safety * 100)} ${text('laneSafety')}`,
      `x${lane.factor}`,
    ]);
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
      replayTutorial: () => {
        this.save.tutorialDone = false;
        void this.start();
      },
      skipTutorial: () => this.endTutorial(),
    });
    this.applySettings();
    this.tilt.listen(window);
    this.digital.listen(window, canvas);
    canvas.addEventListener('pointerdown', (e) => this.detectDoubleTap(e));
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
    this.audio.setEnabled(this.save.settings.sound);
    this.haptics.enabled = this.save.settings.haptics;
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
    this.audio.unlock();
    this.enterFullscreen();
    await asked;
    this.starting = false;

    this.tutorial = this.save.tutorialDone ? null : new Tutorial();
    this.newRun();
    this.needsCalibration = true;
    this.begin();
    this.showLesson();
    void this.keepAwake();
    if (document.hidden || this.portrait.matches) this.pause();
  }

  private newRun(): void {
    const t = structuredClone(tuning.sim);
    this.sim.reset(this.tutorial ? tutorialTuning(t) : t, this.nextSeed(), this.save.habits);
    this.seenNearMisses = this.seenNarrowGaps = this.seenInsights = this.seenHallucinations = this.seenLanes = 0;
    this.wasFocused = false;
    this.autopilotUsed = false;
  }

  /** Goes straight from the lesson into a real run, with a countdown to settle in. */
  private endTutorial(): void {
    if (!this.tutorial) return;
    this.tutorial = null;
    this.save.tutorialDone = true;
    writeSave(this.save);
    this.newRun();
    this.countdown = tuning.flow.resumeCountdown;
    this.show('countdown');
    this.ui.setLesson(text('learnDone'));
  }

  private showLesson(): void {
    const mode = !this.touchDevice ? 'Keys' : this.usesTilt ? 'Tilt' : 'Touch';
    const step = this.tutorial?.step;
    if (step === 'right') this.ui.setLesson(text(`learnRight${mode}`));
    else if (step === 'left') this.ui.setLesson(text(`learnLeft${mode}`));
    else if (step === 'dodge') this.ui.setLesson(text('learnDodge'));
    else if (step === 'fake') this.ui.setLesson(text('learnFake'));
    else if (step === 'focus') this.ui.setLesson(text(this.touchDevice ? 'learnFocusTouch' : 'learnFocusKeys'));
    else this.ui.setLesson(null);
  }

  private teach(tutorial: Tutorial, dt: number): void {
    if (this.sim.crashed && tutorial.forgive(this.sim)) {
      this.feel('crash', 'nearMiss');
      this.ui.showNote(text('learnHit'));
    }
    if (!tutorial.update(dt, this.sim, this.steer)) return;
    if (tutorial.step === 'done') this.endTutorial();
    else this.showLesson();
  }

  private detectDoubleTap(e: PointerEvent): void {
    const { time, x, y } = this.lastTap;
    const near = Math.hypot(e.clientX - x, e.clientY - y) <= tuning.doubleTap.distance;
    const isDouble = near && e.timeStamp - time <= tuning.doubleTap.time * 1000;
    this.lastTap = { time: isDouble ? -Infinity : e.timeStamp, x: e.clientX, y: e.clientY };
    if (isDouble) this.focus();
  }

  private focus(): void {
    if (this.screen !== 'run' || !this.sim.activateFocus()) return;
    this.wasFocused = true;
    this.feel('focusOn', 'focus');
  }

  private feel(sound: EffectName, touch: keyof typeof tuning.haptics | null, rate = 1, pan = 0): void {
    this.audio.play(sound, rate, pan);
    if (touch) this.haptics.play(touch);
  }

  /** Turns everything that happened in the simulation since the last frame into feedback. */
  private showEvents(): void {
    const { sim, ui } = this;
    if (sim.nearMisses > this.seenNearMisses) {
      this.seenNearMisses = sim.nearMisses;
      ui.showPoints(text('nearMiss'), sim.lastNearMissPoints);
      this.renderer.flash();
      this.feel('nearMiss', 'nearMiss', 1 + 0.06 * (sim.combo - 1), 0.6 * sim.lastNearMissSide);
    }
    if (sim.narrowGaps > this.seenNarrowGaps) {
      this.seenNarrowGaps = sim.narrowGaps;
      ui.showPoints(text('narrowGap'), sim.lastNarrowPoints);
      this.renderer.flash();
      this.feel('reward', 'reward');
    }
    if (sim.hallucinations > this.seenHallucinations) {
      this.seenHallucinations = sim.hallucinations;
      ui.showPoints(text('hallucination'), sim.lastHallucinationPoints);
      this.renderer.flash();
      this.feel('hallucination', 'reward');
    }
    if (sim.lanesEntered > this.seenLanes) {
      this.seenLanes = sim.lanesEntered;
      ui.showNote(sim.lane > 1 ? `${text('riskyLane')} x${sim.lane}` : text('safeLane'));
      this.feel('gate', null, sim.lane > 1 ? 1.26 : 1);
    }
    if (sim.insights > this.seenInsights && sim.insight) {
      this.seenInsights = sim.insights;
      ui.showInsight(text(sim.insight));
      this.feel('remark', null);
    }
    if (this.wasFocused && sim.focusLeft <= 0) {
      this.wasFocused = false;
      this.feel('focusOff', null);
    }
  }

  private begin(): void {
    if (!this.tutorial) this.ui.setLesson(null);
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
    this.feel('crash', 'crash');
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
      alpha = this.loop.advance(dt * sim.timeScale);
      this.showEvents();
      if (this.tutorial) this.teach(this.tutorial, dt);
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
    this.ui.setLane(sim.lane);
    this.ui.setGateAhead(sim.forks.startNear(sim.z) > sim.z);
    const { duration, easeIn, easeOut } = sim.t.focus;
    this.ui.setFocus(sim.energy, sim.focusLeft / duration, text(this.touchDevice ? 'focusReadyTouch' : 'focusReadyKeys'));
    const glow = Math.max(0, Math.min(1, (duration - sim.focusLeft) / easeIn, sim.focusLeft / easeOut)) * 0.4;
    this.renderer.ribbon.setGlow(this.debug?.options.showPath ? 0.45 : glow);
    const pace = (sim.speed - sim.t.speed.start) / Math.max(1, sim.t.speed.max - sim.t.speed.start);
    const level = this.screen === 'run' ? 1 : this.screen === 'paused' ? 0.15 : 0.4;
    this.audio.update(this.screen === 'run' ? pace : -0.5, level, sim.focusLeft > 0);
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
      this.audio.setAwake(!document.hidden);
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
        if (this.screen === 'run' && e.code === 'Space') this.focus();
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
