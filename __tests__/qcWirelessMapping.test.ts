import {
  dayOffsets,
  mapHeartRate,
  mapSleep,
  mapSpO2,
  mapSteps,
  mapStress,
  startOfLocalDay,
} from '../src/devices/providers/QcWirelessProvider';

const NOW = new Date(2026, 11, 15, 14, 30); // 15 Dec 2026, 14:30 local
const today = startOfLocalDay(0, NOW);

describe('QC Wireless mapping', () => {
  test('heart rate: slot i is minute i*5 from local midnight; utcTime ignored', () => {
    const utc = today.getTime() / 1000 + 23 * 3600; // request time, as the watch sends it
    const out = mapHeartRate(
      { utcTime: utc, intervalMinutes: 5, values: [0, 62, 0, 255, 71] },
      today,
    );
    expect(out.map(s => s.value)).toEqual([62, 71]); // 255 is out of range
    expect(new Date(out[0].start).getTime() - today.getTime()).toBe(5 * 60_000);
    expect(new Date(out[1].start).getTime() - today.getTime()).toBe(
      20 * 60_000,
    );
    expect(out[0]).toMatchObject({
      type: 'heartRate',
      unit: 'bpm',
      source: 'qc-wireless',
    });
  });

  test('steps: timeIndex is a 15-minute slot from local midnight', () => {
    const slot = {
      year: 26,
      month: 12,
      day: 15,
      timeIndex: 33,
      walkSteps: 420,
      runSteps: 0,
      calorie: 12,
      distance: 300,
    };
    const [s] = mapSteps(
      [slot, { ...slot, timeIndex: 34, walkSteps: 0 }],
      today,
    );
    expect(s.value).toBe(420);
    expect(new Date(s.start).getHours()).toBe(8);
    expect(new Date(s.start).getMinutes()).toBe(15);
  });

  test('sleep: stage codes differ between old and new protocol', () => {
    const t0 = today.getTime() / 1000 - 3 * 3600; // 21:00 yesterday
    const segments = [
      { start: t0, end: t0 + 1800, type: 1 },
      { start: t0 + 1800, end: t0 + 5400, type: 2 },
      { start: t0 + 5400, end: t0 + 5700, type: 3 },
    ];
    const day = { found: true, sleepTime: t0, wakeTime: t0 + 5700, segments };

    const old = mapSleep({ ...day, newProtocol: false });
    expect(old.map(s => [s.stage, s.value])).toEqual([
      ['deep', 30],
      ['light', 60],
      ['awake', 5],
    ]);

    // New protocol: 2 light, 3 deep; code 1 is not a stage and is dropped.
    const neu = mapSleep({ ...day, newProtocol: true });
    expect(neu.map(s => s.stage)).toEqual(['light', 'deep']);
    expect(mapSleep({ ...day, found: false, newProtocol: false })).toEqual([]);
  });

  test('stress: raw values are x10, half-hour slots', () => {
    const out = mapStress(
      { intervalMinutes: 30, values: [0, 455, 0, 320] },
      today,
    );
    expect(out.map(s => s.value)).toEqual([45.5, 32]);
    expect(new Date(out[1].start).getHours()).toBe(1);
    expect(new Date(out[1].start).getMinutes()).toBe(30);
  });

  test('spo2: hourly minimum, falls back to max, drops implausible values', () => {
    const unix = today.getTime() / 1000;
    const out = mapSpO2([
      {
        date: '2026-12-15',
        unixTime: unix,
        min: [96, 0, 40],
        max: [99, 97, 98],
      },
    ]);
    // hour 0: min 96; hour 1: no min, max 97; hour 2: min 40 is implausible.
    expect(out.map(s => s.value)).toEqual([96, 97]);
    expect(new Date(out[1].start).getHours()).toBe(1);
  });

  test('dayOffsets: covers the range, newest first, capped by history', () => {
    const twoDaysAgo = new Date(NOW.getTime() - 2 * 86_400_000);
    expect(dayOffsets(twoDaysAgo, NOW, 7, NOW)).toEqual([0, 1, 2]);
    const tenDaysAgo = new Date(NOW.getTime() - 10 * 86_400_000);
    expect(dayOffsets(tenDaysAgo, NOW, 3, NOW)).toEqual([0, 1, 2]);
  });
});
