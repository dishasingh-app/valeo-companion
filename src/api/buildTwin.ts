import { deviceLog } from '../devices/log';
import { getProvider, QC_PROVIDER_ID } from '../devices';
import type { QcWirelessProvider } from '../devices/providers/QcWirelessProvider';
import { api, ensureSession, errorCode, errorMessage } from './client';
import { ensureWatchHistory, type BackfillState } from './watchSync';
import type { Twin } from './valeoBusinessApi';

export type BuildResult =
  | { ok: true; twin: Twin }
  | { ok: false; reason: 'noWatch' | 'noData' | 'failed'; message: string };

// How long to wait for a saved watch to reconnect before giving up.
const WATCH_WAIT_MS = 5_000;

const log = (msg: string, data?: unknown) =>
  deviceLog('BioTwin build', msg, data);

/**
 * Builds the BioTwin from whatever the server has: first sends what the watch
 * can give right now (any part of its history), then builds. A watch that is
 * missing or silent never stops the build; the server may already hold data
 * from an earlier sync.
 */
export async function buildTwinFromWatch(
  onBackfill?: (s: BackfillState) => void,
): Promise<BuildResult> {
  const provider = getProvider(QC_PROVIDER_ID) as
    | QcWirelessProvider
    | undefined;
  const started = Date.now();
  let history: BackfillState;
  log('started', { watchConnected: provider?.isConnected() ?? false });
  try {
    await ensureSession();
    history = await ensureWatchHistory(provider, WATCH_WAIT_MS);
  } catch (e) {
    log('failed before building', e);
    return { ok: false, reason: 'failed', message: errorMessage(e) };
  }
  log(`watch history: ${history.phase}`, history);
  onBackfill?.(history);
  try {
    const res = await api.buildTwin();
    log(`built in ${Date.now() - started} ms`);
    return { ok: true, twin: res.twin };
  } catch (e) {
    log(`server refused: ${errorCode(e) ?? 'error'}`, e);
    if (errorCode(e) !== 'NO_DATA') {
      return { ok: false, reason: 'failed', message: errorMessage(e) };
    }
    // Say why the server has no data, not just that it hasn't.
    if (history.phase === 'noWatch') {
      return {
        ok: false,
        reason: 'noWatch',
        message:
          'Your watch is not connected to the phone. Keep it close, with Bluetooth on, or pair it, then try again.',
      };
    }
    if (
      history.phase === 'failed' &&
      /isn't responding/.test(history.message)
    ) {
      return { ok: false, reason: 'noWatch', message: `${history.message}.` };
    }
    if (history.phase === 'failed') {
      return {
        ok: false,
        reason: 'noData',
        message: `Your watch's history didn't reach Valeo: ${history.message}.`,
      };
    }
    return {
      ok: false,
      reason: 'noData',
      message:
        'Your watch has no recorded days yet. Wear it for a day and a night, then try again.',
    };
  }
}

export function backfillLabel(b: BackfillState): string | null {
  switch (b.phase) {
    case 'reading':
      return `Reading 7 days from your watch · ${b.step}…`;
    case 'uploading':
      return 'Sending your history to Valeo…';
    default:
      return null;
  }
}
