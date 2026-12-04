// FNV-1a 32-bit hash — deterministic seed source for puzzle generation.
export function fnv1a32(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    // Math.imul keeps 32-bit multiplication exact.
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}
