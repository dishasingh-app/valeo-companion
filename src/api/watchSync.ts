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
// Before reading days of history, one quick command proves the watch answers.
const ALIVE_CHECK_MS = 10_000;
// After this long, the remaining metrics are skipped and what was read is sent.
const BACKFILL_BUDGET_MS = 120_000;

export class WatchNotRespondingError extends Error {
  constructor() {
    super(
      "Your watch isn't responding. Charge it, keep it close to the phone, then try again",
    );
  }
}

function within<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new WatchNotRespondingError()), ms);
    p.then(
      v => {
        clearTimeout(timer);
        resolve(v);
      },
      e => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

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
  | { phase: 'failed'; message: string }
  /** No watch is connected to the phone, so there is nothing to read. */
  | { phase: 'noWatch' };

let backfillState: BackfillState = { phase: 'idle' };
let backfillRun: Promise<BackfillState> | null = null;
// The session the last successful backfill uploaded to. A new session (sign
// out, or the server forgot the token) needs the history again.
let backfilledFor: string | null = null;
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
  return backfillRun ? backfillRun.then(() => {}) : Promise.resolve();
}

/** The watch the phone is connected to (paired now, or reconnected at launch). */
export function connectedWatch(
  provider: QcWirelessProvider | undefined,
): WearableDevice | null {
  if (!provider?.isConnected()) return null;
  const saved = provider.savedDevice();
  return saved
    ? { id: saved.id, name: saved.name, providerId: provider.id }
    : null;
}

/**
 * Makes sure the server has the connected watch's history for this session,
 * whatever way the watch got connected. The native side reconnects a saved
 * watch at launch, and a connected watch doesn't show up in a scan, so the
 * pairing sheet alone can't be relied on. Waits up to waitMs for the watch to
 * reconnect.
 */
export async function ensureWatchHistory(
  provider: QcWirelessProvider | undefined,
  waitMs = 0,
): Promise<BackfillState> {
  if (backfillRun) return backfillRun;
  const token = await ensureSession();
  if (backfillState.phase === 'done' && backfilledFor === token) {
    return backfillState;
  }
  let device = connectedWatch(provider);
  const until = Date.now() + waitMs;
  while (!device && Date.now() < until) {
    await new Promise(r => setTimeout(r, 1000));
    device = connectedWatch(provider);
  }
  if (!provider || !device) {
    setBackfill({ phase: 'noWatch' });
    return backfillState;
  }
  return linkWatch(provider, device);
}

/**
 * Tells the server about the watch, then uploads its history. The watch keeps
 * 7 days of steps, sleep, SpO2 and stress, but only 3 days of heart rate.
 * Reading it all takes 30-60 seconds over Bluetooth. A run already going is
 * shared, not started twice.
 */
export function linkWatch(
  provider: QcWirelessProvider,
  device: WearableDevice,
): Promise<BackfillState> {
  if (backfillRun) return backfillRun;
  backfillRun = (async (): Promise<BackfillState> => {
    try {
      const token = await ensureSession();
      await api.connectWatch({
        deviceId: device.id,
        name: device.name,
        battery: device.batteryLevel,
      });
      const failed: string[] = [];
      const { samples, totals, battery } = await withWatch(async () => {
        setBackfill({ phase: 'reading', step: 'checking the watch' });
        // A watch with a flat battery, or held by another app, accepts no
        // commands: every day would time out, one by one, for minutes.
        const level = await within(provider.battery(), ALIVE_CHECK_MS).catch(
          () => {
            throw new WatchNotRespondingError();
          },
        );
        const started = Date.now();
        const now = new Date();
        const from = (days: number) => startOfLocalDay(days - 1, now);
        const out: HealthSample[] = [];
        // One metric at a time: the watch answers commands serially. A metric
        // that fails is skipped, so one bad read doesn't lose the rest.
        const read = async (
          step: string,
          fn: () => Promise<HealthSample[]>,
        ) => {
          if (Date.now() - started > BACKFILL_BUDGET_MS) {
            log(`backfill: out of time, skipping ${step}`);
            failed.push(step);
            return;
          }
          setBackfill({ phase: 'reading', step });
          try {
            out.push(...(await fn()));
          } catch (e) {
            log(`backfill: ${step} failed`, e);
            failed.push(step);
          }
        };
        await read('steps', () => provider.getSamples('steps', from(7), now));
        await read('sleep', () =>
          provider.getSamples(
            'sleep',
            new Date(from(7).getTime() - 6 * HOUR),
            now,
          ),
        );
        await read('stress', () => provider.getSamples('stress', from(7), now));
        await read('blood oxygen', () =>
          provider.getSamples('spo2', from(7), now),
        );
        await read('heart rate', () =>
          provider.getSamples('heartRate', from(3), now),
        );
        return {
          samples: out,
          totals: await provider.todayTotals().catch(() => undefined),
          battery: level,
        };
      });
      if (!samples.length) {
        throw new Error(
          failed.length
            ? `Could not read ${failed.join(', ')} from the watch`
            : 'The watch has no recorded data yet',
        );
      }
      setBackfill({ phase: 'uploading' });
      const stored = await uploadSamples(samples, { totals, battery, device });
      backfilledFor = token;
      setBackfill({ phase: 'done', stored });
    } catch (e) {
      log('backfill failed', e);
      setBackfill({ phase: 'failed', message: (e as Error).message });
    } finally {
      backfillRun = null;
    }
    return backfillState;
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
