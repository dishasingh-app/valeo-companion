import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  api,
  errorCode,
  errorMessage,
  hasSession,
  loadSession,
} from './client';
import { on } from './events';
import type { PlanStep, Today, ValeoItem } from './valeoBusinessApi';

const REFRESH_MS = 60_000;

export type TodayStatus =
  | 'loading'
  | 'ready'
  | 'noSession' // onboarding never reached the server
  | 'noTwin' // signed in, twin not built yet
  | 'error';

/**
 * Everything the Today screen shows, from GET /api/today. Re-read on focus,
 * after each watch upload and every minute while open; /live responses update
 * scores and insight straight away.
 */
export function useToday() {
  const [today, setToday] = useState<Today | null>(null);
  const [items, setItems] = useState<ValeoItem[]>([]);
  const [status, setStatus] = useState<TodayStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    await loadSession();
    if (!hasSession()) {
      setStatus('noSession');
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const t = await api.today();
      setToday(t);
      setStatus('ready');
      setError(null);
      api
        .recommendations()
        .then(r => setItems(r.items))
        .catch(() => {});
    } catch (e) {
      if (errorCode(e) === 'NO_TWIN') {
        setStatus('noTwin');
      } else {
        setError(errorMessage(e));
        setStatus(s => (s === 'ready' ? s : 'error'));
      }
    } finally {
      inFlight.current = false;
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
      const timer = setInterval(() => {
        if (AppState.currentState === 'active') refresh();
      }, REFRESH_MS);
      return () => clearInterval(timer);
    }, [refresh]),
  );

  useEffect(() => {
    const offUpload = on('uploaded', () => refresh());
    const offLive = on('live', res =>
      setToday(t =>
        t
          ? {
              ...t,
              scores: res.scores,
              insight: res.insight,
              signals: res.signals,
              live: res.live,
            }
          : t,
      ),
    );
    return () => {
      offUpload();
      offLive();
    };
  }, [refresh]);

  /** Marks a plan step done; returns the server's error message on failure. */
  const completeStep = useCallback(
    async (step: PlanStep): Promise<string | null> => {
      try {
        const res = await api.completeStep(step.id);
        setToday(t => (t ? { ...t, plan: res.plan, streak: res.streak } : t));
        return null;
      } catch (e) {
        return errorMessage(e);
      }
    },
    [],
  );

  return { today, items, status, error, refresh, completeStep };
}
