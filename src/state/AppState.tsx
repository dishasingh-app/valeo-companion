import React, { createContext, useContext, useMemo, useState } from 'react';
import type { WearableDevice } from '../devices';

interface AppState {
  hasOnboarded: boolean;
  completeOnboarding: () => void;
  /** Back to onboarding. The paired watch stays saved on the phone. */
  signOut: () => void;
  device: WearableDevice | null;
  setDevice: (d: WearableDevice | null) => void;
}

const Ctx = createContext<AppState | null>(null);

// In-memory for now; persist with secure storage once auth lands.
export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [hasOnboarded, setOnboarded] = useState(false);
  const [device, setDevice] = useState<WearableDevice | null>(null);

  const value = useMemo(
    () => ({
      hasOnboarded,
      completeOnboarding: () => setOnboarded(true),
      signOut: () => {
        setOnboarded(false);
        setDevice(null);
      },
      device,
      setDevice,
    }),
    [hasOnboarded, device],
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
