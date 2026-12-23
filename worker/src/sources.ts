import type { SourceDef } from './types';

/** 热榜源（参与跨平台聚合，权重用于综合分） */
export const HOT_SOURCES: SourceDef[] = [
  { id: 'weibo', name: '微博', kind: 'hot', board: 'realtime', weight: 1.0, description: '微博热搜榜' },
  { id: 'douyin', name: '抖音', kind: 'hot', board: 'hot', weight: 1.0, description: '抖音热点榜（NAS 节点推送）' },
  { id: 'zhihu', name: '知乎', kind: 'hot', board: 'total', weight: 0.9, description: '知乎热榜' },
  { id: 'toutiao', name: '头条', kind: 'hot', board: 'hot', weight: 0.9, description: '今日头条热榜' },
  { id: 'baidu', name: '百度', kind: 'hot', board: 'realtime', weight: 0.85, description: '百度热搜榜' },
  { id: 'ithome_rank', name: 'IT之家', kind: 'hot', board: 'day-rank', weight: 0.85, description: 'IT之家日榜' },
  { id: 'github', name: 'GitHub', kind: 'hot', board: 'trending', weight: 0.95, description: 'GitHub Trending 日榜' },
  { id: 'douban', name: '豆瓣', kind: 'hot', board: 'movie-real-time-hotest', weight: 0.65, description: '豆瓣实时热门电影' },
  { id: 'douban_movie_soon', name: '豆瓣待映', kind: 'hot', board: 'movie-coming-soon', weight: 0.55, description: '豆瓣即将上映电影（按日期，想看数作热度）' },
  { id: 'douban_tv_soon', name: '豆瓣待播', kind: 'hot', board: 'tv-coming-soon', weight: 0.55, description: '豆瓣即将播出剧集（按日期，想看数作热度）' },
];

/** 垂类资讯源（进入 feed 流） */
export const ARTICLE_SOURCES: SourceDef[] = [
  { id: 'ithome_rss', name: 'IT之家', kind: 'article', board: 'news', weight: 0.8, description: 'IT之家 RSS 全文流' },
];

export const ALL_SOURCES: SourceDef[] = [...HOT_SOURCES, ...ARTICLE_SOURCES];

export function getSourceDef(id: string): SourceDef | undefined {
  return ALL_SOURCES.find((s) => s.id === id);
}