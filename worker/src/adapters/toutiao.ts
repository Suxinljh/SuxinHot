import type { RawItem } from '../types';
import { UA, cleanTitle, fetchJson, toInt } from '../util';

interface ToutiaoResp {
  data?: Array<{
    Title?: string;
    HotValue?: string;
    ClusterIdStr?: string;
    Label?: string;
  }>;
}

const LABEL_TEXT: Record<string, string> = {
  hot: '热',
  new: '新',
  boom: '爆',
  realtime: '热点',
  feibiao: '飞',
};

/** 今日头条热榜：hot-event/hot-board */
export async function fetchToutiao(): Promise<RawItem[]> {
  const json = await fetchJson<ToutiaoResp>('https://www.toutiao.com/hot-event/hot-board/?origin=toutiao_pc', {
    headers: { 'User-Agent': UA, Referer: 'https://www.toutiao.com/', Accept: 'application/json' },
  });

  const items: RawItem[] = [];
  for (const entry of json?.data ?? []) {
    const title = cleanTitle(String(entry.Title ?? ''));
    if (!title) continue;
    items.push({
      title,
      url: entry.ClusterIdStr
        ? `https://www.toutiao.com/trending/${entry.ClusterIdStr}/`
        : `https://so.toutiao.com/search?keyword=${encodeURIComponent(title)}`,
      rank: items.length + 1,
      heat: toInt(entry.HotValue),
      label: entry.Label ? (LABEL_TEXT[entry.Label] ?? entry.Label) : null,
    });
  }
  return items.slice(0, 50);
}