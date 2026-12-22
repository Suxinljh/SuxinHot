import type { RawItem } from '../types';
import { UA, decodeEntities, fetchText, stripHtml, toInt, truncate } from '../util';

/**
 * GitHub Trending（daily 全语言）。
 * GitHub 没有官方 Trending API，页面是服务端渲染 HTML（article.Box-row），这里直接解析。
 */
export function parseGitHubTrending(html: string): RawItem[] {
  const chunks = html.split(/<article[^>]*class="[^"]*\bBox-row\b[^"]*"[^>]*>/).slice(1);
  const items: RawItem[] = [];

  for (const chunk of chunks) {
    const row = chunk.split('</article>')[0];
    const repoMatch = row.match(/<h2[^>]*>[\s\S]*?<a[^>]*href="\/([^"/]+\/[^"/]+)"/);
    if (!repoMatch) continue;
    const repo = decodeEntities(repoMatch[1]).replace(/\s+/g, '');
    if (!repo.includes('/')) continue;

    const descMatch = row.match(/<p[^>]*class="[^"]*\bcol-9\b[^"]*"[^>]*>([\s\S]*?)<\/p>/);
    const desc = descMatch ? stripHtml(descMatch[1]) : '';
    const lang = row.match(/itemprop="programmingLanguage"[^>]*>([^<]+)</)?.[1]?.trim() ?? null;
    const starsToday = toInt(row.match(/([\d,]+)\s+stars\s+today/i)?.[1] ?? null);

    const summaryParts = [lang, starsToday !== null ? `今日 +${starsToday} star` : null, desc].filter(Boolean);
    items.push({
      title: repo,
      url: `https://github.com/${repo}`,
      rank: items.length + 1,
      heat: starsToday,
      label: lang,
      summary: summaryParts.length ? truncate(summaryParts.join(' · '), 160) : null,
    });
  }

  if (!items.length) throw new Error('github trending: no repositories parsed');
  return items.slice(0, 30);
}

export async function fetchGitHub(): Promise<RawItem[]> {
  const html = await fetchText('https://github.com/trending?since=daily', {
    headers: { 'User-Agent': UA, Accept: 'text/html' },
  });
  return parseGitHubTrending(html);
}