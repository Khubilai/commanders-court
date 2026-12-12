export function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededPick<T>(arr: readonly T[], seed: number, offset = 0): T {
  return arr[(seed + offset * 7919) % arr.length];
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function capitalize(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

export function fmtSigned(n: number): string {
  return n > 0 ? `+${n}` : `${n}`;
}
