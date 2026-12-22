-- SuxinHot D1 schema
-- 当前在榜条目（热榜 + 垂类资讯统一存放，用 kind 区分）
CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,              -- 'hot' | 'article'
  source TEXT NOT NULL,            -- 源 id，如 weibo / zhihu / douyin / ithome_rss
  board TEXT NOT NULL,             -- 榜单标识，如 realtime / rank / news
  item_key TEXT NOT NULL,          -- 归一化标题，用于去重与跨平台合并
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  summary TEXT,
  category TEXT NOT NULL DEFAULT 'general', -- embodied | auto | ai | tech | general
  rank INTEGER,
  heat INTEGER,
  published_at TEXT,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  UNIQUE (source, board, item_key)
);

CREATE INDEX IF NOT EXISTS idx_items_kind_category ON items (kind, category, last_seen_at);
CREATE INDEX IF NOT EXISTS idx_items_source_seen ON items (source, last_seen_at);

-- 每次抓取的名次/热度快照，用于后续趋势曲线（默认保留 7 天）
CREATE TABLE IF NOT EXISTS snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,
  board TEXT NOT NULL,
  item_key TEXT NOT NULL,
  rank INTEGER,
  heat INTEGER,
  fetched_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_snapshots_fetched ON snapshots (fetched_at);
CREATE INDEX IF NOT EXISTS idx_snapshots_source_key ON snapshots (source, item_key, fetched_at);

-- 每个源的采集健康状态
CREATE TABLE IF NOT EXISTS source_status (
  source TEXT PRIMARY KEY,
  ok INTEGER NOT NULL DEFAULT 0,
  last_success_at TEXT,
  last_attempt_at TEXT,
  last_error TEXT,
  item_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);