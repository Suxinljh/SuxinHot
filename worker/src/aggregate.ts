import { HOT_SOURCES } from './sources';
import { CATEGORY_FILTERS } from './types';
import type { Category, CategorySnapshot, Env, HotItem, TopicItem, TopicSource } from './types';
import { getSourceSnapshot } from './store';

const CROSS_PLATFORM_BONUS = 15;

function buildTopic(group: HotItem[]): TopicItem {
  const sorted = [...group].sort((a, b) => b.score - a.score);
  const best = sorted[0];

  // 分类投票：按分数加权，general 权重降低
  const weights = new Map<Category, number>();
  for (const it of sorted) {
    const w = it.score * (it.category === 'general' ? 0.3 : 1);
    weights.set(it.category, (weights.get(it.category) ?? 0) + w);
  }
  let category: Category = 'general';
  let topWeight = -1;
  for (const [cat, w] of weights) {
    if (w > topWeight) {
      topWeight = w;
      category = cat;
    }
  }

  // 同一话题按源去重，保留各源自己的名次/热度/跳转链接
  const perSource = new Map<string, HotItem>();
  for (const it of sorted) {
    if (!perSource.has(it.source)) perSource.set(it.source, it);
  }
  const sources: TopicSource[] = [...perSource.values()]
    .sort((a, b) => b.score - a.score)
    .map((it) => ({
      source: it.source,
      sourceName: it.sourceName,
      rank: it.rank,
      heat: it.heat,
      url: it.url,
      label: it.label,
    }));

  const heats = sorted.map((i) => i.heat).filter((n): n is number => typeof n === 'number');
  const score = best.score + CROSS_PLATFORM_BONUS * (sources.length - 1);

  return {
    key: best.key,
    title: best.title,
    category,
    score: Math.round(score * 10) / 10,
    heat: heats.length ? Math.max(...heats) : null,
    sources,
  };
}

/** 读取各热榜源的最新 KV 快照，跨平台合并后写出 hot:category:<filter> */
export async function rebuildCategorySnapshots(env: Env, nowIso: string): Promise<{ topics: number }> {
  const snapshots = await Promise.all(HOT_SOURCES.map((s) => getSourceSnapshot(env, s.id)));

  const groups = new Map<string, HotItem[]>();
  for (const snap of snapshots) {
    for (const it of snap?.items ?? []) {
      if (!it.key) continue;
      const g = groups.get(it.key);
      if (g) g.push(it);
      else groups.set(it.key, [it]);
    }
  }

  const topics = [...groups.values()].map(buildTopic).sort((a, b) => b.score - a.score);
  const counts: Record<string, number> = {};

  const writes: Promise<void>[] = CATEGORY_FILTERS.map((filter) => {
    const items = filter === 'all' ? topics.slice(0, 300) : topics.filter((t) => t.category === filter).slice(0, 150);
    counts[filter] = items.length;
    const snapshot: CategorySnapshot = { category: filter, updatedAt: nowIso, items };
    return env.HOT_KV.put(`hot:category:${filter}`, JSON.stringify(snapshot));
  });

  writes.push(
    env.HOT_KV.put(
      'meta:latest',
      JSON.stringify({ generatedAt: nowIso, topicCount: topics.length, counts }),
    ),
  );
  await Promise.all(writes);
  return { topics: topics.length };
}