// The watch's history must reach the server however the watch got connected,
// including a watch the native side reconnected at launch (no pairing sheet).

type Call = { url: string; method: string; body: unknown };

function setup(opts: {
  connected: boolean;
  failing?: string[];
  silent?: boolean;
}) {
  jest.resetModules();
  const calls: Call[] = [];
  (global as unknown as { fetch: unknown }).fetch = jest.fn(
    async (url: string, init: RequestInit) => {
      const body = init.body ? JSON.parse(init.body as string) : undefined;
      calls.push({ url, method: init.method as string, body });
      const path = url.replace(/^.*\/api/, '');
      const json =
        path === '/session'
          ? { token: 'tok', member: { id: 1 } }
          : path.endsWith('/connect')
          ? { item: { id: 'qc-wireless', status: 'connected' } }
          : path.endsWith('/samples')
          ? {
              stored: body.samples.length,
              skipped: 0,
              problems: [],
              days: [],
              live: {},
            }
          : {};
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => json,
      };
    },
  );
  const reads: string[] = [];
  const provider = {
    id: 'qc-wireless',
    isConnected: () => opts.connected,
    savedDevice: () => ({ id: 'AA:BB', name: 'Valeo Watch' }),
    getSamples: async (type: string) => {
      reads.push(type);
      if (opts.failing?.includes(type)) throw new Error(`${type} broke`);
      return [
        {
          type,
          value: 1,
          unit: 'x',
          start: new Date().toISOString(),
          end: new Date().toISOString(),
          source: 'qc-wireless',
        },
      ];
    },
    todayTotals: async () => ({ totalSteps: 10 }),
    battery: () =>
      opts.silent ? new Promise<number>(() => {}) : Promise.resolve(50),
  };
  const sync = require('../src/api/watchSync');
  return { sync, provider, calls, reads };
}

test('a watch reconnected at launch gets its history uploaded, once per session', async () => {
  const { sync, provider, calls, reads } = setup({ connected: true });
  const state = await sync.ensureWatchHistory(provider);
  expect(state).toEqual({ phase: 'done', stored: 5 });
  expect(reads).toEqual(['steps', 'sleep', 'stress', 'spo2', 'heartRate']);
  const paths = calls.map(c => c.url.replace(/^.*\/api/, ''));
  expect(paths).toEqual([
    '/session',
    '/wearables/qc-wireless/connect',
    '/wearables/qc-wireless/samples',
  ]);
  expect(calls[1].body).toMatchObject({
    deviceId: 'AA:BB',
    name: 'Valeo Watch',
  });

  // Already uploaded for this session: no second read.
  await sync.ensureWatchHistory(provider);
  expect(reads).toHaveLength(5);
});

test('no connected watch reports noWatch instead of uploading nothing', async () => {
  const { sync, provider, calls } = setup({ connected: false });
  const state = await sync.ensureWatchHistory(provider);
  expect(state).toEqual({ phase: 'noWatch' });
  expect(calls.some(c => c.url.endsWith('/samples'))).toBe(false);
});

test('one metric failing does not lose the others', async () => {
  const { sync, provider } = setup({ connected: true, failing: ['stress'] });
  const state = await sync.ensureWatchHistory(provider);
  expect(state).toEqual({ phase: 'done', stored: 4 });
});

test('concurrent callers share one backfill', async () => {
  const { sync, provider, reads } = setup({ connected: true });
  await Promise.all([
    sync.ensureWatchHistory(provider),
    sync.ensureWatchHistory(provider),
  ]);
  expect(reads).toHaveLength(5);
});

test('a watch that never answers fails fast instead of hanging', async () => {
  jest.useFakeTimers();
  try {
    const { sync, provider, reads } = setup({ connected: true, silent: true });
    const pending = sync.ensureWatchHistory(provider);
    await jest.advanceTimersByTimeAsync(11_000);
    const state = await pending;
    expect(state.phase).toBe('failed');
    expect(state.message).toMatch(/isn't responding/);
    expect(reads).toEqual([]);
  } finally {
    jest.useRealTimers();
  }
});
