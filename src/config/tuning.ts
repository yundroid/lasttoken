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
  };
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
    score: { perMetre: 1, nearMiss: 25, nearMissDistance: 0.6, comboWindow: 2, comboMax: 8, narrowGap: 60 },
    adapt: {
      strength: 1,
      warmup: 15,
      learnRate: 0.15,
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
  flow: { resumeCountdown: 3, maxFrame: 0.1, interruptGap: 1, popupTime: 0.7, insightTime: 2 },
  quality: { maxPixelRatio: 2, minScale: 0.5, stepDown: 0.85, targetFps: 52, sampleTime: 1.5 },
  /** Seconds a tilt player may run without sensor data before touch takes over. */
  sensorTimeout: 1,
};

export type Tuning = typeof tuning;
