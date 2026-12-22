// One Valeo Business client for the whole app, and the session token it sends.
//
// The token is kept on the phone (AsyncStorage) with the server it belongs to,
// so switching between the local and the deployed server starts a new session
// instead of sending a token the other server has never seen.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL, API_DEMO_KEY } from './config';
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

/** The member returned when the session was created (before /me is read). */
export let lastMember: Member | null = null;

export const api = createValeoApi(API_BASE_URL, () => token, API_DEMO_KEY);

/** Reads the stored token once per launch. */
export function loadSession(): Promise<string | null> {
  loaded ??= AsyncStorage.getItem(TOKEN_KEY)
    .then(raw => {
      const saved = raw
        ? (JSON.parse(raw) as { token: string; baseUrl: string })
        : null;
      token = saved && saved.baseUrl === API_BASE_URL ? saved.token : null;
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
export async function ensureSession(profile?: Profile): Promise<string> {
  await loadSession();
  // The current token, not what loadSession() found at launch: a session
  // created since then must be reused, not replaced by a new member.
  if (token) return token;
  creating ??= api
    .createSession(profile)
    .then(async res => {
      token = res.token;
      lastMember = res.member;
      await AsyncStorage.setItem(
        TOKEN_KEY,
        JSON.stringify({ token: res.token, baseUrl: API_BASE_URL }),
      );
      return res.token;
    })
    .finally(() => {
      creating = null;
    });
  return creating;
}

/** Forgets the token (sign out, or the server no longer knows it). */
export async function clearSession(): Promise<void> {
  token = null;
  loaded = Promise.resolve(null);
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
