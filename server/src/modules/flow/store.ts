import { defaultFetch, restClient, type SupabaseConfig } from '../../supabase/rest.ts';

export const FLOW_SNAPSHOTS_KEPT = 48;

export interface NpmDay {
  day: string;
  downloads: number;
}

export interface NpmSummary {
  total: number;
  last30: number;
  since: string | null;
  weeks: { week: string; downloads: number }[];
}

export interface Achievement {
  id: string;
  happened_on: string;
  project: string;
  title: string;
  metric: string | null;
  value: number | null;
  unit: string | null;
  link: string | null;
}

export type AchievementInput = Omit<Achievement, 'id'>;

export interface FlowStore {
  saveDownloads(pkg: string, days: NpmDay[]): Promise<void>;
  latestDownloadDay(pkg: string): Promise<string | null>;
  npmSummary(pkg: string): Promise<NpmSummary>;
  npmDays(pkg: string, limit: number): Promise<NpmDay[]>;
  npmBest(pkg: string): Promise<NpmDay | null>;
  saveSnapshot(body: unknown): Promise<void>;
  latestSnapshot(): Promise<unknown | null>;
  listAchievements(limit: number): Promise<Achievement[]>;
  addAchievement(input: AchievementInput): Promise<Achievement>;
  updateAchievement(id: string, patch: Partial<AchievementInput>): Promise<Achievement | null>;
  removeAchievement(id: string): Promise<boolean>;
}

const byNewest = (a: Achievement, b: Achievement) => b.happened_on.localeCompare(a.happened_on);

export function flowMemoryStore(): FlowStore & { downloads: Map<string, number>; snapshots: unknown[]; achievements: Achievement[] } {
  const downloads = new Map<string, number>();
  const snapshots: unknown[] = [];
  const achievements: Achievement[] = [];
  return {
    downloads,
    snapshots,
    achievements,
    async saveDownloads(_pkg, days) {
      for (const day of days) downloads.set(day.day, day.downloads);
    },
    async latestDownloadDay() {
      return [...downloads.keys()].sort().at(-1) ?? null;
    },
    async npmSummary() {
      const days = [...downloads.entries()].sort(([a], [b]) => a.localeCompare(b));
      const total = days.reduce((sum, [, n]) => sum + n, 0);
      return { total, last30: days.slice(-30).reduce((sum, [, n]) => sum + n, 0), since: days.find(([, n]) => n > 0)?.[0] ?? null, weeks: [] };
    },
    async npmDays(_pkg, limit) {
      return [...downloads.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-limit).map(([day, n]) => ({ day, downloads: n }));
    },
    async npmBest() {
      const [best] = [...downloads.entries()].filter(([, n]) => n > 0).sort(([a, x], [b, y]) => y - x || a.localeCompare(b));
      return best ? { day: best[0], downloads: best[1] } : null;
    },
    async saveSnapshot(body) {
      snapshots.unshift(structuredClone(body));
      snapshots.splice(FLOW_SNAPSHOTS_KEPT);
    },
    async latestSnapshot() {
      return snapshots[0] ? structuredClone(snapshots[0]) : null;
    },
    async listAchievements(limit) {
      return [...achievements].sort(byNewest).slice(0, limit).map((a) => ({ ...a }));
    },
    async addAchievement(input) {
      const row = { id: crypto.randomUUID(), ...input };
      achievements.push(row);
      return { ...row };
    },
    async updateAchievement(id, patch) {
      const row = achievements.find((a) => a.id === id);
      if (!row) return null;
      Object.assign(row, patch);
      return { ...row };
    },
    async removeAchievement(id) {
      const at = achievements.findIndex((a) => a.id === id);
      if (at < 0) return false;
      achievements.splice(at, 1);
      return true;
    },
  };
}

const ACHIEVEMENT_COLUMNS = 'id,happened_on,project,title,metric,value,unit,link';

export function flowSupabaseStore(config: SupabaseConfig, fetcher: typeof fetch = defaultFetch): FlowStore {
  const call = restClient(config, fetcher);
  const rows = async <T>(response: Response) => (await response.json()) as T[];
  return {
    async saveDownloads(pkg, days) {
      if (!days.length) return;
      await (await call('rpc/npm_downloads_save', { body: { batch: { package: pkg, days } } })).arrayBuffer();
    },
    async latestDownloadDay(pkg) {
      const found = await rows<{ day: string }>(await call(`npm_downloads?select=day&package=eq.${encodeURIComponent(pkg)}&order=day.desc&limit=1`));
      return found[0]?.day ?? null;
    },
    async npmSummary(pkg) {
      return (await (await call('rpc/npm_summary', { body: { pkg } })).json()) as NpmSummary;
    },
    async npmDays(pkg, limit) {
      const found = await rows<NpmDay>(await call(`npm_downloads?select=day,downloads&package=eq.${encodeURIComponent(pkg)}&order=day.desc&limit=${Math.max(1, Math.floor(limit))}`));
      return found.reverse();
    },
    async npmBest(pkg) {
      const found = await rows<NpmDay>(await call(`npm_downloads?select=day,downloads&package=eq.${encodeURIComponent(pkg)}&downloads=gt.0&order=downloads.desc,day.asc&limit=1`));
      return found[0] ?? null;
    },
    async saveSnapshot(body) {
      await (await call('rpc/flow_snapshot_save', { body: { snapshot: body } })).arrayBuffer();
    },
    async latestSnapshot() {
      const found = await rows<{ body: unknown }>(await call('flow_snapshots?select=body&order=taken_at.desc,id.desc&limit=1'));
      return found[0]?.body ?? null;
    },
    async listAchievements(limit) {
      return rows<Achievement>(await call(`achievements?select=${ACHIEVEMENT_COLUMNS}&order=happened_on.desc,created_at.desc&limit=${Math.max(1, Math.floor(limit))}`));
    },
    async addAchievement(input) {
      const [row] = await rows<Achievement>(await call(`achievements?select=${ACHIEVEMENT_COLUMNS}`, { body: input, prefer: 'return=representation' }));
      return row!;
    },
    async updateAchievement(id, patch) {
      const [row] = await rows<Achievement>(await call(`achievements?id=eq.${encodeURIComponent(id)}&select=${ACHIEVEMENT_COLUMNS}`, { method: 'PATCH', body: patch, prefer: 'return=representation' }));
      return row ?? null;
    },
    async removeAchievement(id) {
      const removed = await rows<{ id: string }>(await call(`achievements?id=eq.${encodeURIComponent(id)}&select=id`, { method: 'DELETE', prefer: 'return=representation' }));
      return removed.length > 0;
    },
  };
}
