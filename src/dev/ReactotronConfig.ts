// Reactotron (desktop debugger) — dev builds only, loaded from index.js.
// Phone over USB: run `adb reverse tcp:9090 tcp:9090` (npm run phone does it).
// Emulator: 10.0.2.2 reaches the Mac; adb reverse also works.
import Reactotron from 'reactotron-react-native';

Reactotron.configure({ name: 'Valeo Companion', host: 'localhost' })
  .useReactNative({
    networking: { ignoreUrls: /symbolicate|generate_204/ },
  })
  .connect();

Reactotron.log?.('Reactotron connected');

// Mirror console.log / warn / error into Reactotron's timeline, so any
// console.log in the app shows there too. deviceLog() sends its own richer
// entry and sets SKIP_FLAG around its console.log to avoid a duplicate.
export const SKIP_FLAG = '__valeoSkipReactotronConsole';
type Level = 'log' | 'warn' | 'error';
const g = globalThis as unknown as Record<string, unknown>;
(['log', 'warn', 'error'] as Level[]).forEach(level => {
  const original = console[level].bind(console);
  console[level] = (...args: unknown[]) => {
    original(...args);
    if (g[SKIP_FLAG]) return;
    try {
      const text = args
        .map(a => (typeof a === 'string' ? a : safeJson(a)))
        .join(' ');
      if (level === 'log') Reactotron.log?.(text);
      else if (level === 'warn') Reactotron.warn?.(text);
      else Reactotron.error?.(text, null);
    } catch {
      // never let logging break the app
    }
  };
});

function safeJson(v: unknown): string {
  try {
    return JSON.stringify(v, null, 2);
  } catch {
    return String(v);
  }
}

export default Reactotron;
