/** Builds every sound from oscillators and noise. No audio files are used. */

const RATE = 32000;
const BPM = 108;
const BEAT = 60 / BPM;
const BARS = 8;
/** Length of one music loop in seconds. */
export const LOOP = BARS * 4 * BEAT;
/** Longest time a note rings on after its section. */
const TAIL = 1.4;

export type LayerName = 'pad' | 'bass' | 'ticks' | 'arp' | 'kick';
export type EffectName = 'nearMiss' | 'reward' | 'hallucination' | 'gate' | 'focusOn' | 'focusOff' | 'crash' | 'remark' | 'event';

interface Tone {
  type: OscillatorType;
  from: number;
  to?: number;
  at: number;
  attack?: number;
  length: number;
  gain: number;
  filter?: number;
  detune?: number;
}

function tone(ctx: BaseAudioContext, t: Tone): void {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = t.type;
  osc.detune.value = t.detune ?? 0;
  osc.frequency.setValueAtTime(t.from, t.at);
  if (t.to) osc.frequency.exponentialRampToValueAtTime(t.to, t.at + t.length);
  envelope(amp.gain, t.at, t.attack ?? 0.005, t.length, t.gain);
  let out: AudioNode = osc;
  if (t.filter) {
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = t.filter;
    out = out.connect(low);
  }
  out.connect(amp).connect(ctx.destination);
  osc.start(t.at);
  osc.stop(t.at + t.length + 0.05);
}

interface Hiss {
  at: number;
  length: number;
  gain: number;
  type: BiquadFilterType;
  from: number;
  to?: number;
  q?: number;
  attack?: number;
}

function hiss(ctx: BaseAudioContext, h: Hiss): void {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx);
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = h.type;
  filter.Q.value = h.q ?? 1;
  filter.frequency.setValueAtTime(h.from, h.at);
  if (h.to) filter.frequency.exponentialRampToValueAtTime(h.to, h.at + h.length);
  const amp = ctx.createGain();
  envelope(amp.gain, h.at, h.attack ?? 0.003, h.length, h.gain);
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start(h.at, (h.at * 0.37) % 0.9);
  source.stop(h.at + h.length + 0.05);
}

function envelope(p: AudioParam, at: number, attack: number, length: number, gain: number): void {
  p.setValueAtTime(0.0001, at);
  p.exponentialRampToValueAtTime(gain, at + attack);
  p.exponentialRampToValueAtTime(0.0001, at + length);
}

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noiseCache.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, RATE, RATE);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, buffer);
  }
  return buffer;
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Two bars each: a warm, slightly unresolved progression. */
const CHORDS = [
  { root: 38, notes: [62, 65, 69, 76] },
  { root: 34, notes: [62, 65, 70, 74] },
  { root: 41, notes: [60, 65, 69, 76] },
  { root: 36, notes: [60, 64, 67, 74] },
];
const ARP = [0, 2, 1, 3, 2, 1, 3, 0];

/** Each layer writes one section (two bars) of the loop, starting at time 0. */
const LAYERS: Record<LayerName, (ctx: BaseAudioContext, section: number) => void> = {
  pad(ctx, section) {
    for (const n of CHORDS[section]!.notes) {
      const base = { at: 0, attack: 1.4, length: 8 * BEAT + 1.2, filter: 900 };
      tone(ctx, { ...base, type: 'sawtooth', from: hz(n - 12), gain: 0.05, detune: -6 });
      tone(ctx, { ...base, type: 'triangle', from: hz(n - 12), gain: 0.08, detune: 5 });
    }
  },
  bass(ctx, section) {
    const { root } = CHORDS[section]!;
    for (let i = 0; i < 16; i++) {
      const octave = i % 8 === 6 ? 12 : 0;
      const gain = i % 4 === 0 ? 0.34 : 0.2;
      const at = i * BEAT / 2;
      tone(ctx, { type: 'triangle', from: hz(root + octave), at, length: 0.26, gain });
      // The octave above keeps the line audible on phone speakers.
      tone(ctx, { type: 'square', from: hz(root + 12 + octave), at, length: 0.16, gain: gain * 0.16, filter: 700 });
    }
  },
  ticks(ctx) {
    for (let i = 0; i < 32; i++) {
      const gain = i % 4 === 2 ? 0.16 : i % 2 === 0 ? 0.05 : 0.08;
      hiss(ctx, { at: i * BEAT / 4, length: i % 4 === 2 ? 0.08 : 0.035, gain, type: 'highpass', from: 7000 });
    }
  },
  arp(ctx, section) {
    const { notes } = CHORDS[section]!;
    for (let i = 0; i < 32; i++) {
      const octave = Math.floor(i / 8) % 4 === 3 ? 12 : 0;
      const at = i * BEAT / 4;
      const gain = i % 3 === 0 ? 0.13 : 0.08;
      tone(ctx, { type: 'triangle', from: hz(notes[ARP[i % 8]!]! + octave), at, length: 0.22, gain, filter: 3200 });
    }
  },
  kick(ctx) {
    for (let i = 0; i < 8; i++) {
      const at = i * BEAT;
      tone(ctx, { type: 'sine', from: 150, to: 44, at, length: 0.26, gain: 0.55 });
      if (i % 2 === 1) hiss(ctx, { at, length: 0.13, gain: 0.16, type: 'bandpass', from: 1900, q: 0.8 });
    }
  },
};

