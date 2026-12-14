// Ne laisse passer que les liens http(s) : bloque javascript:, data:, etc.
export function lienSur(u) {
  if (typeof u !== 'string') return undefined;
  const v = u.trim();
  return /^https?:\/\//i.test(v) ? v : undefined;
}
