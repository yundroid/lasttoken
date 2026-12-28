/**
 * Every feel-related number lives here. Units: metres (world units), seconds, degrees.
 * The debug panel (?debug=1) mutates `tuning` live; simulation values are
 * snapshotted at the start of each run so a run stays deterministic.
 */
export interface SimTuning {
  stepHz: number;
  player: {
    radius: number;
    /** Max lateral speed = lateralBase + lateralPerSpeed * forward speed. */
    lateralBase: number;
    lateralPerSpeed: number;
    /** Time constant of lateral velocity following the steering input. */
    lateralResponse: number;
  };
  speed: { start: number; max: number; rampDistance: number };
  difficulty: { rampDistance: number };
  path: {
    /** One endless safe path wanders inside each lateral band of this width. */
    bandWidth: number;
    /** Share of the max lateral speed the path may demand. Rule: never above 0.6. */
    maxLateralShare: number;
    segmentTimeMin: number;
    segmentTimeMax: number;
    holdChance: number;
    halfWidthEasy: number;
    halfWidthHard: number;
  };
  blocks: {
    viewDistance: number;
    keepBehind: number;
    clearStart: number;
    slotWidth: number;
    /** Free space always left between two neighbours of the same row. */
    minGap: number;
    minWidth: number;
    minDepth: number;
    maxDepth: number;
    minHeight: number;
    maxHeight: number;
    rowTimeEasy: number;
    rowTimeHard: number;
    rowJitter: number;
    densityEasy: number;
    densityHard: number;
    wideChance: number;
  };
  score: {
    perMetre: number;
    nearMiss: number;
    nearMissDistance: number;
    comboWindow: number;
    comboMax: number;
    /** Points for passing a marked narrow gap. */
    narrowGap: number;
    hallucination: number;
  };
  /** Fake blocks. From `certainFrom` to `certainTo` every block is fake (tutorial). */
  hallucination: { from: number; chance: number; dreamChance: number; certainFrom: number; certainTo: number };
  /** Prediction gates. Times are in seconds at the local speed. */
  fork: {
    first: number;
    pause: number;
    duration: number;
    /** Free stretch before a gate, long enough to change lanes. */
    runUp: number;
    clearAfter: number;
    safe: { safety: number; factor: number };
    risks: { safety: number; factor: number }[];
    /** Factors for a lane that would be 0% / 100% safe; real lanes lie in between. */
    densityRisky: number;
    densitySafe: number;
    widthRisky: number;
    widthSafe: number;
  };
  /** World layers follow each other along the way and repeat. `start` is the first one's index. */
  layers: { start: number; first: number; length: number };
  /** Times in seconds at the local speed. */
  events: {
    first: number;
    afterFork: number;
    duration: number;
    warning: number;
    ramp: number;
    overheatSpeed: number;
    overheatScore: number;
    /** Retraining: how far blocks slide at most. */
    drift: number;
  };
  /** Forgiven crashes: the player passes through everything for `ghost` seconds. */
  rescue: { count: number; ghost: number };
  focus: { startEnergy: number; perNearMiss: number; duration: number; timeScale: number; easeIn: number; easeOut: number };
  /** The learning network. Rule: density changes by at most 35%, never in the first 15 s. */
  adapt: {
    /** 0 switches every reaction off, 1 = full effect. */
    strength: number;
    warmup: number;
    /** Weight of the newest decision in the running averages. */
    learnRate: number;
    confidentAfter: number;
    /** Remembered habits from earlier runs count as this many samples. */
    carrySamples: number;
    deadBand: number;
    gapWeight: number;
    lookTime: number;
    moveThreshold: number;
    dodgeCooldown: number;
    wideRatio: number;
    /** Length of a stretch of world that shares one reaction, and how far beyond view it is fixed. */
    stretch: number;
    lead: number;
    maxDensityShift: number;
    /** How much more often the safe path turns away from the favourite side. */
    pathShift: number;
    /** Share of eligible gaps turned into marked narrow ones for a pure "wide gap" player. */
    narrowChance: number;
    noveltyBelow: number;
    noveltyBonus: number;
    solvedAt: number;
    /** Predictability that must have been reached before breaking the habit is worth a remark. */
    lostFrom: number;
    lostAt: number;
    insightPause: number;
    analysisDodges: number;
    analysisShare: number;
    lateBelow: number;
  };
}

