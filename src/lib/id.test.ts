import { describe, expect, it } from 'vitest';
import { ClientId } from '@/modules/sync/schema';
import { newId } from './id';

describe('newId', () => {
  it('makes UUIDv7 strings the sync schema accepts, increasing in order', () => {
    const ids = Array.from({ length: 50 }, () => newId());
    for (const id of ids) expect(ClientId.safeParse(id).success).toBe(true);
    expect([...ids].sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
