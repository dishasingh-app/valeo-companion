// Tells screens that server data changed, without threading callbacks through
// the watch hooks: an upload means Today is stale, and a /live response carries
// new scores and an insight that Today can show at once.

import type { LiveResponse } from './valeoBusinessApi';

type Events = {
  /** New watch data reached the server: re-read Today. */
  uploaded: void;
  /** A live reading was sent: apply its scores and insight. */
  live: LiveResponse;
};

type Listener<K extends keyof Events> = (payload: Events[K]) => void;

const listeners: { [K in keyof Events]: Set<Listener<K>> } = {
  uploaded: new Set(),
  live: new Set(),
};

export function emit<K extends keyof Events>(event: K, payload: Events[K]) {
  listeners[event].forEach(l => (l as Listener<K>)(payload));
}

export function on<K extends keyof Events>(
  event: K,
  listener: Listener<K>,
): () => void {
  listeners[event].add(listener);
  return () => {
    listeners[event].delete(listener);
  };
}
