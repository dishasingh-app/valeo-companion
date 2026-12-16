// Device-layer logging: Metro/DevTools console and, in dev, Reactotron.
// Native side logs to logcat under the tag "QcWireless":
//   adb logcat -s QcWireless

type Reactotronish = {
  log?: (...args: unknown[]) => void;
  display?: (config: {
    name: string;
    preview?: string;
    value?: unknown;
    important?: boolean;
  }) => void;
};

let reactotron: Reactotronish | null | undefined;

function getReactotron(): Reactotronish | null {
  if (reactotron !== undefined) return reactotron;
  reactotron = null;
  // Not under Jest, and only in dev builds.
  if (
    __DEV__ &&
    typeof process !== 'undefined' &&
    !process.env?.JEST_WORKER_ID
  ) {
    try {
      reactotron = require('../dev/ReactotronConfig').default as Reactotronish;
    } catch {
      reactotron = null;
    }
  }
  return reactotron;
}

/** Makes values Reactotron can render (Dates as strings, Errors as objects). */
function plain(value: unknown): unknown {
  if (value instanceof Error) {
    return { message: value.message, ...(value as object) };
  }
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return String(value);
  }
}

/**
 * One log line. With data it becomes a titled, expandable Reactotron entry
 * (name = scope, preview = message, value = data).
 */
export function deviceLog(
  scope: string,
  message: string,
  data?: unknown,
  important = false,
) {
  if (!__DEV__) return;
  const line = `[${scope}] ${message}`;
  const r = getReactotron();
  // The Reactotron entry below replaces the mirrored console line.
  const g = globalThis as unknown as Record<string, unknown>;
  g.__valeoSkipReactotronConsole = !!r;
  try {
    if (data === undefined) console.log(line);
    else console.log(line, data);
  } finally {
    g.__valeoSkipReactotronConsole = false;
  }

  if (!r) return;
  if (r.display) {
    r.display({
      name: scope,
      preview: message,
      value: data === undefined ? message : plain(data),
      important,
    });
  } else {
    r.log?.(line, data ?? '');
  }
}
