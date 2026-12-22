import type { RawItem } from '../types';
import { UA, cleanTitle, fetchJson, parseHeatText, stripHtml, truncate } from '../util';

interface ZhihuResp {
  data?: Array<{
    card_label?: { type?: string };
    detail_text?: string;
    target?: { title?: string; url?: string; excerpt?: string };
  }>;
}

/**
 * 知乎热榜。
 * www.zhihu.com 的 v3 hot-lists 接口已要求登录态（401），改走 api.zhihu.com/topstory/hot-list（实测匿名可用）。
 */
export async function fetchZhihu(): Promise<RawItem[]> {
  const json = await fetchJson<ZhihuResp>('https://api.zhihu.com/topstory/hot-list?limit=50', {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
  });

  const items: RawItem[] = [];
  for (const entry of json?.data ?? []) {
    const target = entry.target ?? {};
    const title = cleanTitle(String(target.title ?? ''));
    if (!title) continue;
    const url = String(target.url ?? '').replace('api.zhihu.com', 'www.zhihu.com');
    const excerpt = stripHtml(String(target.excerpt ?? ''));
    items.push({
      title,
      url: url || `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(title)}`,
      rank: items.length + 1,
      heat: parseHeatText(entry.detail_text),
      label: entry.card_label?.type === 'hot' ? '热' : null,
      summary: excerpt ? truncate(excerpt, 120) : null,
    });
  }
  return items.slice(0, 50);
}