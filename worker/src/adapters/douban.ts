import type { RawItem } from '../types';
import { MOBILE_UA, cleanTitle, fetchJson, toInt, truncate } from '../util';

interface DoubanHotItem {
  id?: string | number;
  title?: string;
  rank?: number;
  rank_value?: number;
  card_subtitle?: string;
  info?: string;
  rating?: { value?: number; count?: number };
  url?: string;
}

interface DoubanHotResp {
  subject_collection_items?: DoubanHotItem[];
}

interface DoubanComingItem {
  id?: string | number;
  title?: string;
  card_subtitle?: string;
  pubdate?: string[] | string;
  wish_count?: number;
  rating?: { value?: number; count?: number };
}

interface DoubanComingResp {
  subjects?: DoubanComingItem[];
}

/**
 * 豆瓣「实时热门电影」：移动端 rexxar 内部接口（非官方开放 API，需移动端 UA + Referer）。
 * - 条目只有名次没有热度值（heat 留空，按 rank 计分）
 * - 接口给的 url 是 doubanapp 深链，网页地址用 subject id 拼
 */
export function parseDoubanHot(json: DoubanHotResp): RawItem[] {
  const list = json?.subject_collection_items ?? [];
  const items: RawItem[] = [];

  for (const raw of list) {
    const title = cleanTitle(String(raw.title ?? ''));
    const id = raw.id !== undefined && raw.id !== null ? String(raw.id).trim() : '';
    if (!title || !id) continue;

    const subtitle = String(raw.card_subtitle || raw.info || '')
      .replace(/\s+/g, ' ')
      .trim();
    const ratingValue = Number(raw.rating?.value ?? 0);
    const ratingText = Number.isFinite(ratingValue) && ratingValue > 0 ? `豆瓣 ${ratingValue.toFixed(1)}` : '';
    const summary = [subtitle, ratingText].filter(Boolean).join(' · ');

    items.push({
      title,
      url: `https://movie.douban.com/subject/${id}/`,
      rank: raw.rank ?? raw.rank_value ?? items.length + 1,
      heat: null,
      label: null,
      summary: summary ? truncate(summary, 120) : null,
    });
  }

  if (!items.length) throw new Error('douban: no items parsed');
  return items.slice(0, 20);
}

/**
 * 豆瓣「即将上映电影」/「即将播出剧集」：接口按上映/播出日期排序，没有名次，
 * 这里用列表顺序当 rank，wish_count（想看人数）当 heat，pubdate 写进摘要。
 */
export function parseDoubanComingSoon(json: DoubanComingResp, verb: string): RawItem[] {
  const list = json?.subjects ?? [];
  const items: RawItem[] = [];

  for (const raw of list) {
    const title = cleanTitle(String(raw.title ?? ''));
    const id = raw.id !== undefined && raw.id !== null ? String(raw.id).trim() : '';
    if (!title || !id) continue;

    const pubdateRaw = Array.isArray(raw.pubdate) ? raw.pubdate[0] : raw.pubdate;
    const pubdate = typeof pubdateRaw === 'string' ? pubdateRaw.trim() : '';
    const subtitle = String(raw.card_subtitle || '')
      .replace(/\s+/g, ' ')
      .trim();
    const timeText = pubdate ? `${pubdate} ${verb}` : '';
    const summary = [timeText, subtitle].filter(Boolean).join(' · ');

    items.push({
      title,
      url: `https://movie.douban.com/subject/${id}/`,
      rank: items.length + 1,
      heat: toInt(raw.wish_count),
      label: null,
      summary: summary ? truncate(summary, 120) : null,
    });
  }

  if (!items.length) throw new Error('douban coming soon: no items parsed');
  return items.slice(0, 30);
}

const DOUBAN_HEADERS = {
  'User-Agent': MOBILE_UA,
  Referer: 'https://m.douban.com/',
  Accept: 'application/json',
};

const DOUBAN_HOTEST_URL =
  'https://m.douban.com/rexxar/api/v2/subject_collection/movie_real_time_hotest/items?start=0&count=10';
const DOUBAN_MOVIE_COMING_URL = 'https://m.douban.com/rexxar/api/v2/movie/coming_soon?start=0&count=20';
const DOUBAN_TV_COMING_URL = 'https://m.douban.com/rexxar/api/v2/tv/coming_soon?start=0&count=20';

export async function fetchDouban(): Promise<RawItem[]> {
  const json = await fetchJson<DoubanHotResp>(DOUBAN_HOTEST_URL, { headers: DOUBAN_HEADERS });
  return parseDoubanHot(json);
}

export async function fetchDoubanMovieSoon(): Promise<RawItem[]> {
  const json = await fetchJson<DoubanComingResp>(DOUBAN_MOVIE_COMING_URL, { headers: DOUBAN_HEADERS });
  return parseDoubanComingSoon(json, '上映');
}

export async function fetchDoubanTvSoon(): Promise<RawItem[]> {
  const json = await fetchJson<DoubanComingResp>(DOUBAN_TV_COMING_URL, { headers: DOUBAN_HEADERS });
  return parseDoubanComingSoon(json, '开播');
}