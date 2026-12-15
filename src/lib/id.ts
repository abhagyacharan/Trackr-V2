import { uuidv7 } from 'uuidv7';

/**
 * A new client-made id (UUIDv7: time-ordered, so ids made later sort later). Sets, adopted
 * exercises and sync mutations use it; replays of the same id are harmless on the server.
 */
export function newId(): string {
  return uuidv7();
}
