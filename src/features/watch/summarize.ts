// Turns HealthSample lists (from any provider) into what the Today screen shows.
// Pure functions: unit tested in __tests__/watchSummaries.test.ts.

import type { HealthSample, SleepStage } from '../../devices';

const MIN = 60_000;
const t = (iso: string) => Date.parse(iso);

export interface StepsSummary {
  total: number;
  hourly: number[]; // 24 buckets, local hours
}

export interface HeartSummary {
  latest: { bpm: number; at: Date } | null;
  min: number;
  max: number;
  avg: number;
  series: number[]; // chronological bpm values
}

export interface SleepSummary {
  start: Date;
  end: Date;
  asleepMin: number; // deep + light + rem
  stages: Record<SleepStage, number>; // minutes
  segments: { stage: SleepStage; startPct: number; widthPct: number }[];
}

export interface SpO2Summary {
  latest: { value: number; at: Date } | null;
  min: number;
  max: number;
  series: number[];
}

export function summarizeSteps(
  samples: HealthSample[],
  dayStart: Date,
): StepsSummary {
  const hourly = new Array<number>(24).fill(0);
  const from = dayStart.getTime();
  const to = from + 24 * 60 * MIN;
  let total = 0;
  for (const s of samples) {
    const start = t(s.start);
    if (s.type !== 'steps' || start < from || start >= to) continue;
    hourly[new Date(start).getHours()] += s.value;
    total += s.value;
  }
  return { total, hourly };
}

export function summarizeHeart(samples: HealthSample[]): HeartSummary | null {
  const hr = samples
    .filter(s => s.type === 'heartRate')
    .sort((a, b) => t(a.start) - t(b.start));
  if (!hr.length) return null;
  const values = hr.map(s => s.value);
  const last = hr[hr.length - 1];
  return {
    latest: { bpm: last.value, at: new Date(last.start) },
    min: Math.min(...values),
    max: Math.max(...values),
    avg: Math.round(values.reduce((a, b) => a + b, 0) / values.length),
    series: values,
  };
}

/**
 * The most recent night: segments chained with gaps under 2 h, ending with
 * the latest segment. Older nights in the window are ignored.
 */
export function summarizeSleep(samples: HealthSample[]): SleepSummary | null {
  const segs = samples
    .filter(s => s.type === 'sleep' && s.stage)
    .sort((a, b) => t(a.start) - t(b.start));
  if (!segs.length) return null;

  let first = segs.length - 1;
  while (
    first > 0 &&
    t(segs[first].start) - t(segs[first - 1].end) < 120 * MIN
  ) {
    first--;
  }
  const night = segs.slice(first);
  const start = t(night[0].start);
  const end = Math.max(...night.map(s => t(s.end)));
  const span = Math.max(end - start, 1);

  const stages: Record<SleepStage, number> = {
    deep: 0,
    light: 0,
    rem: 0,
    awake: 0,
  };
  for (const s of night) stages[s.stage!] += s.value;

  return {
    start: new Date(start),
    end: new Date(end),
    asleepMin: stages.deep + stages.light + stages.rem,
    stages,
    segments: night.map(s => ({
      stage: s.stage!,
      startPct: ((t(s.start) - start) / span) * 100,
      widthPct: ((t(s.end) - t(s.start)) / span) * 100,
    })),
  };
}

export function summarizeSpO2(samples: HealthSample[]): SpO2Summary | null {
  const ox = samples
    .filter(s => s.type === 'spo2')
    .sort((a, b) => t(a.start) - t(b.start));
  if (!ox.length) return null;
  const values = ox.map(s => s.value);
  const last = ox[ox.length - 1];
  return {
    latest: { value: last.value, at: new Date(last.start) },
    min: Math.min(...values),
    max: Math.max(...values),
    series: values,
  };
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h ? `${h} h ${m} m` : `${m} m`;
}

export function formatClock(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes(),
  ).padStart(2, '0')}`;
}
