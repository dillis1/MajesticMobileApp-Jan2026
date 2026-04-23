jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  multiRemove: jest.fn(),
}));

import { parseJsonb } from '../LabResultsService';

describe('parseJsonb', () => {
  it('returns fallback for null', () => {
    expect(parseJsonb(null, [])).toEqual([]);
    expect(parseJsonb(undefined, { suggestions: [] })).toEqual({ suggestions: [] });
  });

  it('parses JSON string', () => {
    expect(parseJsonb('[1,2,3]', [])).toEqual([1, 2, 3]);
    expect(parseJsonb('{"suggestions":[]}', { suggestions: [{} as any] })).toEqual({
      suggestions: [],
    });
  });

  it('returns fallback for malformed JSON string', () => {
    expect(parseJsonb('not-json', { suggestions: [] })).toEqual({ suggestions: [] });
    expect(parseJsonb('{bad', 'fallback')).toBe('fallback');
  });

  it('passes through parsed objects and arrays', () => {
    const obj = { suggestions: [{ original_name: 'x' }] };
    expect(parseJsonb(obj, { suggestions: [] })).toBe(obj);
    const arr = [{ name: 'a' }];
    expect(parseJsonb(arr, [])).toBe(arr);
  });
});
