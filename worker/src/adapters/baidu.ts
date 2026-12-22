import type { RawItem } from '../types';
import { UA, cleanTitle, fetchJson, stripHtml, toInt, truncate } from '../util';

interface BaiduResp {
  success?: boolean;
  data?: {
    cards?: Array<{
      content?: Array<{
        word?: string;
        query?: string;
        desc?: string;
        hotScore?: string;
        url?: string;
        rawUrl?: string;
        index?: number;
        newHotName?: string;
      }>;
    }>;
  };
}

/** 百度热搜榜：top.baidu.com 页面内嵌接口 */
export async function fetchBaidu(): Promise<RawItem[]> {
  const json = await fetchJson<BaiduResp>('https://top.baidu.com/api/board?platform=pc&tab=realtime', {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
  });

  const content = json?.data?.cards?.[0]?.content ?? [];
  const items: RawItem[] = [];
  content.forEach((entry, i) => {
    const title = cleanTitle(String(entry.word ?? entry.query ?? ''));
    if (!title) return;
    const idx = toInt(entry.index);
    const desc = stripHtml(String(entry.desc ?? ''));
    items.push({
      title,
      url: String(entry.rawUrl || entry.url || `https://www.baidu.com/s?wd=${encodeURIComponent(title)}`),
      rank: (idx !== null ? idx + 1 : i + 1),
      heat: toInt(entry.hotScore),
      label: entry.newHotName ? String(entry.newHotName) : null,
      summary: desc ? truncate(desc, 120) : null,
    });
  });
  return items.slice(0, 50);
}