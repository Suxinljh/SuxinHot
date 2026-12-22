import type { RawItem } from '../types';
import { UA, cleanTitle, fetchJson, toInt } from '../util';

interface WeiboResp {
  ok?: number;
  data?: { realtime?: Array<Record<string, unknown>> };
}

/** 微博热搜榜：weibo.com/ajax/side/hotSearch（需带 Referer 与 XHR 头） */
export async function fetchWeibo(): Promise<RawItem[]> {
  const json = await fetchJson<WeiboResp>('https://weibo.com/ajax/side/hotSearch', {
    headers: {
      'User-Agent': UA,
      Referer: 'https://weibo.com/',
      Accept: 'application/json, text/plain, */*',
      'X-Requested-With': 'XMLHttpRequest',
    },
  });

  const list = json?.data?.realtime ?? [];
  const items: RawItem[] = [];
  for (const raw of list) {
    const word = cleanTitle(String(raw.word ?? raw.note ?? ''));
    if (!word) continue;
    const label = raw.label_name ? String(raw.label_name) : null;
    if (raw.is_ad || label === '商' || label === '推荐') continue;
    items.push({
      title: word,
      url: `https://s.weibo.com/weibo?q=${encodeURIComponent(`#${word}#`)}`,
      rank: toInt(raw.realpos) ?? items.length + 1,
      heat: toInt(raw.num),
      label,
    });
  }
  return items.slice(0, 60);
}