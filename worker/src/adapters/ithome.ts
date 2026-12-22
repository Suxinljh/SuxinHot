import type { RawItem } from '../types';
import { MOBILE_UA, UA, cleanTitle, decodeEntities, fetchText, stripHtml, truncate } from '../util';

/** IT之家日榜（m.ithome.com/rankm 服务端渲染的 HTML，取「日榜」区块） */
export function parseIthomeRank(html: string): RawItem[] {
  // 页面顶部有 tab 导航也带 data-rank-type，这里必须匹配 rank-name 列表区块本身
  const start = html.indexOf('class="rank-name" data-rank-type="day-rank"');
  if (start < 0) throw new Error('ithome rank: day-rank block not found');
  const tail = html.slice(start);
  const next = tail.indexOf('class="rank-name"', 30);
  const block = next > 0 ? tail.slice(0, next) : tail;

  const re =
    /<a href="(https:\/\/m\.ithome\.com\/html\/\d+\.htm)"[^>]*>[\s\S]*?<span class="rank-num">(\d+)<\/span>[\s\S]*?<p class="plc-title">([\s\S]*?)<\/p>/g;

  const items: RawItem[] = [];
  for (const m of block.matchAll(re)) {
    const title = cleanTitle(m[3]);
    if (!title) continue;
    items.push({
      title,
      url: m[1],
      rank: Number(m[2]) || items.length + 1,
      heat: null,
      label: null,
    });
  }
  if (!items.length) throw new Error('ithome rank: no items parsed');
  return items.slice(0, 30);
}

export async function fetchIthomeRank(): Promise<RawItem[]> {
  const html = await fetchText('https://m.ithome.com/rankm/', {
    headers: { 'User-Agent': MOBILE_UA, Accept: 'text/html' },
  });
  return parseIthomeRank(html);
}

interface RssEntry {
  title: string;
  link: string;
  description: string;
  pubDate: string;
}

function rssTag(block: string, name: string): string {
  const m = block.match(new RegExp(`<${name}>([\\s\\S]*?)<\\/${name}>`));
  if (!m) return '';
  return m[1].replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, '$1').trim();
}

/** IT之家 RSS 全文流（垂类资讯） */
export function parseIthomeRss(xml: string): RawItem[] {
  const blocks = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  const entries: RssEntry[] = blocks.map((b) => ({
    title: cleanTitle(decodeEntities(rssTag(b, 'title'))),
    link: rssTag(b, 'link'),
    description: rssTag(b, 'description'),
    pubDate: rssTag(b, 'pubDate'),
  }));

  const seen = new Set<string>();
  const items: RawItem[] = [];
  for (const e of entries) {
    if (!e.title || !e.link || seen.has(e.link)) continue;
    seen.add(e.link);
    const parsed = new Date(e.pubDate);
    const summary = stripHtml(e.description);
    items.push({
      title: e.title,
      url: e.link,
      summary: summary ? truncate(summary, 160) : null,
      publishedAt: Number.isNaN(parsed.getTime()) ? null : parsed.toISOString(),
    });
  }
  if (!items.length) throw new Error('ithome rss: no items parsed');
  return items.slice(0, 60);
}

export async function fetchIthomeRss(): Promise<RawItem[]> {
  const xml = await fetchText('https://www.ithome.com/rss/', {
    headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml, text/xml' },
  });
  return parseIthomeRss(xml);
}