import { APP_NAME } from '../config/app';
import { tuning } from '../config/tuning';
import { formatFactor, formatNumber, formatPercent, LOCALE_NAMES, LOCALES, text, type Locale } from '../i18n/strings';
import { canBuyAnything, type Progress } from '../core/shop';
import { SENSITIVITY, type Settings } from '../storage/storage';
import { h } from './dom';
import { ShopPanel, type ShopActions } from './shopPanel';

export type Screen = 'menu' | 'run' | 'paused' | 'countdown' | 'crash' | 'result';

export interface UiActions extends ShopActions {
  start(): void;
  pause(): void;
  resume(): void;
  recalibrate(): void;
  settingsChanged(): void;
  replayTutorial(): void;
  skipTutorial(): void;
  setLanguage(locale: Locale): void;
  nextLayer(): void;
}

export interface RunResult {
  score: number;
  distance: number;
  nearMisses: number;
  bestCombo: number;
  bestScore: number;
  isBest: boolean;
  /** Points added to the workshop balance. */
  earned: number;
  /** One sentence by the network about this run. */
  analysis: string;
}

/** All menus and the HUD. Knows nothing about the simulation. */
export class Ui {
  private readonly score = h('div', 'score', '0');
  private readonly speed = h('div', 'speed');
  private readonly speedValue = h('b');
  private readonly speedBar = h('i');
  private readonly lane = h('div', 'lane');
  private readonly focus = h('div', 'focus');
  private readonly focusLabel = h('span');
  private readonly focusBar = h('i');
  private readonly lesson = h('div', 'lesson');
  private readonly prediction = h('div', 'prediction');
  private readonly insight = h('div', 'insight');
  private readonly combo = h('div', 'combo');
  private readonly comboValue = h('b');
  private readonly comboBar = h('i');
  private readonly popup = h('div', 'popup');
  private readonly count = h('div', 'count');
  private readonly toast = h('div', 'toast');
  private readonly menuBest = h('p', 'best');
  private readonly menuHint = h('p', 'hint');
  private readonly resultTitle = h('h2');
  private readonly resultScore = h('div', 'big');
  private readonly resultAnalysis = h('p', 'analysis');
  private readonly resultStats = h('dl', 'stats');
  private readonly settingsPanel: HTMLElement;
  private readonly shopPanel: ShopPanel;
  private readonly nodes: HTMLElement[];
  private readonly shopButtons: HTMLButtonElement[] = [];
  private readonly layerButton: HTMLButtonElement;
  private insightLocked = false;
  private shownScore = -1;
  private shownSpeed = -1;
  private shownCombo = -1;
  private shownPrediction = '';
  private shownStatus = '';
  private shownFocus = '';
  private shownGateAhead = false;
  private popupTimer = 0;
  private insightTimer = 0;
  private toastTimer = 0;

  constructor(
    private readonly root: HTMLElement,
    private readonly settings: Settings,
    private readonly actions: UiActions,
    private readonly locale: Locale,
  ) {
    document.title = APP_NAME;
    document.documentElement.lang = locale;
    this.shopPanel = new ShopPanel(actions, () => this.openShop(false));
    this.layerButton = this.button('', '', () => actions.nextLayer());
    this.speed.append(this.speedValue, ` ${text('speedUnit')}`, h('span', 'track', this.speedBar));
    this.combo.append(this.comboValue, this.comboBar);

    const pause = this.button('pause', '', () => actions.pause());
    pause.setAttribute('aria-label', text('pause'));
    pause.append(h('span'), h('span'));
    const hud = h('div', 'hud', h('div', 'hud-left', this.score, this.speed, this.prediction, this.combo), h('div', 'hud-right', pause, this.lane));
    this.focus.append(this.focusLabel, h('span', 'track', this.focusBar));
    const skip = this.button('skip', text('skip'), () => actions.skipTutorial());

    const menu = h(
      'section', 'screen menu',
      h('h1', '', APP_NAME),
      h('p', 'tagline', text('tagline')),
      h('div', 'row', this.button('primary', text('start'), () => actions.start()), this.shopButton(), this.settingsButton(), this.layerButton),
      this.menuHint,
      this.menuBest,
    );
    const paused = h(
      'section', 'screen paused',
      h('h2', '', text('paused')),
      h(
        'div', 'row',
        this.button('primary', text('resume'), () => actions.resume()),
        this.button('', text('recalibrate'), () => {
          actions.recalibrate();
          this.showToast(text('recalibrated'));
        }),
        this.button('', text('restart'), () => actions.start()),
        this.settingsButton(),
      ),
    );
    const result = h(
      'section', 'screen result',
      this.resultTitle,
      this.resultScore,
      this.resultAnalysis,
      this.resultStats,
      h('div', 'row', this.button('primary', text('again'), () => actions.start()), this.shopButton(), this.settingsButton()),
    );
    // Restarting must be effortless: the whole result screen is a button.
    result.addEventListener('click', (e) => {
      if (e.target instanceof Element && !e.target.closest('button')) actions.start();
    });

    this.settingsPanel = this.createSettings();
    const rotate = h('div', 'rotate', h('span', 'phone'), h('p', '', text('rotate')), h('small', '', text('rotateHint')));
    this.toast.setAttribute('role', 'status');
    this.nodes = [
      h('div', 'tear'), hud, this.focus, this.popup, this.insight, this.lesson, skip, this.count, menu, paused, result, this.settingsPanel,
      this.shopPanel.element, this.toast, rotate,
    ];
    root.append(...this.nodes);
  }

