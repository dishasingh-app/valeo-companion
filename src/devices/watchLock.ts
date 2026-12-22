// The QC watch answers Bluetooth commands one at a time. Everything that talks
// to it (the 7-day backfill, a sync, live heart-rate measurements) runs through
// this queue, so two features never interleave commands on the link.

let tail: Promise<unknown> = Promise.resolve();
let depth = 0;

/** True while a watch job is running or queued. */
export function isWatchBusy(): boolean {
  return depth > 0;
}

/** Runs fn after every job queued before it. */
export function withWatch<T>(fn: () => Promise<T>): Promise<T> {
  depth++;
  const run = tail.then(fn);
  tail = run.catch(() => {});
  return run.finally(() => {
    depth--;
  });
}
