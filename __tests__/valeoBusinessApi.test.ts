import { createValeoApi, ValeoApiError } from '../src/api/valeoBusinessApi';
import { toIcon } from '../src/api/icons';
import { chunk } from '../src/api/watchSync';
import { isWatchBusy, withWatch } from '../src/devices/watchLock';

type FetchArgs = [string, RequestInit];

function mockFetch(status: number, body: unknown) {
  const fn = jest.fn(async (..._args: FetchArgs) => ({
    ok: status >= 200 && status < 300,
    status,
    statusText: 'x',
    json: async () => body,
  }));
  (global as unknown as { fetch: unknown }).fetch = fn;
  return fn;
}

describe('createValeoApi', () => {
  test('sends the token, and the demo key only when creating a session', async () => {
    const fetch = mockFetch(201, { token: 't1', member: {} });
    const api = createValeoApi('http://x', () => 'abc', 'demo');
    await api.createSession({ firstName: 'A' });
    let [url, init] = fetch.mock.calls[0];
    expect(url).toBe('http://x/api/session');
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer abc',
      'X-Demo-Key': 'demo',
    });
    expect(JSON.parse(init.body as string)).toEqual({
      dataSource: 'device',
      profile: { firstName: 'A' },
    });

    await api.today();
    [url, init] = fetch.mock.calls[1];
    expect(url).toBe('http://x/api/today');
    expect(init.headers).not.toHaveProperty('X-Demo-Key');

    await api.endSession();
    [, init] = fetch.mock.calls[2];
    expect(init.method).toBe('DELETE');
    expect(init.headers).not.toHaveProperty('X-Demo-Key');
  });

  test('turns an error body into ValeoApiError with the server code', async () => {
    mockFetch(404, { error: { code: 'NO_TWIN', message: 'Build it first' } });
    const api = createValeoApi('http://x', () => 'abc');
    await expect(api.today()).rejects.toMatchObject({
      status: 404,
      code: 'NO_TWIN',
      message: 'Build it first',
    });
  });

  test('a network failure becomes code NETWORK', async () => {
    (global as unknown as { fetch: unknown }).fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    });
    const api = createValeoApi('http://x', () => null);
    const err = await api.health().catch(e => e);
    expect(err).toBeInstanceOf(ValeoApiError);
    expect(err.code).toBe('NETWORK');
  });
});

describe('session storage', () => {
  // A fresh module registry per test, so client.ts re-reads storage. Take
  // AsyncStorage from the same registry as client.ts.
  let AsyncStorage: {
    clear(): Promise<void>;
    getItem(k: string): Promise<string | null>;
    setItem(k: string, v: string): Promise<void>;
  };
  beforeEach(async () => {
    jest.resetModules();
    AsyncStorage = require('@react-native-async-storage/async-storage').default;
    await AsyncStorage.clear();
  });

  test('ignores a token saved for a different server', async () => {
    const { API_BASE_URL } = require('../src/api/config');
    await AsyncStorage.setItem(
      'valeo-business/session',
      JSON.stringify({ token: 'old', baseUrl: 'https://elsewhere' }),
    );
    const client = require('../src/api/client');
    expect(await client.loadSession()).toBeNull();
    expect(API_BASE_URL).toBeTruthy();
  });

  test('creates one session for concurrent callers and stores it', async () => {
    const fetch = mockFetch(201, { token: 'new', member: { id: 1 } });
    const client = require('../src/api/client');
    const [a, b] = await Promise.all([
      client.ensureSession(),
      client.ensureSession(),
    ]);
    expect(a).toBe('new');
    expect(b).toBe('new');
    expect(fetch).toHaveBeenCalledTimes(1);
    const saved = JSON.parse(
      (await AsyncStorage.getItem('valeo-business/session')) as string,
    );
    expect(saved.token).toBe('new');
    await client.clearSession();
    expect(client.hasSession()).toBe(false);
  });

  test('reuses the session it created on later calls (one member per phone)', async () => {
    const fetch = mockFetch(201, { token: 'one', member: { id: 1 } });
    const client = require('../src/api/client');
    expect(await client.ensureSession()).toBe('one');
    expect(await client.ensureSession()).toBe('one');
    expect(await client.ensureSession()).toBe('one');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  const details = { firstName: 'Mira', dob: '1995-04-02', sex: 'female' };
  const created = (fetch: jest.Mock) =>
    fetch.mock.calls
      .filter(([url, o]) => /\/session$/.test(url) && o.method === 'POST')
      .map(([, o]) => JSON.parse(o.body).profile);

  test('creates one member with the onboarding details, shared by later steps', async () => {
    const fetch = mockFetch(201, { token: 'new', member: { id: 1 } });
    const client = require('../src/api/client');
    await Promise.all([client.startSession(details), client.ensureSession()]);
    expect(created(fetch)).toEqual([details]);
  });

  test('replaces an earlier session instead of keeping its details', async () => {
    const fetch = mockFetch(201, { token: 'x', member: { id: 1 } });
    const client = require('../src/api/client');
    await client.ensureSession();
    await client.startSession(details);
    expect(created(fetch)).toEqual([undefined, details]);
  });

  test('keeps the details for a retry when the server is unreachable', async () => {
    const fetch = mockFetch(201, { token: 'x', member: { id: 1 } });
    fetch.mockRejectedValueOnce(new Error('offline'));
    const client = require('../src/api/client');
    await expect(client.startSession(details)).rejects.toThrow();
    expect(await client.ensureSession()).toBe('x');
    expect(created(fetch)).toEqual([details, details]);
  });
});

describe('helpers', () => {
  test('chunk splits uploads at 5,000 samples', () => {
    const parts = chunk(Array.from({ length: 12001 }, (_, i) => i));
    expect(parts.map(p => p.length)).toEqual([5000, 5000, 2001]);
    expect(chunk([])).toEqual([[]]);
  });

  test('toIcon maps server icon names onto the app set', () => {
    expect(toIcon('heart')).toBe('heart');
    expect(toIcon('cup')).toBe('sun');
    expect(toIcon('lungs')).toBe('wave');
    expect(toIcon('meal')).toBe('spark');
    expect(toIcon('drop')).toBe('flask');
    expect(toIcon('unknown', 'moon')).toBe('moon');
    expect(toIcon(undefined)).toBe('spark');
  });

  test('withWatch runs jobs one at a time, in order, even after a failure', async () => {
    const order: string[] = [];
    const job = (name: string, ms: number, fail = false) =>
      withWatch(async () => {
        order.push(`start ${name}`);
        await new Promise(r => setTimeout(r, ms));
        order.push(`end ${name}`);
        if (fail) throw new Error(name);
        return name;
      });
    const a = job('a', 20, true);
    const b = job('b', 5);
    expect(isWatchBusy()).toBe(true);
    await expect(a).rejects.toThrow('a');
    await expect(b).resolves.toBe('b');
    expect(order).toEqual(['start a', 'end a', 'start b', 'end b']);
    expect(isWatchBusy()).toBe(false);
  });
});
