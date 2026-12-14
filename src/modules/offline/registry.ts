// One engine per signed-in user per page, shared by the provider, useToday and sign-out.
import { OfflineEngine } from './engine';
import { openStore } from './store';

const engines = new Map<string, OfflineEngine>();

/** The user's engine, made (and its database opened) on first use. Browser only. */
export function getEngine(userId: string): OfflineEngine {
  let e = engines.get(userId);
  if (!e) {
    e = new OfflineEngine({ userId, store: openStore(userId) });
    engines.set(userId, e);
  }
  return e;
}

/** Remove and return the engines for `userId` (or all), so they can be closed. */
export function takeEngines(userId?: string): OfflineEngine[] {
  const out: OfflineEngine[] = [];
  for (const [id, e] of engines) {
    if (userId === undefined || id === userId) {
      out.push(e);
      engines.delete(id);
    }
  }
  return out;
}

/** The live engines for `userId` (or all), left in place. */
export function peekEngines(userId?: string): OfflineEngine[] {
  return [...engines.entries()]
    .filter(([id]) => userId === undefined || id === userId)
    .map(([, e]) => e);
}

/** Remove and return the engines of every user except `userId`. */
export function takeOtherEngines(userId: string): OfflineEngine[] {
  const out: OfflineEngine[] = [];
  for (const [id, e] of engines) {
    if (id !== userId) {
      out.push(e);
      engines.delete(id);
    }
  }
  return out;
}
