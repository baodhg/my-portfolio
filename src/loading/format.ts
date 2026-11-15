const UNKNOWN = '—';

export function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes)) return UNKNOWN;
  if (bytes < 1000) return `${Math.round(bytes)} B`;
  if (bytes < 1_000_000) return `${Math.round(bytes / 1000)} KB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

export function formatRate(bytesPerSecond: number): string {
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return UNKNOWN;
  return `${(bytesPerSecond / 1_000_000).toFixed(1)} MB/s`;
}

export function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return UNKNOWN;
  if (seconds < 1) return '<1 s';
  const whole = Math.ceil(seconds);
  if (whole < 60) return `~${whole} s`;
  return `~${Math.floor(whole / 60)} min ${whole % 60} s`;
}

export function formatPercent(fraction: number): string {
  if (fraction >= 1) return '100';
  return String(Math.max(0, Math.floor(fraction * 100)));
}

export function shortGpuName(renderer: string): string {
  const angle = /^ANGLE \((.*)\)$/.exec(renderer.trim());
  const inner = angle?.[1];
  const device = inner ? (inner.split(', ')[1] ?? inner) : renderer;
  return device
    .replace(/^ANGLE \w+ Renderer: /, '')
    .replace(/\s*\(0x[0-9a-f]+\).*$/i, '')
    .replace(/\s+(Direct3D|OpenGL|Vulkan|Metal)\b.*$/i, '')
    .trim();
}
