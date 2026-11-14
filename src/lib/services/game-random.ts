/** Mulberry32: reproducible gameplay randomness. Visual effects use a separate stream. */
export function seededRandom(seed: number): () => number {
 let value = seed >>> 0;
 return () => {
  value = (value + 0x6d2b79f5) >>> 0;
  let n = Math.imul(value ^ (value >>> 15), 1 | value);
  n ^= n + Math.imul(n ^ (n >>> 7), 61 | n);
  return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
 };
}
export function mixSeed(seed: number, index: number): number {
 let value = (seed ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0;
 value = Math.imul(value ^ (value >>> 16), 0x85ebca6b);
 return (value ^ (value >>> 13)) >>> 0;
}
