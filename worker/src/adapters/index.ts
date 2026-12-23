import type { RawItem } from '../types';
import { fetchBaidu } from './baidu';
import { fetchDouban, fetchDoubanMovieSoon, fetchDoubanTvSoon } from './douban';
import { fetchGitHub } from './github';
import { fetchIthomeRank, fetchIthomeRss } from './ithome';
import { fetchToutiao } from './toutiao';
import { fetchWeibo } from './weibo';
import { fetchZhihu } from './zhihu';

export type Fetcher = () => Promise<RawItem[]>;

/**
 * 可直抓的源。douyin 不在此表内 —— 由 NAS 节点推送到 /api/ingest/douyin。
 * 键与 sources.ts 里的 SourceDef.id 对应。
 */
export const FETCHERS: Record<string, Fetcher> = {
  weibo: fetchWeibo,
  zhihu: fetchZhihu,
  baidu: fetchBaidu,
  toutiao: fetchToutiao,
  ithome_rank: fetchIthomeRank,
  github: fetchGitHub,
  douban: fetchDouban,
  douban_movie_soon: fetchDoubanMovieSoon,
  douban_tv_soon: fetchDoubanTvSoon,
  ithome_rss: fetchIthomeRss,
};

/** 每 10 分钟执行一次的源 */
export const FAST_SOURCES = ['weibo', 'zhihu', 'baidu', 'toutiao', 'ithome_rank'];

/** 整点与半点额外执行的源（更新频率较低 / 请求较重） */
export const RSS_SOURCES = ['ithome_rss'];

/** 每天北京时间 00:00 执行一次的源（GitHub Trending 日榜，见 collector.ts） */
export const DAILY_SOURCES = ['github'];

/** 低频源：UTC 每 6 小时整点执行一次（北京时间 02/08/14/20 点，见 collector.ts） */
export const SLOW_SOURCES = ['douban', 'douban_movie_soon', 'douban_tv_soon'];

export { parseDouyinIngest } from './douyin';