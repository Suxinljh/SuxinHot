import { classify } from './classify';
import type {
  Article,
  CategorySnapshot,
  Env,
  FeedSnapshot,
  HotItem,
  RawItem,
  SourceDef,
  SourceSnapshot,
  SourceStatus,
} from './types';
import { ALL_SOURCES } from './sources';
import { cleanTitle, normalizeKey, rankScore } from './util';

/** 旧版整体状态 key（仅在清理时保留说明）；每个源的状态现在单独存 status:<id>，避免并发读改写丢更新 */
export const LEGACY_STATUS_KEY = 'meta:sources';

export async function getStatus(env: Env, id: string): Promise<SourceStatus | null> {
  return await env.HOT_KV.get<SourceStatus>(`status:${id}`, 'json');
}

export function normalizeHotItem(def: SourceDef, raw: RawItem, index: number, fetchedAt: string): HotItem {
  const title = cleanTitle(raw.title);
  const summary = raw.summary ? raw.summary.trim() : null;
  const rank = raw.rank ?? index + 1;
  return {
    source: def.id,
    sourceName: def.name,
    board: def.board,
    key: normalizeKey(title),
    title,
    url: raw.url,
    rank,
    heat: raw.heat ?? null,
    label: raw.label ?? null,
    summary: summary || null,
    category: classify(`${title} ${summary ?? ''}`),
    fetchedAt,
    score: rankScore(def.weight, rank),
  };
}

export function normalizeArticle(def: SourceDef, raw: RawItem, fetchedAt: string): Article {
  const title = cleanTitle(raw.title);
  const summary = raw.summary ? raw.summary.trim() : '';
  return {
    key: normalizeKey(title),
    source: def.id,
    sourceName: def.name,
    title,
    url: raw.url,
    summary,
    publishedAt: raw.publishedAt ?? fetchedAt,
    category: classify(`${title} ${summary}`),
    fetchedAt,
  };
}

export async function getSourceSnapshot(env: Env, id: string): Promise<SourceSnapshot | null> {
  return await env.HOT_KV.get<SourceSnapshot>(`hot:source:${id}`, 'json');
}

export async function getCategorySnapshot(env: Env, category: string): Promise<CategorySnapshot | null> {
  return await env.HOT_KV.get<CategorySnapshot>(`hot:category:${category}`, 'json');
}

export async function getFeed(env: Env): Promise<FeedSnapshot | null> {
  return await env.HOT_KV.get<FeedSnapshot>('feed:latest', 'json');
}

/** 读取所有源的状态（每个源一个 key，避免并发写入互相覆盖） */
export async function getStatusMap(env: Env): Promise<Record<string, SourceStatus>> {
  const pairs = await Promise.all(
    ALL_SOURCES.map(async (source) => [source.id, await getStatus(env, source.id)] as const),
  );
  const map: Record<string, SourceStatus> = {};
  for (const [id, status] of pairs) {
    if (status) map[id] = status;
  }
  return map;
}

/** 热榜快照写入 D1：upsert 当前条目 + 追加名次快照 */
export async function persistHotItems(env: Env, snapshot: SourceSnapshot): Promise<void> {
  const stmts: D1PreparedStatement[] = [];
  for (const it of snapshot.items) {
    stmts.push(
      env.DB.prepare(
        `INSERT INTO items (kind, source, board, item_key, title, url, summary, category, rank, heat, published_at, first_seen_at, last_seen_at)
         VALUES ('hot', ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
         ON CONFLICT(source, board, item_key) DO UPDATE SET
           title = excluded.title,
           url = excluded.url,
           summary = excluded.summary,
           category = excluded.category,
           rank = excluded.rank,
           heat = excluded.heat,
           last_seen_at = excluded.last_seen_at`,
      ).bind(
        it.source,
        it.board,
        it.key,
        it.title,
        it.url,
        it.summary,
        it.category,
        it.rank,
        it.heat,
        snapshot.updatedAt,
        snapshot.updatedAt,
      ),
      env.DB.prepare(
        `INSERT INTO snapshots (source, board, item_key, rank, heat, fetched_at) VALUES (?, ?, ?, ?, ?, ?)`,
      ).bind(it.source, it.board, it.key, it.rank, it.heat, snapshot.updatedAt),
    );
  }
  if (stmts.length) await env.DB.batch(stmts);
}