export const tuning = {
  sim: {
    stepHz: 120,
    player: { radius: 0.18, lateralBase: 10, lateralPerSpeed: 0.28, lateralResponse: 0.07 },
    speed: { start: 24, max: 72, rampDistance: 2600 },
    difficulty: { rampDistance: 2200 },
    path: {
      bandWidth: 48,
      maxLateralShare: 0.6,
      segmentTimeMin: 0.7,
      segmentTimeMax: 1.5,
      holdChance: 0.18,
      halfWidthEasy: 3.6,
      halfWidthHard: 1.5,
    },
    blocks: {
      viewDistance: 190,
      keepBehind: 12,
      clearStart: 60,
      slotWidth: 6,
      minGap: 1.6,
      minWidth: 1.2,
      minDepth: 1.4,
      maxDepth: 4,
      minHeight: 4,
      maxHeight: 15,
      rowTimeEasy: 0.62,
      rowTimeHard: 0.36,
      rowJitter: 0.15,
      densityEasy: 0.38,
      densityHard: 0.72,
      wideChance: 0.16,
    },
    score: { perMetre: 1, nearMiss: 25, nearMissDistance: 0.6, comboWindow: 2, comboMax: 8, narrowGap: 60, hallucination: 150 },
    hallucination: { from: 350, chance: 0.07, dreamChance: 0.18, certainFrom: -1, certainTo: -1 },
    fork: {
      first: 700,
      pause: 20,
      duration: 7,
      runUp: 1.9,
      clearAfter: 8,
      safe: { safety: 0.8, factor: 1 },
      risks: [{ safety: 0.2, factor: 5 }, { safety: 0.4, factor: 3 }],
      densityRisky: 1.6,
      densitySafe: 0.4,
      widthRisky: 0.65,
      widthSafe: 1.3,
    },
    layers: { start: 0, first: 900, length: 1600 },
    events: { first: 370, afterFork: 5, duration: 7.6, warning: 2, ramp: 0.8, overheatSpeed: 1.22, overheatScore: 2, drift: 5 },
    rescue: { count: 0, ghost: 1.4 },
    focus: { startEnergy: 0, perNearMiss: 0.2, duration: 2.5, timeScale: 0.45, easeIn: 0.2, easeOut: 0.35 },
    adapt: {
      strength: 1,
      warmup: 15,
      learnRate: 0.24,
      confidentAfter: 6,
      carrySamples: 4,
      deadBand: 0.2,
      gapWeight: 0.5,
      lookTime: 1.4,
      moveThreshold: 0.35,
      dodgeCooldown: 0.35,
      wideRatio: 1.25,
      stretch: 16,
      lead: 24,
      maxDensityShift: 0.35,
      pathShift: 0.35,
      narrowChance: 0.6,
      noveltyBelow: 0.5,
      noveltyBonus: 0.5,
      solvedAt: 0.55,
      lostFrom: 0.7,
      lostAt: 0.35,
      insightPause: 9,
      analysisDodges: 5,
      analysisShare: 0.65,
      lateBelow: 0.35,
    },
  } satisfies SimTuning as SimTuning,

  tilt: {
    deadZone: 1.5,
    fullTilt: 25,
    exponent: 1.3,
    smoothing: 0.06,
    /**
     * 1 = angle against the horizon, 0 = pure steering-wheel angle.
     * In between keeps a reclined phone responsive without a singularity when flat.
     */
    recline: 0.5,
    /** Gravity share needed before the landscape side is (re)decided. */
    sideThreshold: 0.35,
  },
  /** Lengths of the lesson's parts in seconds: 20 in total. */
  tutorial: { steer: 6, dodge: 5, fake: 4.5, focus: 4.5, hold: 0.3, speed: 20, density: 0.3, hitPause: 1.5 },
  doubleTap: { time: 0.3, distance: 70 },
  haptics: { nearMiss: 18, reward: 30, focus: 40, crash: 120 },
  audio: {
    music: 0.5,
    effects: 0.8,
    /** Share of the speed range at which each music layer starts to fade in. */
    layers: { pad: -1, bass: -0.05, ticks: 0.1, arp: 0.25, kick: 0.42 },
    layerFade: 0.12,
    focusRate: 0.75,
    focusFilter: 900,
    openFilter: 16000,
  },
  digital: { attack: 0.09, release: 0.06 },

  camera: {
    eyeHeight: 1.25,
    fov: 60,
    fovSpeedGain: 9,
    maxHorizontalFov: 112,
    roll: 20,
    yaw: 7,
    smoothing: 0.07,
    /** Scale applied to roll, yaw, shake and FOV gain with "reduce motion". */
    reducedScale: 0.15,
  },
  /** Input locks: time after a crash before a tap restarts. Touch players are still pressing. */
  crash: { effectTime: 0.45, shake: 0.35, pullBack: 1.6, inputLock: 0.3, inputLockTouch: 0.6 },
  /** A gap between frames longer than interruptGap means the app was in the background. */
  flow: { resumeCountdown: 3, maxFrame: 0.1, interruptGap: 1, popupTime: 0.7, insightTime: 2, eventTime: 2.6 },
  worldLook: {
    /** The next layer's light fades in over this many metres before its border. */
    blend: 120,
    /** Context loss: view shrinks to this share, but never below this many seconds ahead. */
    lostView: 0.5,
    lostSeconds: 1.8,
    /** Retraining: blocks have settled this many seconds before the player arrives. */
    settleSeconds: 1.4,
    settleLength: 60,
  },
  quality: { maxPixelRatio: 2, minScale: 0.5, stepDown: 0.85, targetFps: 52, sampleTime: 1.5 },
  /** Seconds a tilt player may run without sensor data before touch takes over. */
  sensorTimeout: 1,
};

export type Tuning = typeof tuning;