  /** Takes everything off the page, for a rebuild in another language. */
  dispose(): void {
    for (const node of this.nodes) node.remove();
    window.clearTimeout(this.popupTimer);
    window.clearTimeout(this.insightTimer);
    window.clearTimeout(this.toastTimer);
  }

  /** True while a panel covers the screen below. */
  get panelOpen(): boolean {
    return this.settingsPanel.classList.contains('open') || this.shopPanel.element.classList.contains('open');
  }

  openSettings(): void {
    this.settingsPanel.classList.add('open');
  }

  openShop(open: boolean): void {
    this.shopPanel.element.classList.toggle('open', open);
  }

  setShop(progress: Readonly<Progress>): void {
    this.shopPanel.update(progress);
    // Says without a notification that something is affordable.
    for (const b of this.shopButtons) b.classList.toggle('news', canBuyAnything(progress));
  }

  /** Name of the layer runs start in; null hides the choice until a second one was reached. */
  setLayer(name: string | null): void {
    this.layerButton.hidden = name === null;
    this.layerButton.textContent = `${text('layer')}: ${name ?? ''}`;
  }

  show(screen: Screen): void {
    this.root.dataset.screen = screen;
    this.settingsPanel.classList.remove('open');
    this.openShop(false);
    if (screen !== 'countdown') this.count.textContent = '';
    if (screen !== 'run') {
      this.popup.classList.remove('show');
      this.insight.classList.remove('show');
    }
  }

  setMenu(best: number, hint: string): void {
    this.menuBest.textContent = best > 0 ? `${text('best')} ${formatNumber(best)}` : '';
    this.menuHint.textContent = hint;
  }

  setHud(score: number, combo: number, comboLeft: number): void {
    const whole = Math.floor(score);
    if (whole !== this.shownScore) {
      this.shownScore = whole;
      this.score.textContent = formatNumber(whole);
    }
    if (combo !== this.shownCombo) {
      this.shownCombo = combo;
      this.combo.classList.toggle('show', combo > 0);
      this.comboValue.textContent = combo > 0 ? `x${combo}` : '';
    }
    if (combo > 0) this.comboBar.style.transform = `scaleX(${comboLeft.toFixed(3)})`;
  }

  /** `share` is the part of the top speed reached, 0..1. */
  setSpeed(speed: number, share: number): void {
    const whole = Math.round(speed);
    if (whole === this.shownSpeed) return;
    this.shownSpeed = whole;
    this.speedValue.textContent = formatNumber(whole);
    this.speedBar.style.transform = `scaleX(${Math.min(1, share).toFixed(3)})`;
  }

  /** What currently changes the rules, below the pause button: a risky lane or a running event. */
  setStatus(factor: number, label: string): void {
    const value = `${factor}${label}`;
    if (value === this.shownStatus) return;
    this.shownStatus = value;
    this.lane.classList.toggle('show', label !== '');
    this.lane.replaceChildren(h('b', '', factor > 1 ? `x${factor}` : ''), label);
  }

  /** Moves short texts off the signs while a prediction gate is ahead. */
  setGateAhead(ahead: boolean): void {
    if (ahead === this.shownGateAhead) return;
    this.shownGateAhead = ahead;
    this.root.classList.toggle('gate-ahead', ahead);
  }

  /** `energy` 0..1; while focus runs, `left` counts down from 1 to 0. */
  setFocus(energy: number, left: number, readyText: string): void {
    const state = left > 0 ? 'on' : energy >= 1 ? 'ready' : energy > 0 ? 'some' : 'none';
    if (state !== this.shownFocus) {
      this.shownFocus = state;
      this.focus.dataset.state = state;
      this.root.classList.toggle('focusing', state === 'on');
      this.focusLabel.textContent = state === 'ready' ? readyText : text('focus');
    }
    if (state !== 'none') this.focusBar.style.transform = `scaleX(${(left > 0 ? left : energy).toFixed(3)})`;
  }

  /** Instruction of the tutorial; null ends it. */
  setLesson(message: string | null): void {
    this.root.classList.toggle('learning', message !== null);
    this.lesson.textContent = message ?? '';
  }

  /** `share` 0..1 = how well the network predicts the player, null = still watching. */
  setPrediction(share: number | null, bonus: number): void {
    const factor = bonus >= 1.05 ? `  ${formatFactor(bonus)}` : '';
    const value = share === null ? '' : `${text('prediction')} ${formatPercent(share)}${factor}`;
    if (value === this.shownPrediction) return;
    this.shownPrediction = value;
    this.prediction.textContent = value;
    this.prediction.classList.toggle('bonus', factor !== '');
  }

