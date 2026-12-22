import type { RawItem } from '../types';
import { cleanTitle, toInt, truncate } from '../util';

export const DOUYIN_MAX_ITEMS = 100;
export const DOUYIN_MAX_TITLE = 200;

/**
 * 解析 NAS 节点推送到 /api/ingest/douyin 的 payload。
 * 约定格式：
 * {
 *   "fetchedAt": "2026-12-22T09:00:00Z",   // 可选
 *   "items": [{ "title": "xxx", "heat": 123, "rank": 1, "url": "https://...", "label": "热", "summary": "..." }]
 * }
 */
export function parseDouyinIngest(body: unknown, nowIso: string): { fetchedAt: string; items: RawItem[] } {
  if (!body || typeof body !== 'object') throw new Error('payload must be a JSON object');
  const data = body as Record<string, unknown>;
  const rawItems = data.items;
  if (!Array.isArray(rawItems)) throw new Error('payload.items must be an array');
  if (rawItems.length === 0) throw new Error('payload.items is empty');
  if (rawItems.length > DOUYIN_MAX_ITEMS) throw new Error(`payload.items exceeds ${DOUYIN_MAX_ITEMS}`);

  let fetchedAt = nowIso;
  if (typeof data.fetchedAt === 'string') {
    const d = new Date(data.fetchedAt);
    if (!Number.isNaN(d.getTime())) fetchedAt = d.toISOString();
  }

  const seen = new Set<string>();
  const items: RawItem[] = [];
  rawItems.forEach((entry, i) => {
    if (!entry || typeof entry !== 'object') throw new Error(`items[${i}] must be an object`);
    const raw = entry as Record<string, unknown>;
    if (typeof raw.title !== 'string') throw new Error(`items[${i}].title must be a string`);
    const title = cleanTitle(raw.title);
    if (!title) throw new Error(`items[${i}].title is empty`);
    if (title.length > DOUYIN_MAX_TITLE) throw new Error(`items[${i}].title too long`);
    if (seen.has(title)) return;
    seen.add(title);

    let url = `https://www.douyin.com/search/${encodeURIComponent(title)}`;
    if (typeof raw.url === 'string' && /^https?:\/\//i.test(raw.url)) url = raw.url;

    items.push({
      title,
      url,
      rank: toInt(raw.rank) ?? items.length + 1,
      heat: toInt(raw.heat),
      label: typeof raw.label === 'string' && raw.label ? truncate(raw.label, 8) : null,
      summary: typeof raw.summary === 'string' && raw.summary ? truncate(raw.summary, 120) : null,
    });
  });

  if (!items.length) throw new Error('no valid items');
  return { fetchedAt, items };
}