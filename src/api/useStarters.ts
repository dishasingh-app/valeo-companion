import { useEffect, useState } from 'react';
import { api, ensureSession } from './client';

// Until the server answers with starters of its own.
const FALLBACK_STARTERS = [
  'How did I sleep last night?',
  'Is my heart rate OK?',
  'What should I focus on today?',
];

/** Opening questions for chat and voice, drawn from the member's own data. */
export function useStarters(): string[] {
  const [starters, setStarters] = useState<string[]>(FALLBACK_STARTERS);
  useEffect(() => {
    let mounted = true;
    ensureSession()
      .then(() => api.starters())
      .then(r => {
        if (mounted && r.starters.length) setStarters(r.starters);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);
  return starters;
}
