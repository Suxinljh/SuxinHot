export const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
export const MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

const TIMEOUT_MS = 9000;

export async function fetchWithTimeout(url: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchJson<T = unknown>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetchWithTimeout(url, init);
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  return (await res.json()) as T;
}

export async function fetchText(url: string, init: RequestInit = {}): Promise<string> {
  const res = await fetchWithTimeout(url, init);
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  return await res.text();
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  mdash: '—',
  ndash: '–',
  hellip: '…',
};

export function decodeEntities(input: string): string {
  return input.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (whole, entity: string) => {
    if (entity[0] === '#') {
      const code = entity[1] === 'x' || entity[1] === 'X' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? whole;
  });
}

export function stripHtml(input: string): string {
  // RSS 里的 description 常是转义后的 HTML（&lt;p&gt;...），先还原实体再去标签
  const decoded = decodeEntities(input);
  const withoutBlocks = decoded.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ');
  const withoutTags = withoutBlocks.replace(/<[^>]+>/g, ' ');
  return withoutTags.replace(/\s+/g, ' ').trim();
}

export function cleanTitle(input: string): string {
  return stripHtml(input)
    .replace(/^[#＃\s]+|[#＃\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 归一化 key：去掉空白与常见标点，小写。用于源内去重与跨平台话题合并 */
export function normalizeKey(input: string): string {
  return cleanTitle(input)
    .toLowerCase()
    .replace(/[\s#＃·:：,，。.、!！?？"'“”‘’（）()【】\[\]《》<>〈〉/\\|~`^_\-—–+*&@%$;；]/g, '');
}

/** "473 万热度" / "1.2 亿" / "12,345" → 数字 */
export function parseHeatText(text: string | null | undefined): number | null {
  if (!text) return null;
  const m = String(text).replace(/,/g, '').match(/([\d.]+)\s*(万|亿)?/);
  if (!m) return null;
  let value = parseFloat(m[1]);
  if (!Number.isFinite(value)) return null;
  if (m[2] === '万') value *= 10_000;
  if (m[2] === '亿') value *= 100_000_000;
  return Math.round(value);
}

export function toInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value);
  if (typeof value === 'string') {
    const cleaned = value.replace(/,/g, '').trim();
    if (!cleaned) return null;
    const n = parseFloat(cleaned);
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  return null;
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max).trimEnd()}…`;
}

/** 综合分：名次分 × 平台权重（跨平台加分在 aggregate 里做） */
export function rankScore(weight: number, rank: number | null): number {
  const base = rank && rank > 0 ? Math.max(8, 105 - rank * 2.5) : 50;
  return Math.round(base * weight * 10) / 10;
}