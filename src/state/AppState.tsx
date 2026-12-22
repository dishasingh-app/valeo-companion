import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ScanResult } from '@valeo/face-scan';
import type { WearableDevice } from '../devices';
import {
  api,
  clearSession,
  isUnauthorized,
  lastMember,
  loadSession,
} from '../api/client';
import type { Member, Twin } from '../api/valeoBusinessApi';

const ONBOARDED_KEY = 'valeo/onboarded';

interface AppState {
  /** False until the stored session and onboarding flag are read. */
  ready: boolean;
  hasOnboarded: boolean;
  completeOnboarding: () => void;
  /** Back to onboarding, with a new member next time. The paired watch stays saved on the phone. */
  signOut: () => void;
  device: WearableDevice | null;
  setDevice: (d: WearableDevice | null) => void;
  /** Latest face-scan result (onboarding or a later re-scan). */
  lastScan: ScanResult | null;
  setLastScan: (r: ScanResult | null) => void;
  /** The signed-in member on the Valeo Business server, once known. */
  member: Member | null;
  /** The latest BioTwin from the server (built in onboarding, or read later). */
  twin: Twin | null;
  setTwin: (t: Twin | null) => void;
  /** Re-reads member and twin from the server. */
  refreshMember: () => Promise<void>;
}

const Ctx = createContext<AppState | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [hasOnboarded, setOnboarded] = useState(false);
  const [device, setDevice] = useState<WearableDevice | null>(null);
  const [lastScan, setLastScan] = useState<ScanResult | null>(null);
  const [member, setMember] = useState<Member | null>(null);
  const [twin, setTwin] = useState<Twin | null>(null);

  const refreshMember = useCallback(async () => {
    if (!(await loadSession())) return;
    try {
      const me = await api.me();
      setMember(me.member);
      if (me.onboarding.complete) {
        setOnboarded(true);
        AsyncStorage.setItem(ONBOARDED_KEY, '1').catch(() => {});
      }
      if (me.onboarding.twin) {
        api
          .twin()
          .then(setTwin)
          .catch(() => {});
      }
    } catch (e) {
      // The server no longer knows this token (new database, or a different
      // server): start over so the next onboarding creates a fresh member.
      if (isUnauthorized(e)) {
        await clearSession();
        await AsyncStorage.removeItem(ONBOARDED_KEY).catch(() => {});
        setMember(null);
        setTwin(null);
        setOnboarded(false);
      }
      // Offline: keep what the phone remembers.
    }
  }, []);

  // Launch: the phone's own flag decides the first screen at once, then the
  // server confirms it in the background.
  useEffect(() => {
    (async () => {
      const [flag] = await Promise.all([
        AsyncStorage.getItem(ONBOARDED_KEY).catch(() => null),
        loadSession(),
      ]);
      setOnboarded(flag === '1');
      setReady(true);
      refreshMember();
    })();
  }, [refreshMember]);

  const value = useMemo(
    () => ({
      ready,
      hasOnboarded,
      completeOnboarding: () => {
        setOnboarded(true);
        setMember(m => m ?? lastMember);
        AsyncStorage.setItem(ONBOARDED_KEY, '1').catch(() => {});
        refreshMember();
      },
      signOut: () => {
        api.endSession().catch(() => {});
        clearSession();
        AsyncStorage.removeItem(ONBOARDED_KEY).catch(() => {});
        setOnboarded(false);
        setDevice(null);
        setLastScan(null);
        setMember(null);
        setTwin(null);
      },
      device,
      setDevice,
      lastScan,
      setLastScan,
      member,
      twin,
      setTwin,
      refreshMember,
    }),
    [ready, hasOnboarded, device, lastScan, member, twin, refreshMember],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppState(): AppState {
  const v = useContext(Ctx);
  if (!v) {
    throw new Error('useAppState must be used inside AppStateProvider');
  }
  return v;
}
