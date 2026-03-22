/**
 * UUID v4 generation (pure JS). No native module dependency — works without
 * react-native-get-random-values. Produces valid 8-4-4-4-12 format for Postgres uuid type.
 */
const hex = (n: number, len: number): string =>
  Math.floor(n).toString(16).padStart(len, '0').slice(-len);

const r = (): number => (Math.random() * 0x100000000) >>> 0;

export function randomUUID(): string {
  const a = r();
  const b = r();
  const c = r();
  const d = r();
  const e = r();
  return [
    hex(a, 8),
    hex(b >>> 16, 4),
    '4' + hex((b >>> 4) & 0x0fff, 3),
    hex((c & 0x3fff) | 0x8000, 4),
    hex(c >>> 16, 4) + hex(d, 8),
  ].join('-');
}
