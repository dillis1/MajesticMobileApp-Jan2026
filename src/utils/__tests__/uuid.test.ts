/**
 * Unit tests for shared UUID generation (pure-JS UUID v4).
 * Ensures we produce valid 8-4-4-4-12 UUIDs accepted by Postgres uuid type.
 */

import { randomUUID } from '../uuid';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

describe('uuid', () => {
  describe('randomUUID', () => {
    it('returns a string of length 36', () => {
      const id = randomUUID();
      expect(typeof id).toBe('string');
      expect(id).toHaveLength(36);
    });

    it('matches standard UUID format (8-4-4-4-12)', () => {
      const id = randomUUID();
      expect(id).toMatch(UUID_REGEX);
    });

    it('has exactly four dashes at positions 8, 13, 18, 23', () => {
      const id = randomUUID();
      expect(id[8]).toBe('-');
      expect(id[13]).toBe('-');
      expect(id[18]).toBe('-');
      expect(id[23]).toBe('-');
      expect((id.match(/-/g) ?? []).length).toBe(4);
    });

    it('has segment lengths 8, 4, 4, 4, 12', () => {
      const id = randomUUID();
      const segments = id.split('-');
      expect(segments).toHaveLength(5);
      expect(segments[0]).toHaveLength(8);
      expect(segments[1]).toHaveLength(4);
      expect(segments[2]).toHaveLength(4);
      expect(segments[3]).toHaveLength(4);
      expect(segments[4]).toHaveLength(12);
    });

    it('is UUID v4: third segment starts with "4"', () => {
      for (let i = 0; i < 10; i++) {
        const id = randomUUID();
        expect(id[14]).toBe('4');
      }
    });

    it('has RFC variant 10xx: fourth segment first character is 8, 9, a, or b', () => {
      const variantChars = new Set(['8', '9', 'a', 'b']);
      for (let i = 0; i < 10; i++) {
        const id = randomUUID();
        expect(variantChars.has(id[19])).toBe(true);
      }
    });

    it('contains only hex digits and dashes', () => {
      const id = randomUUID();
      expect(id).toMatch(/^[0-9a-f-]+$/);
    });

    it('does not produce the old buggy format (e.g. 58 chars)', () => {
      for (let i = 0; i < 10; i++) {
        const id = randomUUID();
        expect(id.length).toBe(36);
        expect(id).not.toMatch(/^[0-9a-f]{16}-[0-9a-f]{7}-/i); // old bug: 16-7-...
      }
    });

    it('produces unique values across many calls', () => {
      const set = new Set<string>();
      for (let i = 0; i < 100; i++) {
        set.add(randomUUID());
      }
      expect(set.size).toBe(100);
    });
  });
});
