// Logs every async call into a native module: name, arguments, time taken and
// the raw result (or error) exactly as the SDK bridge returned it.
// Shows in Reactotron as "<scope> call" entries; also console.log.
// Sync methods (isConnected, getSavedDevice, ...) and event subscriptions are
// passed through untouched, since they run often and return no SDK data.

import { deviceLog } from '../log';

let seq = 0;

export function withCallLogging<T extends object>(mod: T, scope: string): T {
  if (!__DEV__) return mod;
  return new Proxy(mod, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof value !== 'function' || typeof prop !== 'string') return value;
      return (...args: unknown[]) => {
        const result = value.apply(target, args);
        if (!isPromise(result)) return result;

        const id = ++seq;
        const call = `${scope}.${prop}(${args
          .map(a => JSON.stringify(a))
          .join(', ')})`;
        const started = Date.now();
        console.log(`[${scope}] #${id} → ${call}`);
        return result.then(
          data => {
            const ms = Date.now() - started;
            deviceLog(`${scope} call`, `#${id} ${call} ✓ ${ms} ms`, {
              call,
              args,
              ms,
              result: data,
            });
            return data;
          },
          (error: unknown) => {
            const ms = Date.now() - started;
            const e = error as { code?: string; message?: string };
            deviceLog(
              `${scope} call`,
              `#${id} ${call} ✗ ${e.code ?? 'error'} ${ms} ms`,
              { call, args, ms, error: { code: e.code, message: e.message } },
              true,
            );
            throw error;
          },
        );
      };
    },
  });
}

function isPromise(v: unknown): v is Promise<unknown> {
  return v != null && typeof (v as { then?: unknown }).then === 'function';
}
