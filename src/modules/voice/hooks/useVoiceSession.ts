import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { VoiceSessionManager } from '../services/VoiceSessionManager';
import { VOICE_DEMO_TOKEN, VOICE_SERVER_URL } from '../config';

const log = __DEV__ ? (m: string) => console.log(`[voice] ${m}`) : undefined;

/** One voice conversation for the lifetime of the screen; ended on unmount. */
export function useVoiceSession() {
  const manager = useMemo(
    () =>
      new VoiceSessionManager({
        url: VOICE_SERVER_URL,
        token: VOICE_DEMO_TOKEN,
        log,
      }),
    [],
  );
  const snapshot = useSyncExternalStore(manager.subscribe, manager.getSnapshot);

  useEffect(() => () => manager.end(), [manager]);

  return {
    ...snapshot,
    manager,
    start: () => {
      manager.start();
    },
    end: () => manager.end(),
    retry: () => manager.retry(),
    toggleMute: () => manager.setMuted(!snapshot.muted),
    interrupt: () => manager.interrupt(),
    sendText: (t: string) => manager.sendText(t),
  };
}
