// Dev-only: logs every Valeo Business API call (arguments, time taken, result
// or error code) to Reactotron and the console. The session token is hidden,
// and uploads show sample counts, not thousands of samples.

import { deviceLog } from '../devices/log';
import type { ValeoApi } from './valeoBusinessApi';

let seq = 0;

export function sampleCounts(
  samples: { type: string }[],
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const s of samples) counts[s.type] = (counts[s.type] ?? 0) + 1;
  return counts;
}

/** A copy that is safe and small enough to log. */
export function forLog(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const out: Record<string, unknown> = { ...value };
  if ('token' in out) out.token = '<hidden>';
  if (Array.isArray(out.samples)) out.samples = sampleCounts(out.samples);
  return out;
}

export function withApiLogging(api: ValeoApi, baseUrl: string): ValeoApi {
  if (!__DEV__) return api;
  deviceLog('Valeo API', `server ${baseUrl}`);
  const out: Record<string, unknown> = {};
  for (const [name, fn] of Object.entries(api)) {
    out[name] = async (...args: unknown[]) => {
      const id = ++seq;
      const started = Date.now();
      const sent = args.map(forLog);
      deviceLog('Valeo API', `#${id} → ${name}`, sent.length ? sent : undefined);
      try {
        const result = await (fn as (...a: unknown[]) => Promise<unknown>)(
          ...args,
        );
        const ms = Date.now() - started;
        deviceLog('Valeo API', `#${id} ${name} ✓ ${ms} ms`, forLog(result));
        return result;
      } catch (e) {
        const ms = Date.now() - started;
        const { status, code, message } = e as {
          status?: number;
          code?: string;
          message?: string;
        };
        deviceLog(
          'Valeo API',
          `#${id} ${name} ✗ ${code ?? 'error'} ${ms} ms`,
          { status, code, message },
          true,
        );
        throw e;
      }
    };
  }
  return out as unknown as ValeoApi;
}
