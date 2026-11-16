import type { EventProps } from './store.ts';
import type { VisitPayload } from './visit.ts';

export const EVENT_NAMES = ['view', 'enter_room', 'mode_change', 'project_open', 'link_click', 'leave'] as const;
export type EventName = (typeof EVENT_NAMES)[number];

export const MAX_BODY_BYTES = 16 * 1024;
export const MAX_EVENTS = 50;
const MAX_PROPS = 16;
const MAX_PROP_TEXT = 512;
const MAX_URL_TEXT = 2048;
const MAX_SHORT_TEXT = 64;
const MAX_CLOCK_SKEW_MS = 24 * 60 * 60 * 1000;
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface EventInput {
  name: EventName;
  at: string;
  props: EventProps;
}

export interface Batch {
  visit: VisitPayload;
  events: EventInput[];
}

export type BatchResult = { ok: true; batch: Batch } | { ok: false; reason: 'invalid' | 'too_large' };

const invalid: BatchResult = { ok: false, reason: 'invalid' };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function boundedText(value: unknown, limit: number): string | null {
  return typeof value === 'string' && value.length <= limit ? value : null;
}

export function cleanText(value: unknown, limit: number): string {
  return typeof value === 'string' ? value.replaceAll('\u0000', '').slice(0, limit) : '';
}

function readVisitPayload(value: unknown): VisitPayload | null {
  if (!isRecord(value)) return null;
  const id = boundedText(value.id, 36);
  const visitorId = boundedText(value.visitorId, 36);
  const url = cleanText(value.url, MAX_URL_TEXT);
  if (!id || !visitorId || !url || !UUID_PATTERN.test(id) || !UUID_PATTERN.test(visitorId)) return null;
  return {
    id,
    visitorId,
    url,
    referrer: cleanText(value.referrer, MAX_URL_TEXT),
    language: cleanText(value.language, MAX_SHORT_TEXT),
    screen: cleanText(value.screen, MAX_SHORT_TEXT),
  };
}

function flatProps(value: unknown): EventProps {
  if (!isRecord(value)) return {};
  const props: EventProps = {};
  for (const [rawKey, item] of Object.entries(value).slice(0, MAX_PROPS)) {
    const key = cleanText(rawKey, MAX_SHORT_TEXT);
    if (!key) continue;
    if (typeof item === 'string') props[key] = cleanText(item, MAX_PROP_TEXT);
    else if (typeof item === 'number' && Number.isFinite(item)) props[key] = item;
    else if (typeof item === 'boolean') props[key] = item;
  }
  return props;
}

function eventTime(value: unknown, now: number): string {
  const at = typeof value === 'number' && Math.abs(value - now) <= MAX_CLOCK_SKEW_MS ? value : now;
  return new Date(at).toISOString();
}

function readEvent(value: unknown, now: number): EventInput | null {
  if (!isRecord(value) || !EVENT_NAMES.includes(value.name as EventName)) return null;
  return { name: value.name as EventName, at: eventTime(value.at, now), props: flatProps(value.props) };
}

export function parseBatch(body: string, now: number): BatchResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return invalid;
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.events)) return invalid;
  if (parsed.events.length > MAX_EVENTS) return { ok: false, reason: 'too_large' };
  if (parsed.events.length === 0) return invalid;
  const visit = readVisitPayload(parsed.visit);
  const events = parsed.events.map((event) => readEvent(event, now));
  if (!visit || events.some((event) => event === null)) return invalid;
  return { ok: true, batch: { visit, events: events as EventInput[] } };
}
