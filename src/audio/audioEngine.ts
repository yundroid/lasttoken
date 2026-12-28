import { tuning } from '../config/tuning';
import { EFFECT_NAMES, LAYER_NAMES, renderEffect, renderLayer, type EffectName, type LayerName } from './synth';

/**
 * Music gains layers with speed; all layers are loops of equal length started together,
 * so they stay in time and nothing has to be scheduled during a run.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private filter: BiquadFilterNode | null = null;
  private music: GainNode | null = null;
  private effects: GainNode | null = null;
  private readonly layers = new Map<LayerName, { gain: GainNode; source: AudioBufferSourceNode }>();
  private readonly buffers = new Map<EffectName, AudioBuffer>();
  private readonly loops = new Map<LayerName, AudioBuffer>();
  private ready: Promise<void> | null = null;
  private enabled = true;
  private awake = true;

  /** Renders all sounds ahead of time, in the menu. This needs no tap. */
  private prepare(): Promise<void> {
    this.ready ??= (async () => {
      for (const name of EFFECT_NAMES) this.buffers.set(name, await renderEffect(name));
      for (const name of LAYER_NAMES) this.loops.set(name, await renderLayer(name));
    })();
    return this.ready;
  }

  /** Must first be called from a tap: browsers keep audio locked until then. */
  unlock(): void {
    if (!this.enabled) return;
    if (!this.ctx) {
      const Context = window.AudioContext as typeof AudioContext | undefined;
      if (!Context) return;
      try {
        const ctx = new Context({ latencyHint: 'interactive' });
        this.ctx = ctx;
        this.connect(ctx);
        void this.prepare().then(() => this.startMusic(ctx)).catch(() => undefined); // playable without sound
      } catch {
        return;
      }
    }
    this.sync();
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (on) void this.prepare().catch(() => undefined);
    // The first context is only made on a tap, see unlock().
    if (this.ctx) this.sync();
  }

  /** False while the app is in the background. */
  setAwake(awake: boolean): void {
    this.awake = awake;
    this.sync();
  }

  private sync(): void {
    if (!this.ctx) return;
    const change = this.enabled && this.awake ? this.ctx.resume() : this.ctx.suspend();
    void change.catch(() => undefined);
  }

  private connect(ctx: AudioContext): void {
    const { audio } = tuning;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = audio.openFilter;
    const music = ctx.createGain();
    music.gain.value = 0;
    const effects = ctx.createGain();
    effects.gain.value = audio.effects;
    const limiter = ctx.createDynamicsCompressor();
    filter.connect(music).connect(limiter);
    effects.connect(limiter);
    limiter.connect(ctx.destination);
    this.filter = filter;
    this.music = music;
    this.effects = effects;
  }

  private startMusic(ctx: AudioContext): void {
    const { filter } = this;
    if (!filter) return;
    const at = ctx.currentTime + 0.1;
    for (const name of LAYER_NAMES) {
      const source = ctx.createBufferSource();
      source.buffer = this.loops.get(name)!;
      source.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(gain).connect(filter);
      source.start(at);
      this.layers.set(name, { gain, source });
    }
  }

  /** `pace` 0..1 = share of the speed range, `level` 0..1 = music volume for this screen. */
  update(pace: number, level: number, focus: boolean): void {
    const { ctx, filter, music } = this;
    if (!ctx || !filter || !music || ctx.state !== 'running') return;
    const { audio } = tuning;
    const now = ctx.currentTime;
    music.gain.setTargetAtTime(level * audio.music, now, 0.15);
    filter.frequency.setTargetAtTime(focus ? audio.focusFilter : audio.openFilter, now, 0.12);
    for (const [name, { gain, source }] of this.layers) {
      const share = Math.min(1, Math.max(0, (pace - audio.layers[name]) / audio.layerFade));
      gain.gain.setTargetAtTime(share, now, 0.4);
      source.playbackRate.setTargetAtTime(focus ? audio.focusRate : 1, now, 0.1);
    }
  }

  play(name: EffectName, rate = 1, pan = 0): void {
    const buffer = this.buffers.get(name);
    if (!this.ctx || !this.effects || !buffer || this.ctx.state !== 'running') return;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    if (pan !== 0) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = pan;
      source.connect(panner).connect(this.effects);
    } else {
      source.connect(this.effects);
    }
    source.start();
  }
}
