import type { FlowCard } from './summary.ts';

export const MOTION_SECONDS = 2.4;

const ease = (value: number) => 1 - (1 - value) ** 3;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;
const COUNT = /^\d[\d,]*$/;

function stage(t: number, delay: number, span: number): number {
  return ease(clamp((t - delay) / span));
}

function count(from: string | undefined, to: string, amount: number): string {
  if (!COUNT.test(to)) return to;
  const start = from && COUNT.test(from) ? Number(from.replaceAll(',', '')) : 0;
  return Math.round(lerp(start, Number(to.replaceAll(',', '')), amount)).toLocaleString('en-US');
}

export function tweenCard(from: FlowCard | null, to: FlowCard, t: number): FlowCard {
  if (t >= 1) return to;
  const records = to.records.map((record, index) => ({ ...record, value: count(from?.records[index]?.value, record.value, stage(t, 0.06 * index, 0.55)) }));
  const before = new Map(from?.days.map((day) => [day.day, day.downloads]));
  const days = to.days.map((day, index) => ({ ...day, downloads: lerp(before.get(day.day) ?? 0, day.downloads, stage(t, 0.08 + (0.32 * index) / Math.max(1, to.days.length), 0.45)) }));
  const rise = stage(t, 0.3, 0.5);
  const peak = to.peak && { ...to.peak, downloads: lerp(from?.peak?.downloads ?? to.peak.downloads, to.peak.downloads, rise), shown: lerp(from?.peak?.downloads ?? 0, to.peak.downloads, rise) };
  const shares = new Map(from?.agents.map((agent) => [agent.id, agent.share]));
  const agents = to.agents.map((agent) => ({ ...agent, share: Math.round(lerp(shares.get(agent.id) ?? 0, agent.share, stage(t, 0.3, 0.5))) }));
  const totals = new Map(from?.skills.map((skill) => [skill.name, skill]));
  const skills = to.skills.map((skill, index) => {
    const amount = stage(t, 0.32 + 0.05 * index, 0.5);
    const old = totals.get(skill.name);
    const parts = skill.parts.map((part) => ({ ...part, count: lerp(old?.parts.find((p) => p.agent === part.agent)?.count ?? 0, part.count, amount) }));
    return { ...skill, total: Math.round(lerp(old?.total ?? 0, skill.total, amount)), parts };
  });
  const finalMost = Math.max(1, ...to.skills.map((skill) => skill.total));
  const startMost = from?.skills.length ? Math.max(1, ...from.skills.map((skill) => skill.total)) : finalMost;
  const most = lerp(startMost, finalMost, stage(t, 0.32, 0.5));
  const sessions = Math.round(lerp(from?.sessions ?? 0, to.sessions, stage(t, 0.4, 0.5)));
  return { ...to, records, days, peak, agents, skills, most, sessions };
}

export interface FlowMotion {
  replay(): void;
  show(card: FlowCard | null): void;
  step(seconds: number): boolean;
  settled(): boolean;
  frame(): FlowCard | null;
}

export function createFlowMotion(): FlowMotion {
  let from: FlowCard | null = null;
  let to: FlowCard | null = null;
  let elapsed = MOTION_SECONDS;
  const frame = () => (to ? tweenCard(from, to, elapsed / MOTION_SECONDS) : null);
  return {
    replay() {
      from = null;
      elapsed = 0;
    },
    show(card) {
      if (card === to) return;
      from = to ? frame() : null;
      to = card;
      elapsed = 0;
    },
    step(seconds) {
      if (elapsed >= MOTION_SECONDS) return false;
      elapsed = Math.min(MOTION_SECONDS, elapsed + seconds);
      return true;
    },
    settled: () => elapsed >= MOTION_SECONDS,
    frame,
  };
}
