export type Category = 'embodied' | 'auto' | 'ai' | 'tech' | 'general';
export type CategoryFilter = 'all' | Exclude<Category, 'general'>;

export const CATEGORY_FILTERS: CategoryFilter[] = ['all', 'ai', 'tech', 'embodied', 'auto'];

/** 各平台 Adapter 产出的原始条目（标准化之前） */
export interface RawItem {
  title: string;
  url: string;
  rank?: number | null;
  heat?: number | null;
  label?: string | null;
  summary?: string | null;
  publishedAt?: string | null;
}

/** 热榜条目（标准化后） */
export interface HotItem {
  source: string;
  sourceName: string;
  board: string;
  key: string;
  title: string;
  url: string;
  rank: number | null;
  heat: number | null;
  label: string | null;
  summary: string | null;
  category: Category;
  fetchedAt: string;
  score: number;
}

/** KV: hot:source:<id> */
export interface SourceSnapshot {
  source: string;
  name: string;
  updatedAt: string;
  items: HotItem[];
}

export interface TopicSource {
  source: string;
  sourceName: string;
  rank: number | null;
  heat: number | null;
  url: string;
  label: string | null;
}

/** 跨平台聚合后的话题 */
export interface TopicItem {
  key: string;
  title: string;
  category: Category;
  score: number;
  heat: number | null;
  sources: TopicSource[];
}

/** KV: hot:category:<filter> */
export interface CategorySnapshot {
  category: CategoryFilter;
  updatedAt: string;
  items: TopicItem[];
}

/** 垂类资讯条目 */
export interface Article {
  key: string;
  source: string;
  sourceName: string;
  title: string;
  url: string;
  summary: string;
  publishedAt: string;
  category: Category;
  fetchedAt: string;
}

/** KV: feed:latest */
export interface FeedSnapshot {
  updatedAt: string;
  items: Article[];
}

export interface SourceStatus {
  id: string;
  ok: boolean;
  lastSuccessAt: string | null;
  lastAttemptAt: string | null;
  lastError: string | null;
  count: number;
}

export interface SourceDef {
  id: string;
  name: string;
  kind: 'hot' | 'article';
  board: string;
  weight: number;
  description: string;
}

export interface Env {
  DB: D1Database;
  HOT_KV: KVNamespace;
  ASSETS: Fetcher;
  INGEST_TOKEN?: string;
}