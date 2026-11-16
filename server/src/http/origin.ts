const LOCAL_DEV = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export function allowedOrigins(list: string): string[] {
  return list
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function isAllowedOrigin(origin: string, list: string): boolean {
  if (!origin) return false;
  const allowed = allowedOrigins(list);
  return allowed.includes(origin) || (allowed.includes('http://localhost') && LOCAL_DEV.test(origin));
}
