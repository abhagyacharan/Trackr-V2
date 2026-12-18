// M7 insights DTOs (spec m7-insights "Frozen contracts"). Fields may be added; never renamed.
// Pure types: the logic is in ready.ts, stall.ts and sleep-lift.ts.

/** One date of `health_day` as the insights read it. A night belongs to the date it ends. */
export type HealthPoint = {
  /** Floating date, YYYY-MM-DD. */
  date: string;
  /** Minutes asleep in the night that ended on `date`. */
  sleepMin: number | null;
  hrvMs: number | null;
  restingHr: number | null;
};

export type Side = 'better' | 'normal' | 'worse';
export type ReadyKey = 'sleep' | 'hrv' | 'rhr';
export type ReadyMetric = {
  key: ReadyKey;
  /** sleep: minutes asleep last night; hrv: ms; rhr: bpm. */
  today: number | null;
  /** Median of the previous 30 days (today excluded); null under 14 values. */
  normal: number | null;
  /** normal ± band (sleep 45 min, hrv 10 %, rhr 3 bpm). */
  band: [number, number] | null;
  /** Null when today or normal is missing; rhr higher = worse. */
  side: Side | null;
  /** The 14 days ending today, oldest first. */
  strip: { date: string; value: number | null }[];
};
export type ReadyDto =
  /** Fewer than 14 nights with any value in the previous 30. */
  | { state: 'history'; nights: number; need: 14 }
  /**
   * None of the granted metrics has a value for today yet. `keys`: the granted metrics it waits
   * for (added after the frozen contract; absent in copies cached before it: read as sleep).
   */
  | { state: 'waiting'; keys?: ReadyKey[] }
  /**
   * `metrics`: one per granted metric, in the order sleep, hrv, rhr: three with both grants,
   * one (sleep) with the sleep grant only, two (hrv, rhr) with the heart grant only.
   */
  | { state: 'ready'; word: 'well' | 'normal' | 'below'; metrics: ReadyMetric[]; basedOn: number };
// word: worse > better → 'below'; better > 0 and worse = 0 → 'well'; else 'normal'.

export type StallKey = 'sleep' | 'sessions' | 'reps' | 'rhr' | 'hrv' | 'steps';
/** Per week for sessions; averages otherwise. */
export type StallRow = { key: StallKey; before: number; now: number };
export type StallDto = {
  lastPr: { date: string; value: number } | null;
  /** The last 21 days, today included. */
  window: { from: string; to: string };
  /** The 21 days before. */
  prev: { from: string; to: string };
  /** Only rows past their threshold (sessions ±0.5/wk, reps ±2, sleep ±20 min, rhr ±3, hrv ±10 %, steps ±15 %). */
  changed: StallRow[];
  /** Checked and within threshold. */
  same: StallKey[];
  /** False: sleep, rhr, hrv, steps were not checked. */
  fitbit: boolean;
  basedOn: { days: number; liftDays: number; nights: number };
};
export type SleepLiftDto =
  | { state: 'need'; have: number; need: 12 }
  | {
      state: 'shown';
      splitMin: number;
      longer: { pct: number; days: number };
      shorter: { pct: number; days: number };
      clear: boolean;
      basedOn: number;
    };
// pct: mean of (day best e1RM / median of the lift's previous 5 training days − 1) × 100, one
// decimal; clear when |longer − shorter| ≥ 2.
export type LiftInsightsDto = { stall: StallDto | null; sleep: SleepLiftDto | null };
