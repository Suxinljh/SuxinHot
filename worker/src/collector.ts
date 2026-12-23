import { DAILY_SOURCES, FAST_SOURCES, FETCHERS, RSS_SOURCES, SLOW_SOURCES } from './adapters';
import { rebuildCategorySnapshots } from './aggregate';
import { getSourceDef } from './sources';
import { getStatus, normalizeArticle, normalizeHotItem, persistHotItems, pruneSnapshots, recordFailure, recordSuccess, saveFeed } from './store';
import type { Env, SourceSnapshot, SourceStatus } from './types';

const CST_OFFSET_MS = 8 * 60 * 60 * 1000;

/** 把时间换算成北京时间（UTC+8）的 YYYY-MM-DD */
function cstDate(date: Date): string {
  return new Date(date.getTime() + CST_OFFSET_MS).toISOString().slice(0, 10);
}

const HOUR_MS = 60 * 60 * 1000;

/**
 * GitHub Trending 每天北京时间 00:00 抓取一次；
 * 若当次失败，在 00:00–00:50 内每 10 分钟重试，直到当天成功。
 */
export function shouldCollectGitHub(now: Date, lastStatus: Pick<SourceStatus, 'lastSuccessAt'> | null): boolean {
  const cst = new Date(now.getTime() + CST_OFFSET_MS);
  if (cst.getUTCHours() !== 0) return false;
  const minute = cst.getUTCMinutes();
  if (minute === 0) return true;
  if (minute > 50 || minute % 10 !== 0) return false;
  const succeededToday = lastStatus?.lastSuccessAt ? cstDate(new Date(lastStatus.lastSuccessAt)) === cstDate(now) : false;
  return !succeededToday;
}

/**
 * 低频源（豆瓣）：每个 UTC 6 小时整点窗口（北京时间 02/08/14/20 点）抓一次；
 * 窗口内失败时每 10 分钟重试，成功一次后直到下一个窗口不再抓。
 */
export function shouldCollectSlow(now: Date, lastStatus: Pick<SourceStatus, 'lastSuccessAt'> | null): boolean {
  if (now.getUTCHours() % 6 !== 0) return false;
  const slotStart = Math.floor(now.getTime() / HOUR_MS) * HOUR_MS;
  const last = lastStatus?.lastSuccessAt ? new Date(lastStatus.lastSuccessAt).getTime() : NaN;
  return !(Number.isFinite(last) && last >= slotStart);
}

/**
 * 采集入口（由 Cron 每 10 分钟触发一次）。
 * - 每次：FAST_SOURCES（微博/知乎/百度/头条/IT之家日榜）
 * - 整点与半点：RSS_SOURCES（IT之家 RSS）
 * - 每天北京时间 00:00：DAILY_SOURCES（GitHub Trending，失败时当小时内每 10 分钟重试）
 * - 每个 UTC 6 小时整点窗口：SLOW_SOURCES（豆瓣实时热门电影，失败时当小时内每 10 分钟重试）
 * 每个源独立 try/catch，单源失败不影响其他源。
 * douyin 不在采集列表里，由 NAS 节点 POST /api/ingest/douyin 推送。
 */
export async function runCollector(env: Env, now: Date = new Date(), opts: { forceAll?: boolean } = {}): Promise<void> {
  const nowIso = now.toISOString();
  const ids = [...FAST_SOURCES];

  if (now.getUTCMinutes() % 30 === 0) ids.push(...RSS_SOURCES);
  if (opts.forceAll === true) {
    ids.push(...RSS_SOURCES, ...DAILY_SOURCES, ...SLOW_SOURCES);
  } else {
    if (DAILY_SOURCES.length) {
      const lastStatus = await getStatus(env, 'github').catch(() => null);
      if (shouldCollectGitHub(now, lastStatus)) ids.push(...DAILY_SOURCES);
    }
    if (SLOW_SOURCES.length) {
      const statuses = await Promise.all(SLOW_SOURCES.map((id) => getStatus(env, id).catch(() => null)));
      SLOW_SOURCES.forEach((id, i) => {
        if (shouldCollectSlow(now, statuses[i])) ids.push(id);
      });
    }
  }

  await Promise.all(ids.map((id) => collectOne(env, id, nowIso)));

  try {
    await rebuildCategorySnapshots(env, nowIso);
  } catch (err) {
    console.error('[collector] rebuild aggregates failed', err);
  }

  // 每 6 小时清理一次 7 天前的明细快照
  if (now.getUTCMinutes() === 0 && now.getUTCHours() % 6 === 0) {
    try {
      await pruneSnapshots(env, now);
    } catch (err) {
      console.error('[collector] prune snapshots failed', err);
    }
  }
}

async function collectOne(env: Env, id: string, nowIso: string): Promise<void> {
  const def = getSourceDef(id);
  const fetcher = FETCHERS[id];
  if (!def || !fetcher) return;

  try {
    const raw = await fetcher();
    if (!raw.length) throw new Error('empty result');

    if (def.kind === 'hot') {
      const items = raw.map((r, i) => normalizeHotItem(def, r, i, nowIso)).filter((it) => it.key);
      if (!items.length) throw new Error('no valid items after normalize');
      const snapshot: SourceSnapshot = { source: def.id, name: def.name, updatedAt: nowIso, items };
      await env.HOT_KV.put(`hot:source:${def.id}`, JSON.stringify(snapshot));
      try {
        await persistHotItems(env, snapshot);
      } catch (err) {
        console.error(`[collector] ${id} D1 persist failed`, err);
      }
      await recordSuccess(env, def.id, items.length, nowIso);
    } else {
      const articles = raw
        .filter((r) => r.title && r.url)
        .map((r) => normalizeArticle(def, r, nowIso))
        .filter((a) => a.key);
      if (!articles.length) throw new Error('no valid articles after normalize');
      await saveFeed(env, articles, nowIso);
      await recordSuccess(env, def.id, articles.length, nowIso);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[collector] ${id} failed: ${message}`);
    try {
      await recordFailure(env, id, message, nowIso);
    } catch (e) {
      console.error(`[collector] ${id} recordFailure failed`, e);
    }
  }
}