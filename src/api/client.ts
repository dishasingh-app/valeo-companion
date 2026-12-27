// One Valeo Business client for the whole app, and the session token it sends.
//
// The token is kept on the phone (AsyncStorage) with the server it belongs to,
// so switching between the local and the deployed server starts a new session
// instead of sending a token the other server has never seen.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { deviceLog } from '../devices/log';
import { API_BASE_URL, API_DEMO_KEY } from './config';
import { withApiLogging } from './logApi';
import {
  createValeoApi,
  ValeoApiError,
  type Member,
  type Profile,
} from './valeoBusinessApi';

const TOKEN_KEY = 'valeo-business/session';

let token: string | null = null;
let loaded: Promise<string | null> | null = null;
let creating: Promise<string> | null = null;
// From onboarding, in memory only: sent when the member is created.
let profile: Profile | undefined;

/** The member returned when the session was created (before /me is read). */
export let lastMember: Member | null = null;

export const api = withApiLogging(
  createValeoApi(API_BASE_URL, () => token, API_DEMO_KEY),
  API_BASE_URL,
);

/** Reads the stored token once per launch. */
export function loadSession(): Promise<string | null> {
  loaded ??= AsyncStorage.getItem(TOKEN_KEY)
    .then(raw => {
      const saved = raw
        ? (JSON.parse(raw) as { token: string; baseUrl: string })
        : null;
      token = saved && saved.baseUrl === API_BASE_URL ? saved.token : null;
      deviceLog(
        'Session',
        token
          ? 'using the saved session'
          : saved
          ? `saved session is for ${saved.baseUrl}, not used`
          : 'no saved session',
      );
      return token;
    })
    .catch(() => null);
  return loaded;
}

/** The current session token, for passing to other Valeo servers (voice). */
export function currentToken(): string | null {
  return token;
}

export function hasSession(): boolean {
  return token != null;
}

/**
 * The stored token, or a new device session when there is none. Concurrent
 * callers share one request, so the member is created once.
 */
export async function ensureSession(): Promise<string> {
  await loadSession();
  if (creating) return creating;
  // The current token, not what loadSession() found at launch: a session
  // created since then must be reused, not replaced by a new member.
  if (token) return token;
  const run = createMember().finally(() => {
    if (creating === run) creating = null;
  });
  creating = run;
  return run;
}

/**
 * Starts over as a new member with these details (onboarding). An earlier
 * session on this phone is ended: the server can't change its date of birth or
 * sex. If the server can't be reached, ensureSession() retries with them.
 */
export function startSession(details: Profile): Promise<string> {
  const before = creating;
  const run = (async () => {
    await before?.catch(() => {});
    await loadSession();
    if (token) {
      api.endSession().catch(() => {});
      await clearSession();
    }
    profile = details;
    return createMember();
  })().finally(() => {
    if (creating === run) creating = null;
  });
  creating = run;
  return run;
}

async function createMember(): Promise<string> {
  const res = await api.createSession(profile);
  token = res.token;
  lastMember = res.member;
  await AsyncStorage.setItem(
    TOKEN_KEY,
    JSON.stringify({ token: res.token, baseUrl: API_BASE_URL }),
  );
  return res.token;
}

/** Forgets the token (sign out, or the server no longer knows it). */
export async function clearSession(): Promise<void> {
  deviceLog('Session', 'cleared');
  token = null;
  loaded = Promise.resolve(null);
  profile = undefined;
  lastMember = null;
  await AsyncStorage.removeItem(TOKEN_KEY).catch(() => {});
}

export function isUnauthorized(e: unknown): boolean {
  return e instanceof ValeoApiError && e.code === 'UNAUTHORIZED';
}

export function errorCode(e: unknown): string | null {
  return e instanceof ValeoApiError ? e.code : null;
}

/** A message for people: the server's own, or a generic one. */
export function errorMessage(e: unknown): string {
  return e instanceof ValeoApiError ? e.message : 'Something went wrong.';
}