export async function persistArticles(env: Env, articles: Article[]): Promise<void> {
  if (!articles.length) return;
  const stmts = articles.map((a) =>
    env.DB.prepare(
      `INSERT INTO items (kind, source, board, item_key, title, url, summary, category, published_at, first_seen_at, last_seen_at)
       VALUES ('article', ?, 'news', ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(source, board, item_key) DO UPDATE SET
         title = excluded.title,
         summary = excluded.summary,
         category = excluded.category,
         published_at = excluded.published_at,
         last_seen_at = excluded.last_seen_at`,
    ).bind(a.source, a.key, a.title, a.url, a.summary, a.category, a.publishedAt, a.fetchedAt, a.fetchedAt),
  );
  await env.DB.batch(stmts);
}

/** 抓取成功：记录状态并刷新 KV + D1 */
export async function recordSuccess(env: Env, id: string, count: number, nowIso: string): Promise<void> {
  const status: SourceStatus = {
    id,
    ok: true,
    lastSuccessAt: nowIso,
    lastAttemptAt: nowIso,
    lastError: null,
    count,
  };
  await Promise.allSettled([
    env.HOT_KV.put(`status:${id}`, JSON.stringify(status)),
    env.DB.prepare(
      `INSERT INTO source_status (source, ok, last_success_at, last_attempt_at, last_error, item_count, updated_at)
       VALUES (?, 1, ?, ?, NULL, ?, ?)
       ON CONFLICT(source) DO UPDATE SET
         ok = 1, last_success_at = excluded.last_success_at, last_attempt_at = excluded.last_attempt_at,
         last_error = NULL, item_count = excluded.item_count, updated_at = excluded.updated_at`,
    )
      .bind(id, nowIso, nowIso, count, nowIso)
      .run(),
  ]);
}

/** 抓取失败：保留上一次成功时间，只更新失败原因 */
export async function recordFailure(env: Env, id: string, error: string, nowIso: string): Promise<void> {
  const prev = await getStatus(env, id);
  const status: SourceStatus = {
    id,
    ok: false,
    lastSuccessAt: prev?.lastSuccessAt ?? null,
    lastAttemptAt: nowIso,
    lastError: error.slice(0, 300),
    count: prev?.count ?? 0,
  };
  await Promise.allSettled([
    env.HOT_KV.put(`status:${id}`, JSON.stringify(status)),
    env.DB.prepare(
      `INSERT INTO source_status (source, ok, last_success_at, last_attempt_at, last_error, item_count, updated_at)
       VALUES (?, 0, ?, ?, ?, ?, ?)
       ON CONFLICT(source) DO UPDATE SET
         ok = 0, last_attempt_at = excluded.last_attempt_at, last_error = excluded.last_error, updated_at = excluded.updated_at`,
    )
      .bind(id, status.lastSuccessAt, nowIso, status.lastError, status.count, nowIso)
      .run(),
  ]);
}

/** 合并写入 feed:latest（按 url 去重，按发布时间倒序，保留最近 150 条） */
export async function saveFeed(env: Env, incoming: Article[], nowIso: string): Promise<FeedSnapshot> {
  const existing = await getFeed(env);
  const byUrl = new Map<string, Article>();
  for (const a of existing?.items ?? []) byUrl.set(a.url, a);
  for (const a of incoming) byUrl.set(a.url, a);
  const items = [...byUrl.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 150);
  const snapshot: FeedSnapshot = { updatedAt: nowIso, items };
  await env.HOT_KV.put('feed:latest', JSON.stringify(snapshot));
  try {
    await persistArticles(env, incoming);
  } catch (err) {
    console.error('[store] persistArticles failed', err);
  }
  return snapshot;
}

/** 清理 7 天前的快照明细 */
export async function pruneSnapshots(env: Env, now: Date): Promise<void> {
  const cutoff = new Date(now.getTime() - 7 * 24 * 3600 * 1000).toISOString();
  await env.DB.prepare(`DELETE FROM snapshots WHERE fetched_at < ?`).bind(cutoff).run();
}