const EFFECTS: Record<EffectName, { length: number; build: (ctx: BaseAudioContext) => void }> = {
  nearMiss: {
    length: 0.35,
    build: (ctx) => {
      hiss(ctx, { at: 0, length: 0.3, gain: 0.7, type: 'bandpass', from: 2600, to: 500, q: 1.4, attack: 0.03 });
      tone(ctx, { type: 'sine', from: 660, to: 880, at: 0.02, length: 0.16, gain: 0.22 });
    },
  },
  reward: {
    length: 0.6,
    build: (ctx) => [74, 81, 86].forEach((n, i) => tone(ctx, { type: 'triangle', from: hz(n), at: i * 0.06, length: 0.4, gain: 0.3 })),
  },
  hallucination: {
    length: 1,
    build: (ctx) => [62, 69, 73, 80].forEach((n, i) => {
      tone(ctx, { type: 'sine', from: hz(n), to: hz(n + 12), at: i * 0.05, attack: 0.06, length: 0.8, gain: 0.22, detune: i * 14 });
    }),
  },
  gate: {
    length: 0.7,
    build: (ctx) => {
      tone(ctx, { type: 'triangle', from: hz(57), at: 0, length: 0.6, gain: 0.35 });
      tone(ctx, { type: 'triangle', from: hz(64), at: 0.1, length: 0.55, gain: 0.3 });
    },
  },
  focusOn: { length: 0.9, build: (ctx) => tone(ctx, { type: 'sine', from: 700, to: 140, at: 0, length: 0.8, gain: 0.5 }) },
  focusOff: { length: 0.5, build: (ctx) => tone(ctx, { type: 'sine', from: 200, to: 640, at: 0, length: 0.4, gain: 0.3 }) },
  crash: {
    length: 1.1,
    build: (ctx) => {
      hiss(ctx, { at: 0, length: 0.5, gain: 0.8, type: 'lowpass', from: 5000, to: 160 });
      tone(ctx, { type: 'sawtooth', from: 220, to: 36, at: 0, length: 0.9, gain: 0.4, filter: 900 });
    },
  },
  event: {
    length: 0.9,
    build: (ctx) => [57, 64, 57].forEach((n, i) => tone(ctx, { type: 'triangle', from: hz(n), at: i * 0.17, length: 0.32, gain: 0.32 })),
  },
  remark: {
    length: 0.4,
    build: (ctx) => [69, 68].forEach((n, i) => tone(ctx, { type: 'square', from: hz(n), at: i * 0.09, length: 0.12, gain: 0.12, filter: 1800 })),
  },
};

async function render(length: number, build: (ctx: BaseAudioContext) => void): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(1, Math.ceil(length * RATE), RATE);
  build(ctx);
  return ctx.startRendering();
}

/** Gives the game a frame between two pieces of work. */
const breathe = () => new Promise((resolve) => setTimeout(resolve, 40));

/**
 * Renders section by section so the main thread never stalls for long. Every section is
 * longer than two bars; what rings on is added to the next one and, at the end, to the
 * beginning, so the loop has no seam.
 */
export async function renderLayer(name: LayerName): Promise<AudioBuffer> {
  const frames = Math.round(LOOP * RATE);
  const loop = new AudioBuffer({ numberOfChannels: 1, length: frames, sampleRate: RATE });
  const out = loop.getChannelData(0);
  for (let section = 0; section < CHORDS.length; section++) {
    const part = await render(LOOP / CHORDS.length + TAIL, (c) => LAYERS[name](c, section));
    const data = part.getChannelData(0);
    const from = Math.round((frames * section) / CHORDS.length);
    for (let i = 0; i < data.length; i++) {
      const at = (from + i) % frames;
      out[at] = out[at]! + data[i]!;
    }
    await breathe();
  }
  return loop;
}

export function renderEffect(name: EffectName): Promise<AudioBuffer> {
  return render(EFFECTS[name].length, EFFECTS[name].build);
}

export const LAYER_NAMES = Object.keys(LAYERS) as LayerName[];
export const EFFECT_NAMES = Object.keys(EFFECTS) as EffectName[];
