import { describe, expect, it } from 'vitest';
import { readVisit, type VisitPayload } from '../src/modules/analytics/visit.ts';
import { parseUserAgent } from '../src/modules/analytics/userAgent.ts';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const WINDOWS_CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36';
const ZALO_ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/141.0.0.0 Mobile Safari/537.36 Zalo android/12100703 ZaloTheme/light ZaloLanguage/vi';
const GOOGLEBOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

const payload = (overrides: Partial<VisitPayload> = {}): VisitPayload => ({
  id: '10000000-0000-4000-8000-000000000001',
  visitorId: '20000000-0000-4000-8000-000000000001',
  url: 'https://baodhg.id.vn/',
  referrer: '',
  language: 'vi-VN',
  screen: '390x844',
  ...overrides,
});

function request(userAgent: string, cf: Partial<IncomingRequestCfProperties> = {}): Request {
  const incoming = new Request('https://api.baodhg.id.vn/v1/analytics/collect', {
    method: 'POST',
    headers: { 'user-agent': userAgent, 'cf-connecting-ip': '113.161.1.2' },
  });
  Object.defineProperty(incoming, 'cf', { value: cf });
  return incoming;
}

describe('readVisit', () => {
  it('reads utm and zalo tags from the landing URL', () => {
    const row = readVisit(
      request(ZALO_ANDROID),
      payload({ url: 'https://baodhg.id.vn/?zarsrc=30&utm_source=zalo&utm_medium=zalo&utm_campaign=zalo' }),
    );
    expect(row).toMatchObject({
      utm_source: 'zalo',
      utm_medium: 'zalo',
      utm_campaign: 'zalo',
      zarsrc: '30',
      landing_path: '/',
      query: 'zarsrc=30&utm_source=zalo&utm_medium=zalo&utm_campaign=zalo',
    });
  });

  it('keeps the real address and the location Cloudflare resolved', () => {
    const row = readVisit(
      request(IPHONE, { country: 'VN', region: 'Ho Chi Minh', city: 'Ho Chi Minh City', timezone: 'Asia/Ho_Chi_Minh', asn: 7552, asOrganization: 'Viettel Group', colo: 'SIN' }),
      payload(),
    );
    expect(row).toMatchObject({
      ip: '113.161.1.2',
      country: 'VN',
      region: 'Ho Chi Minh',
      city: 'Ho Chi Minh City',
      timezone: 'Asia/Ho_Chi_Minh',
      asn: 7552,
      as_org: 'Viettel Group',
      colo: 'SIN',
      language: 'vi-VN',
      screen: '390x844',
    });
  });

  it('treats a referrer from the same site as no source', () => {
    expect(readVisit(request(IPHONE), payload({ referrer: 'https://www.baodhg.id.vn/library.html' })).referrer_host).toBeNull();
  });

  it('groups an outside referrer by host without www', () => {
    const row = readVisit(request(IPHONE), payload({ referrer: 'https://www.facebook.com/some/post?x=1' }));
    expect(row.referrer_host).toBe('facebook.com');
    expect(row.referrer).toBe('https://www.facebook.com/some/post?x=1');
  });

  it('leaves an empty query and missing tags as null', () => {
    const row = readVisit(request(IPHONE), payload());
    expect(row).toMatchObject({ query: null, utm_source: null, zarsrc: null, referrer: null, referrer_host: null });
  });

  it('cuts oversized text so a single visit cannot bloat the table', () => {
    const row = readVisit(request('x'.repeat(5000)), payload({ referrer: `https://a.com/${'y'.repeat(5000)}` }));
    expect(row.user_agent?.length).toBeLessThanOrEqual(512);
    expect(row.referrer?.length).toBeLessThanOrEqual(1024);
  });
});

describe('parseUserAgent', () => {
  it('reads an iPhone as mobile iOS Safari', () => {
    expect(parseUserAgent(IPHONE)).toEqual({ browser: 'Safari', os: 'iOS', device: 'mobile', isBot: false });
  });

  it('reads a Windows desktop Chrome', () => {
    expect(parseUserAgent(WINDOWS_CHROME)).toEqual({ browser: 'Chrome', os: 'Windows', device: 'desktop', isBot: false });
  });

  it('names the Zalo in-app browser', () => {
    expect(parseUserAgent(ZALO_ANDROID)).toEqual({ browser: 'Zalo', os: 'Android', device: 'mobile', isBot: false });
  });

  it('marks Googlebot and headless browsers as bots', () => {
    expect(parseUserAgent(GOOGLEBOT).isBot).toBe(true);
    expect(parseUserAgent(WINDOWS_CHROME.replace('Chrome/', 'HeadlessChrome/')).isBot).toBe(true);
    expect(parseUserAgent('').isBot).toBe(true);
  });
});