  /** The network talks to the player. Announcements of events matter more and are not talked over. */
  showInsight(message: string, important = false): void {
    if (this.insightLocked && !important) return;
    this.insightLocked = important;
    this.insight.classList.toggle('alert', important);
    this.insight.textContent = message;
    this.insight.classList.add('show');
    window.clearTimeout(this.insightTimer);
    this.insightTimer = window.setTimeout(() => {
      this.insightLocked = false;
      this.insight.classList.remove('show');
    }, (important ? tuning.flow.eventTime : tuning.flow.insightTime) * 1000);
  }

  showPoints(label: string, points: number): void {
    this.showNote(`${label} +${formatNumber(points)}`);
  }

  /** Short text in the middle of the view. */
  showNote(message: string): void {
    this.popup.textContent = message;
    this.popup.classList.remove('show');
    void this.popup.offsetWidth; // restart the CSS animation
    this.popup.classList.add('show');
    window.clearTimeout(this.popupTimer);
    this.popupTimer = window.setTimeout(() => this.popup.classList.remove('show'), tuning.flow.popupTime * 1000);
  }

  setCountdown(seconds: number): void {
    const value = String(seconds);
    if (this.count.textContent !== value) this.count.textContent = value;
  }

  setResult(r: RunResult): void {
    this.resultTitle.textContent = r.isBest ? text('newBest') : text('crashed');
    this.resultAnalysis.textContent = r.analysis;
    this.resultScore.textContent = formatNumber(r.score);
    const stat = (name: string, value: string) => h('div', '', h('dt', '', name), h('dd', '', value));
    this.resultStats.replaceChildren(
      stat(text('distance'), `${formatNumber(r.distance)} m`),
      stat(text('nearMisses'), formatNumber(r.nearMisses)),
      stat(text('bestCombo'), `x${Math.max(1, r.bestCombo)}`),
      stat(text('best'), formatNumber(r.bestScore)),
      stat(text('earned'), `+${formatNumber(r.earned)}`),
    );
  }

  showToast(message: string): void {
    this.toast.textContent = message;
    this.toast.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove('show'), 4000);
  }

  private button(className: string, label: string, onClick: () => void): HTMLButtonElement {
    const b = h('button', className, label);
    b.type = 'button';
    b.addEventListener('click', () => {
      b.blur(); // otherwise Space would press it again during the run
      onClick();
    });
    return b;
  }

  private settingsButton(): HTMLButtonElement {
    return this.button('', text('settings'), () => this.openSettings());
  }

  private shopButton(): HTMLButtonElement {
    const b = this.button('', text('shop'), () => this.openShop(true));
    this.shopButtons.push(b);
    return b;
  }

  private createSettings(): HTMLElement {
    const s = this.settings;
    const changed = () => this.actions.settingsChanged();

    const control = h('div', 'choice');
    for (const [value, label] of [['tilt', text('controlTilt')], ['touch', text('controlTouch')]] as const) {
      const b = this.button('', label, () => {
        s.control = value;
        mark();
        changed();
      });
      b.dataset.value = value;
      control.append(b);
    }
    const mark = () => {
      for (const b of control.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.value === s.control));
    };
    mark();

    const language = h('div', 'choice');
    for (const code of LOCALES) {
      const b = this.button('', LOCALE_NAMES[code], () => this.actions.setLanguage(code));
      b.setAttribute('aria-pressed', String(code === this.locale));
      language.append(b);
    }

    const slider = h('input');
    slider.type = 'range';
    slider.min = String(SENSITIVITY.min);
    slider.max = String(SENSITIVITY.max);
    slider.step = String(SENSITIVITY.step);
    slider.value = String(s.sensitivity);
    const shown = h('output', '', s.sensitivity.toFixed(1));
    slider.addEventListener('input', () => {
      s.sensitivity = Number(slider.value);
      shown.textContent = s.sensitivity.toFixed(1);
      changed();
    });

    const toggle = (key: 'invert' | 'reduceMotion' | 'sound' | 'haptics') => {
      const box = h('input');
      box.type = 'checkbox';
      box.checked = s[key];
      box.addEventListener('change', () => {
        s[key] = box.checked;
        changed();
      });
      return h('label', 'line', text(key), box);
    };

    return h(
      'section', 'settings',
      h('h2', '', text('settings')),
      h('div', 'line', text('control'), control),
      h('div', 'line', text('language'), language),
      h('label', 'line', text('sensitivity'), h('span', 'slider', slider, shown)),
      h('div', 'pair', toggle('invert'), toggle('reduceMotion'), toggle('sound'), toggle('haptics')),
      h(
        'div', 'row',
        this.button('primary', text('close'), () => this.settingsPanel.classList.remove('open')),
        this.button('soft', text('replayTutorial'), () => this.actions.replayTutorial()),
      ),
    );
  }
}
