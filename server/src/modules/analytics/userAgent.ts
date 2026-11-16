export interface UserAgentInfo {
  browser: string;
  os: string;
  device: 'mobile' | 'tablet' | 'desktop' | 'bot';
  isBot: boolean;
}

const BOT_PATTERN =
  /bot\b|bot\/|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|mediapartners|curl\/|wget\/|python-requests|go-http-client|node-fetch|axios\/|okhttp|java\//i;

const BROWSERS: readonly (readonly [RegExp, string])[] = [
  [/Zalo/i, 'Zalo'],
  [/FBAN|FBAV|FB_IAB/, 'Facebook'],
  [/Instagram/, 'Instagram'],
  [/Edg(A|iOS)?\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/SamsungBrowser/, 'Samsung Internet'],
  [/CocCoc|coc_coc/i, 'Coc Coc'],
  [/CriOS|Chrome\//, 'Chrome'],
  [/FxiOS|Firefox\//, 'Firefox'],
  [/Version\/[\d.]+.*Safari/, 'Safari'],
];

const SYSTEMS: readonly (readonly [RegExp, string])[] = [
  [/iPhone|iPad|iPod/, 'iOS'],
  [/Android/, 'Android'],
  [/Windows/, 'Windows'],
  [/CrOS/, 'ChromeOS'],
  [/Mac OS X|Macintosh/, 'macOS'],
  [/Linux/, 'Linux'],
];

function firstMatch(text: string, table: readonly (readonly [RegExp, string])[]): string {
  return table.find(([pattern]) => pattern.test(text))?.[1] ?? 'other';
}

export function parseUserAgent(userAgent: string): UserAgentInfo {
  const isBot = userAgent.trim() === '' || BOT_PATTERN.test(userAgent);
  const tablet = /iPad|Tablet/.test(userAgent) || (/Android/.test(userAgent) && !/Mobile/.test(userAgent));
  const mobile = /Mobi|iPhone|iPod/.test(userAgent);
  return {
    browser: firstMatch(userAgent, BROWSERS),
    os: firstMatch(userAgent, SYSTEMS),
    device: isBot ? 'bot' : tablet ? 'tablet' : mobile ? 'mobile' : 'desktop',
    isBot,
  };
}
