import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  getProvider,
  QC_PROVIDER_ID,
  type ConnectionState,
} from '../../devices';
import type { QcWirelessProvider } from '../../devices/providers/QcWirelessProvider';
import { deviceLog } from '../../devices/log';
import { isWatchBusy, withWatch } from '../../devices/watchLock';
import { hasSession } from '../../api/client';
import { sendLive, uploadSamples } from '../../api/watchSync';
import {
  formatClock,
  formatDuration,
  summarizeHeart,
  summarizeSleep,
  summarizeSpO2,
  summarizeSteps,
  type HeartSummary,
  type SleepSummary,
  type SpO2Summary,
  type StepsSummary,
} from './summarize';

export interface WatchData {
  steps: StepsSummary | null;
  heart: HeartSummary | null;
  sleep: SleepSummary | null;
  spo2: SpO2Summary | null;
  battery?: number;
  syncedAt: Date;
}

const log = (msg: string, data?: unknown) => deviceLog('Watch', msg, data);

// How often to re-read the watch's running step total while the app is open.
// One short BLE command; the full sync stays manual (pull down) or on connect.
const STEP_POLL_MS = 60_000;
const LIVE_HEART = 1;
const LIVE_STEPS = 4;
// Pause between on-demand heart-rate readings while "Live heart rate" is on.
const LIVE_HEART_GAP_MS = 5_000;

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/** One Reactotron entry per metric, each with a readable preview. */
function logSync(d: WatchData, totals: unknown) {
  const show = (name: string, preview: string, value: unknown) =>
    deviceLog(`Watch · ${name}`, preview, value, true);
  show('steps', d.steps ? `${d.steps.total} steps today` : 'no data', {
    ...d.steps,
    watchTotals: totals,
  });
  show(
    'heart rate',
    d.heart?.latest
      ? `${d.heart.latest.bpm} bpm at ${formatClock(d.heart.latest.at)} · ${
          d.heart.min
        }–${d.heart.max} · ${d.heart.series.length} readings`
      : 'no readings today',
    d.heart,
  );
  show(
    'sleep',
    d.sleep
      ? `${formatDuration(d.sleep.asleepMin)} asleep · ${formatClock(
          d.sleep.start,
        )}–${formatClock(d.sleep.end)}`
      : 'no sleep recorded',
    d.sleep,
  );
  show(
    'SpO2',
    d.spo2?.latest
      ? `${d.spo2.latest.value}% at ${formatClock(d.spo2.latest.at)} · ${
          d.spo2.min
        }–${d.spo2.max}%`
      : 'no readings in 24 h',
    d.spo2,
  );
  show('battery', d.battery != null ? `${d.battery}%` : 'unknown', d.battery);
}

export type WatchState = ReturnType<typeof useWatchData>;

/**
 * Paired watch and connection state only: no BLE commands, so any screen can
 * use it without starting a second sync (Today owns syncing).
 */
export function useWatchStatus() {
  const provider = getProvider(QC_PROVIDER_ID) as
    | QcWirelessProvider
    | undefined;
  const [available, setAvailable] = useState(false);
  const [saved, setSaved] = useState(() => provider?.savedDevice() ?? null);
  const [connection, setConnection] = useState<ConnectionState>(() =>
    provider?.isConnected() ? 'connected' : 'disconnected',
  );
  useEffect(() => {
    if (!provider) return;
    let alive = true;
    provider.isAvailable().then(ok => alive && setAvailable(ok));
    const off = provider.onConnectionChange(state => {
      setConnection(state);
      setSaved(provider.savedDevice());
    });
    return () => {
      alive = false;
      off();
    };
  }, [provider]);
  return { available, paired: saved, connection };
}

