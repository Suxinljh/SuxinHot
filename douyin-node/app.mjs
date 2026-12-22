/**
 * 抖音热榜 NAS 推送节点
 * 定时抓取抖音热榜（www.douyin.com 公开热榜接口），标准化后推送到 SuxinHot Worker。
 *
 * 环境变量：
 *   INGEST_TOKEN      必填，与 Worker 的 INGEST_TOKEN 一致（DRY_RUN=1 时可不填）
 *   INGEST_URL        默认 https://hot.ljhsu.xin/api/ingest/douyin
 *   INTERVAL_SECONDS  抓取间隔，默认 600（10 分钟）
 *   RETRY_SECONDS     失败后重试间隔，默认 60
 *   RUN_ONCE=1        只执行一次就退出
 *   DRY_RUN=1         只抓取、打印，不推送
 */

const INGEST_URL = process.env.INGEST_URL || 'https://hot.ljhsu.xin/api/ingest/douyin';
const INGEST_TOKEN = process.env.INGEST_TOKEN || '';
const INTERVAL_SECONDS = Math.max(60, Number(process.env.INTERVAL_SECONDS) || 600);
const RETRY_SECONDS = Math.max(10, Number(process.env.RETRY_SECONDS) || 60);
const RUN_ONCE = process.env.RUN_ONCE === '1' || process.argv.includes('--once');
const DRY_RUN = process.env.DRY_RUN === '1';

if (!DRY_RUN && !INGEST_TOKEN) {
  console.error('[douyin] 缺少环境变量 INGEST_TOKEN');
  process.exit(1);
}

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const HOT_API =
  'https://www.douyin.com/aweme/v1/web/hot/search/list/?device_platform=webapp&aid=6383&channel=channel_pc_web&detail_list=1&source=6';
const TTWID_REGISTER = 'https://ttwid.bytedance.com/ttwid/union/register/';
/** 热榜条目角标：1=热，3=新（其他取值含义不明确，不做展示） */
const LABELS = { 1: '热', 3: '新' };

function log(...args) {
  console.log(`[douyin ${new Date().toISOString()}]`, ...args);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 申请匿名 ttwid，提高接口在部分网络环境下的成功率 */
async function fetchTtwid(signal) {
  const res = await fetch(TTWID_REGISTER, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      region: 'cn',
      aid: 1768,
      needFid: false,
      service: 'www.ixigua.com',
      migrate_info: { ticket: '', source: 'node' },
      cbUrlProtocol: 'https',
      union: true,
    }),
    signal,
  });
  if (!res.ok) throw new Error(`ttwid HTTP ${res.status}`);
  const cookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [res.headers.get('set-cookie') || ''];
  for (const c of cookies) {
    const m = /(?:^|[;,]\s*)ttwid=([^;]+)/.exec(c || '');
    if (m) return m[1];
  }
  throw new Error('ttwid not found in response');
}

function toItems(wordList) {
  const seen = new Set();
  const items = [];
  for (const entry of wordList) {
    const title = typeof entry?.word === 'string' ? entry.word.trim() : '';
    if (!title || seen.has(title)) continue;
    seen.add(title);
    const sid = entry.sentence_id ? String(entry.sentence_id) : '';
    const heat = Number(entry.hot_value);
    const rank = Number(entry.position);
    items.push({
      title: title.slice(0, 200),
      heat: Number.isFinite(heat) && heat > 0 ? Math.round(heat) : null,
      rank: Number.isFinite(rank) && rank > 0 ? Math.round(rank) : items.length + 1,
      url: sid ? `https://www.douyin.com/hot/${sid}` : `https://www.douyin.com/search/${encodeURIComponent(title)}`,
      label: LABELS[Number(entry.label)] || null,
    });
    if (items.length >= 100) break;
  }
  return items;
}

async function fetchDouyinHot() {
  let ttwid = null;
  try {
    ttwid = await fetchTtwid(AbortSignal.timeout(10000));
  } catch (err) {
    log('获取 ttwid 失败，直接请求热榜接口：', err?.message || err);
  }

  let lastError;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const headers = {
        'user-agent': UA,
        referer: 'https://www.douyin.com/',
        accept: 'application/json, text/plain, */*',
      };
      if (ttwid) headers.cookie = `ttwid=${ttwid}`;
      const res = await fetch(HOT_API, { headers, signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const wordList = data?.data?.word_list;
      if (!Array.isArray(wordList)) throw new Error(`响应中没有 word_list（status_code=${data?.status_code}）`);
      const items = toItems(wordList);
      if (!items.length) throw new Error('热榜为空');
      return items;
    } catch (err) {
      lastError = err;
      if (attempt < 2) await sleep(2000);
    }
  }
  throw lastError;
}

async function push(items) {
  const payload = { fetchedAt: new Date().toISOString(), items };
  const res = await fetch(INGEST_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${INGEST_TOKEN}`,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`推送失败 HTTP ${res.status}: ${text.slice(0, 200)}`);
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    // 非 JSON 响应忽略
  }
  if (body && body.ok === false) throw new Error(`推送被拒绝: ${text.slice(0, 200)}`);
  return body;
}

async function runOnce() {
  const items = await fetchDouyinHot();
  if (DRY_RUN) {
    log(`[dry-run] 抓到 ${items.length} 条，前 3 条：`, items.slice(0, 3));
    return;
  }
  const result = await push(items);
  log(`已推送 ${items.length} 条热榜，服务端返回：`, result);
}

let stopping = false;
process.on('SIGTERM', () => (stopping = true));
process.on('SIGINT', () => (stopping = true));

log(`节点启动：间隔 ${INTERVAL_SECONDS}s，目标 ${DRY_RUN ? '(dry-run)' : INGEST_URL}`);

while (!stopping) {
  let waitMs = INTERVAL_SECONDS * 1000;
  try {
    await runOnce();
  } catch (err) {
    log('本轮失败：', err?.message || err);
    waitMs = RETRY_SECONDS * 1000;
  }
  if (RUN_ONCE) break;
  const until = Date.now() + waitMs;
  while (!stopping && Date.now() < until) {
    await sleep(Math.min(1000, until - Date.now()));
  }
}

log('节点退出');