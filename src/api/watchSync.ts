// Sends what the watch recorded to the Valeo Business server.
//
// Uploads take the app's own HealthSample objects unchanged, and are safe to
// repeat: the server keys each sample by type, start time and stage. That is why
// every sync can re-send whole days, and a failed upload can simply be retried.

import { startOfLocalDay } from '../devices/providers/QcWirelessProvider';
import type { QcWirelessProvider } from '../devices/providers/QcWirelessProvider';
import type { HealthSample, WearableDevice } from '../devices';
import { withWatch } from '../devices/watchLock';
import { deviceLog } from '../devices/log';
import { api, ensureSession, errorCode, hasSession } from './client';
import { emit } from './events';
import type { LiveRequest, WatchTotals } from './valeoBusinessApi';

const MAX_PER_REQUEST = 5000;
const HOUR = 3600_000;

const log = (msg: string, data?: unknown) => deviceLog('Valeo API', msg, data);

export function chunk<T>(items: T[], size = MAX_PER_REQUEST): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out.length ? out : [[]];
}

/** Uploads in requests of at most 5,000 samples. Connects the watch on the server if needed. */
export async function uploadSamples(
  samples: HealthSample[],
  extra: {
    totals?: WatchTotals;
    battery?: number;
    device?: { id: string; name: string } | null;
  },
): Promise<number> {
  const send = async () => {
    let stored = 0;
    for (const part of chunk(samples)) {
      const res = await api.uploadSamples({
        samples: part,
        totals: extra.totals,
        battery: extra.battery,
      });
      stored += res.stored;
      if (res.problems.length) log('upload problems', res.problems);
    }
    return stored;
  };
  let stored: number;
  try {
    stored = await send();
  } catch (e) {
    // The server forgot the watch (new session, or the database was reset).
    if (errorCode(e) !== 'NOT_CONNECTED' || !extra.device) throw e;
    await api.connectWatch({
      deviceId: extra.device.id,
      name: extra.device.name,
      battery: extra.battery,
    });
    stored = await send();
  }
  log(`uploaded ${stored} samples`);
  emit('uploaded', undefined);
  return stored;
}

// ---------------------------------------------------------------- backfill

export type BackfillState =
  | { phase: 'idle' }
  | { phase: 'reading'; step: string }
  | { phase: 'uploading' }
  | { phase: 'done'; stored: number }
  | { phase: 'failed'; message: string };

let backfillState: BackfillState = { phase: 'idle' };
let backfillRun: Promise<void> | null = null;
const backfillListeners = new Set<(s: BackfillState) => void>();

function setBackfill(s: BackfillState) {
  backfillState = s;
  backfillListeners.forEach(l => l(s));
}

export function getBackfillState() {
  return backfillState;
}

export function onBackfillChange(l: (s: BackfillState) => void): () => void {
  backfillListeners.add(l);
  return () => {
    backfillListeners.delete(l);
  };
}

/** Resolves when a running backfill ends (at once when none is running). */
export function waitForBackfill(): Promise<void> {
  return backfillRun ?? Promise.resolve();
}

/**
 * After pairing: tells the server about the watch, then uploads its history.
 * The watch keeps 7 days of steps, sleep, SpO2 and stress, but only 3 days of
 * heart rate. Reading it all takes 30-60 seconds over Bluetooth.
 */
export function linkWatch(
  provider: QcWirelessProvider,
  device: WearableDevice,
): Promise<void> {
  backfillRun = (async () => {
    try {
      await ensureSession();
      await api.connectWatch({
        deviceId: device.id,
        name: device.name,
        battery: device.batteryLevel,
      });
      const { samples, totals, battery } = await withWatch(async () => {
        const now = new Date();
        const from = (days: number) => startOfLocalDay(days - 1, now);
        const read = async (
          step: string,
          fn: () => Promise<HealthSample[]>,
        ) => {
          setBackfill({ phase: 'reading', step });
          return fn();
        };
        const out: HealthSample[] = [];
        // One metric at a time: the watch answers commands serially.
        out.push(
          ...(await read('steps', () =>
            provider.getSamples('steps', from(7), now),
          )),
        );
        out.push(
          ...(await read('sleep', () =>
            provider.getSamples(
              'sleep',
              new Date(from(7).getTime() - 6 * HOUR),
              now,
            ),
          )),
        );
        out.push(
          ...(await read('stress', () =>
            provider.getSamples('stress', from(7), now),
          )),
        );
        out.push(
          ...(await read('blood oxygen', () =>
            provider.getSamples('spo2', from(7), now),
          )),
        );
        out.push(
          ...(await read('heart rate', () =>
            provider.getSamples('heartRate', from(3), now),
          )),
        );
        return {
          samples: out,
          totals: await provider.todayTotals().catch(() => undefined),
          battery: await provider.battery().catch(() => undefined),
        };
      });
      setBackfill({ phase: 'uploading' });
      const stored = await uploadSamples(samples, { totals, battery, device });
      setBackfill({ phase: 'done', stored });
    } catch (e) {
      log('backfill failed', e);
      setBackfill({ phase: 'failed', message: (e as Error).message });
    } finally {
      backfillRun = null;
    }
  })();
  return backfillRun;
}

// ---------------------------------------------------------------- live

/**
 * Sends a live reading (heart rate, the step total) and broadcasts the new
 * scores and insight. Does nothing without a session; never throws.
 */
export async function sendLive(req: LiveRequest): Promise<void> {
  if (!hasSession()) return;
  try {
    const res = await api.sendLive({ at: new Date().toISOString(), ...req });
    emit('live', res);
  } catch (e) {
    log(`live reading not sent: ${(e as Error).message}`, req);
  }
}
