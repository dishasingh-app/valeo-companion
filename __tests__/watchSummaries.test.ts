import type { HealthSample, SleepStage } from '../src/devices';
import {
  formatDuration,
  summarizeHeart,
  summarizeSleep,
  summarizeSpO2,
  summarizeSteps,
} from '../src/features/watch/summarize';

const day = new Date(2026, 11, 15);
const at = (h: number, m = 0, d = day) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);

function sample(
  type: HealthSample['type'],
  value: number,
  start: Date,
  minutes: number,
  stage?: SleepStage,
): HealthSample {
  return {
    type,
    value,
    unit: '',
    start: start.toISOString(),
    end: new Date(start.getTime() + minutes * 60_000).toISOString(),
    source: 'test',
    stage,
  };
}

test('steps: total and hourly buckets, ignores other days', () => {
  const out = summarizeSteps(
    [
      sample('steps', 300, at(8), 15),
      sample('steps', 200, at(8, 15), 15),
      sample('steps', 1000, at(17, 45), 15),
      sample('steps', 999, at(23, 0, new Date(2026, 11, 14)), 15),
    ],
    day,
  );
  expect(out.total).toBe(1500);
  expect(out.hourly[8]).toBe(500);
  expect(out.hourly[17]).toBe(1000);
});

test('heart: latest is the newest sample, with min/max/avg', () => {
  const out = summarizeHeart([
    sample('heartRate', 70, at(10), 5),
    sample('heartRate', 58, at(3), 5),
    sample('heartRate', 90, at(12), 5),
  ])!;
  expect(out.latest!.bpm).toBe(90);
  expect(out.min).toBe(58);
  expect(out.max).toBe(90);
  expect(out.avg).toBe(73);
  expect(out.series).toEqual([58, 70, 90]);
  expect(summarizeHeart([])).toBeNull();
});

test('sleep: only the most recent night, stage minutes, bar segments', () => {
  const prev = new Date(2026, 11, 14);
  const out = summarizeSleep([
    // an afternoon nap long before: separate block, ignored
    sample('sleep', 30, at(14, 0, prev), 30, 'light'),
    sample('sleep', 60, at(23, 0, prev), 60, 'light'),
    sample('sleep', 90, at(0), 90, 'deep'),
    sample('sleep', 10, at(1, 30), 10, 'awake'),
    sample('sleep', 200, at(1, 40), 200, 'light'),
  ])!;
  expect(out.start).toEqual(at(23, 0, prev));
  expect(out.end).toEqual(at(5));
  expect(out.asleepMin).toBe(350);
  expect(out.stages).toEqual({ deep: 90, light: 260, rem: 0, awake: 10 });
  expect(out.segments[0].startPct).toBe(0);
  expect(out.segments.reduce((a, s) => a + s.widthPct, 0)).toBeCloseTo(100);
});

test('spo2: newest reading and range', () => {
  const out = summarizeSpO2([
    sample('spo2', 97, at(1), 60),
    sample('spo2', 95, at(2), 60),
  ])!;
  expect(out.latest!.value).toBe(95);
  expect([out.min, out.max]).toEqual([95, 97]);
});

test('formatDuration', () => {
  expect(formatDuration(350)).toBe('5 h 50 m');
  expect(formatDuration(42)).toBe('42 m');
});