/** Reads today's data from the paired watch and keeps it while the screen lives. */
export function useWatchData() {
  const provider = getProvider(QC_PROVIDER_ID) as
    | QcWirelessProvider
    | undefined;
  const [available, setAvailable] = useState(false);
  const [saved, setSaved] = useState(() => provider?.savedDevice() ?? null);
  const [connection, setConnection] = useState<ConnectionState>(() =>
    provider?.isConnected() ? 'connected' : 'disconnected',
  );
  const [data, setData] = useState<WatchData | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveHeart, setLiveHeart] = useState(false);
  const lastSentSteps = useRef<number | null>(null);

  const sync = useCallback(async () => {
    if (!provider || isWatchBusy() || !provider.isConnected()) return;
    setSyncing(true);
    setError(null);
    const now = new Date();
    const today = startOfToday();
    const eveningBefore = new Date(today.getTime() - 6 * 3600_000); // 18:00 yesterday
    const dayAgo = new Date(now.getTime() - 24 * 3600_000);
    log('sync start');
    try {
      const raw = await withWatch(async () => {
        // One metric at a time: the watch answers commands serially.
        const battery = await provider.battery().catch(() => undefined);
        await provider.ensureMonitoring();
        const totals = await provider.todayTotals().catch(() => null);
        return {
          battery,
          totals,
          steps: await provider.getSamples('steps', today, now),
          heart: await provider.getSamples('heartRate', today, now),
          sleep: await provider.getSamples('sleep', eveningBefore, now),
          spo2: await provider.getSamples('spo2', dayAgo, now),
          stress: await provider
            .getSamples('stress', today, now)
            .catch(() => []),
        };
      });
      const steps = summarizeSteps(raw.steps, today);
      // The watch's running total can be ahead of its 15-minute detail slots.
      if (raw.totals && raw.totals.totalSteps > steps.total) {
        steps.total = raw.totals.totalSteps;
      }
      const next = {
        steps,
        heart: summarizeHeart(raw.heart),
        sleep: summarizeSleep(raw.sleep),
        spo2: summarizeSpO2(raw.spo2),
        battery: raw.battery,
        syncedAt: new Date(),
      };
      logSync(next, raw.totals);
      setData(next);
      lastSentSteps.current = steps.total;
      // After the card updates, so it stays as fast as before. The server
      // keys samples by type and time, so re-sending whole days is safe.
      if (hasSession()) {
        uploadSamples(
          [
            ...raw.steps,
            ...raw.heart,
            ...raw.sleep,
            ...raw.spo2,
            ...raw.stress,
          ],
          {
            totals: raw.totals ?? undefined,
            battery: raw.battery,
            device: provider.savedDevice(),
          },
        ).catch(e => log(`upload failed: ${(e as Error).message}`));
      }
    } catch (e) {
      deviceLog('Watch', `sync failed: ${(e as Error).message}`, e, true);
      setError((e as Error).message);
    } finally {
      setSyncing(false);
    }
  }, [provider]);

  /** Re-reads only today's step total (cheap) and updates the card. */
  const refreshSteps = useCallback(
    async (why: string) => {
      if (!provider || isWatchBusy() || !provider.isConnected()) return;
      if (AppState.currentState !== 'active') return;
      const t = await withWatch(() => provider.todayTotals()).catch(() => null);
      if (!t) return;
      if (t.totalSteps !== lastSentSteps.current) {
        lastSentSteps.current = t.totalSteps;
        sendLive({ stepsToday: t.totalSteps });
      }
      setData(d => {
        if (!d?.steps || t.totalSteps === d.steps.total) return d;
        log(`steps ${d.steps.total} → ${t.totalSteps} (${why})`);
        return {
          ...d,
          steps: { ...d.steps, total: t.totalSteps },
          syncedAt: new Date(),
        };
      });
    },
    [provider],
  );

  useEffect(() => {
    if (!provider || connection !== 'connected') return;
    const timer = setInterval(() => refreshSteps('every minute'), STEP_POLL_MS);
    const offLive = provider.onLiveData(type => {
      if (type === LIVE_STEPS) refreshSteps('watch pushed a step change');
      if (type === LIVE_HEART) sendPushedHeartRate(provider);
    });
    const offApp = AppState.addEventListener('change', st => {
      if (st === 'active') refreshSteps('app opened');
    });
    return () => {
      clearInterval(timer);
      offLive();
      offApp.remove();
    };
  }, [provider, connection, refreshSteps]);

  useEffect(() => {
    if (!provider) return;
    let alive = true;
    provider.isAvailable().then(ok => alive && setAvailable(ok));
    const off = provider.onConnectionChange(state => {
      setConnection(state);
      if (state === 'connected') {
        setSaved(provider.savedDevice());
        sync();
      }
    });
    if (provider.isConnected()) sync();
    return () => {
      alive = false;
      off();
    };
  }, [provider, sync]);

  // "Live heart rate": on-demand readings in a loop, each sent to the server,
  // which answers with new scores and insight (see src/api/watchSync.ts).
  useEffect(() => {
    if (!provider || !liveHeart || connection !== 'connected') return;
    let alive = true;
    (async () => {
      log('live heart rate on');
      while (alive) {
        const bpm = await withWatch(() => provider.measureHeartRate()).catch(
          e => {
            log(`measure failed: ${(e as Error).message}`);
            return null;
          },
        );
        if (!alive) break;
        if (bpm != null) {
          const at = new Date();
          log(`live heart rate ${bpm} bpm`);
          setData(d =>
            d
              ? { ...d, heart: withReading(d.heart, bpm, at), syncedAt: at }
              : d,
          );
          await sendLive({ heartRate: bpm, at: at.toISOString() });
        }
        await new Promise(r => setTimeout(r, LIVE_HEART_GAP_MS));
      }
      log('live heart rate off');
    })();
    return () => {
      alive = false;
    };
  }, [provider, liveHeart, connection]);

  return {
    available,
    paired: saved,
    connection,
    data,
    syncing,
    error,
    sync,
    liveHeart,
    setLiveHeart,
  };
}

/** The watch pushed a new automatic reading: send the newest slot. */
async function sendPushedHeartRate(provider: QcWirelessProvider) {
  if (!hasSession() || isWatchBusy()) return;
  const samples = await withWatch(() =>
    provider.getSamples('heartRate', startOfToday(), new Date()),
  ).catch(() => []);
  const last = samples[samples.length - 1];
  if (last) sendLive({ heartRate: last.value, at: last.start });
}

/** The card's heart summary with one more reading at the end. */
function withReading(
  h: HeartSummary | null,
  bpm: number,
  at: Date,
): HeartSummary {
  if (!h) {
    return { latest: { bpm, at }, min: bpm, max: bpm, avg: bpm, series: [bpm] };
  }
  return {
    ...h,
    latest: { bpm, at },
    min: Math.min(h.min, bpm),
    max: Math.max(h.max, bpm),
  };
}
