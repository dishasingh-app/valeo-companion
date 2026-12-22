import { getProvider, QC_PROVIDER_ID } from '../devices';
import type { QcWirelessProvider } from '../devices/providers/QcWirelessProvider';
import { api, ensureSession, errorCode, errorMessage } from './client';
import { ensureWatchHistory, type BackfillState } from './watchSync';
import type { Twin } from './valeoBusinessApi';

export type BuildResult =
  | { ok: true; twin: Twin }
  | { ok: false; reason: 'noWatch' | 'noData' | 'failed'; message: string };

// How long to wait for a saved watch to reconnect before giving up.
const WATCH_WAIT_MS = 15_000;

/**
 * Builds the BioTwin from the connected watch: first makes sure its history is
 * on the server (whatever way the watch got connected), then builds.
 */
export async function buildTwinFromWatch(
  onBackfill?: (s: BackfillState) => void,
): Promise<BuildResult> {
  const provider = getProvider(QC_PROVIDER_ID) as
    | QcWirelessProvider
    | undefined;
  let history: BackfillState;
  try {
    await ensureSession();
    history = await ensureWatchHistory(provider, WATCH_WAIT_MS);
  } catch (e) {
    return { ok: false, reason: 'failed', message: errorMessage(e) };
  }
  onBackfill?.(history);
  try {
    const res = await api.buildTwin();
    return { ok: true, twin: res.twin };
  } catch (e) {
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
