import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { parseDouyinIngest } from './adapters';
import { rebuildCategorySnapshots } from './aggregate';
import { runCollector } from './collector';
import { ALL_SOURCES, getSourceDef } from './sources';
import {
  getCategorySnapshot,
  getFeed,
  getSourceSnapshot,
  getStatusMap,
  normalizeHotItem,
  persistHotItems,
  recordSuccess,
} from './store';
import { CATEGORY_FILTERS } from './types';
import type { CategoryFilter, Env, SourceSnapshot } from './types';

const app = new Hono<{ Bindings: Env }>();

app.use('/api/*', cors({ origin: '*', allowMethods: ['GET', 'POST', 'OPTIONS'] }));

const CACHE_HEADERS = { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' };

function parseLimit(raw: string | undefined, fallback: number, max: number): number {
  const n = Number(raw ?? fallback);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(Math.trunc(n), 1), max);
}

function parseCategory(raw: string | undefined): CategoryFilter | null {
  const category = (raw ?? 'all') as CategoryFilter;
  return CATEGORY_FILTERS.includes(category) ? category : null;
}

app.get('/api/health', (c) => c.json({ ok: true, now: new Date().toISOString() }));

app.get('/api/meta', async (c) => {
  const [statusMap, latest] = await Promise.all([
    getStatusMap(c.env),
    c.env.HOT_KV.get<{ generatedAt: string; topicCount: number; counts: Record<string, number> }>('meta:latest', 'json'),
  ]);
  return c.json(
    {
      generatedAt: latest?.generatedAt ?? null,
      topicCount: latest?.topicCount ?? 0,
      counts: latest?.counts ?? {},
      categories: CATEGORY_FILTERS,
      sources: ALL_SOURCES.map((s) => ({
        id: s.id,
        name: s.name,
        kind: s.kind,
        weight: s.weight,
        description: s.description,
        status: statusMap[s.id] ?? null,
      })),
    },
    200,
    CACHE_HEADERS,
  );
});

/**
 * GET /api/hot?category=all|ai|tech|embodied|auto&source=<id>&limit=100
 * 不带 source：返回跨平台聚合后的话题列表（TopicItem）
 * 带 source：返回该源原始榜单（HotItem）
 */
app.get('/api/hot', async (c) => {
  const category = parseCategory(c.req.query('category'));
  if (!category) return c.json({ ok: false, error: 'invalid category' }, 400);
  const limit = parseLimit(c.req.query('limit'), 100, 300);
  const sourceId = c.req.query('source');

  if (sourceId) {
    const def = getSourceDef(sourceId);
    if (!def || def.kind !== 'hot') return c.json({ ok: false, error: 'unknown hot source' }, 404);
    const snap = await getSourceSnapshot(c.env, sourceId);
    if (!snap) return c.json({ ok: false, error: 'source has no snapshot yet' }, 404);
    const items = category === 'all' ? snap.items : snap.items.filter((it) => it.category === category);
    return c.json(
      { source: snap.source, name: snap.name, updatedAt: snap.updatedAt, category, items: items.slice(0, limit) },
      200,
      CACHE_HEADERS,
    );
  }

  const snap = await getCategorySnapshot(c.env, category);
  if (!snap) return c.json({ category, updatedAt: null, items: [] });
  return c.json({ category: snap.category, updatedAt: snap.updatedAt, items: snap.items.slice(0, limit) }, 200, CACHE_HEADERS);
});

/** GET /api/feed?category=all|ai|tech|embodied|auto&limit=60 垂类资讯流 */
app.get('/api/feed', async (c) => {
  const category = parseCategory(c.req.query('category'));
  if (!category) return c.json({ ok: false, error: 'invalid category' }, 400);
  const limit = parseLimit(c.req.query('limit'), 60, 200);
  const feed = await getFeed(c.env);
  let items = feed?.items ?? [];
  if (category !== 'all') items = items.filter((it) => it.category === category);
  return c.json(
    { category, updatedAt: feed?.updatedAt ?? null, total: items.length, items: items.slice(0, limit) },
    200,
    CACHE_HEADERS,
  );
});

/**
 * POST /api/ingest/douyin —— NAS 抖音采集节点推送入口
 * Header: Authorization: Bearer <INGEST_TOKEN>
 */
app.post('/api/ingest/douyin', async (c) => {
  const token = c.env.INGEST_TOKEN;
  if (!token) return c.json({ ok: false, error: 'ingest is not configured' }, 503);
  if (c.req.header('authorization') !== `Bearer ${token}`) {
    return c.json({ ok: false, error: 'unauthorized' }, 401);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ ok: false, error: 'invalid JSON body' }, 400);
  }

  const nowIso = new Date().toISOString();
  let parsed: ReturnType<typeof parseDouyinIngest>;
  try {
    parsed = parseDouyinIngest(body, nowIso);
  } catch (err) {
    return c.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, 400);
  }

  const def = getSourceDef('douyin')!;
  const items = parsed.items
    .map((r, i) => normalizeHotItem(def, r, i, parsed.fetchedAt))
    .filter((it) => it.key);
  if (!items.length) return c.json({ ok: false, error: 'no valid items' }, 400);

  const snapshot: SourceSnapshot = { source: def.id, name: def.name, updatedAt: nowIso, items };
  await c.env.HOT_KV.put(`hot:source:${def.id}`, JSON.stringify(snapshot));
  try {
    await persistHotItems(c.env, snapshot);
  } catch (err) {
    console.error('[ingest] persist failed', err);
  }
  await recordSuccess(c.env, def.id, items.length, nowIso);
  await rebuildCategorySnapshots(c.env, nowIso);

  return c.json({ ok: true, count: items.length, updatedAt: nowIso });
});

/** POST /api/admin/collect —— 手动触发一次采集（同样使用 INGEST_TOKEN 鉴权） */
app.post('/api/admin/collect', async (c) => {
  const token = c.env.INGEST_TOKEN;
  if (!token) return c.json({ ok: false, error: 'not configured' }, 503);
  if (c.req.header('authorization') !== `Bearer ${token}`) {
    return c.json({ ok: false, error: 'unauthorized' }, 401);
  }
  await runCollector(c.env, new Date(), { forceAll: true });
  return c.json({ ok: true });
});

app.notFound((c) => c.json({ ok: false, error: 'not found' }, 404));

export default {
  fetch: app.fetch,
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runCollector(env, new Date(controller.scheduledTime)));
  },
} satisfies ExportedHandler<Env>;