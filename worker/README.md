# SuxinHot Worker

Cloudflare Worker 后端：热榜采集 + 跨平台聚合 + API，同时托管 `../web/dist` 静态前端（`/api/*` 走 Worker，其余走静态资源）。

## 数据源

| id | 名称 | 类型 | 接口 / 入口 | 频次 |
|---|---|---|---|---|
| weibo | 微博 | 热榜 | `weibo.com/ajax/side/hotSearch`（需 Referer） | 10 min |
| zhihu | 知乎 | 热榜 | `api.zhihu.com/topstory/hot-list`（www 的 v3 接口已要求登录） | 10 min |
| baidu | 百度 | 热榜 | `top.baidu.com/api/board?platform=pc&tab=realtime` | 10 min |
| toutiao | 头条 | 热榜 | `toutiao.com/hot-event/hot-board` | 10 min |
| ithome_rank | IT之家 | 热榜 | `m.ithome.com/rankm/` HTML 日榜区块 | 10 min |
| github | GitHub | 热榜 | `github.com/trending?since=daily` HTML 解析 | 每天 00:00（北京时间） |
| douban | 豆瓣 | 热榜 | `m.douban.com/rexxar/api/v2/subject_collection/movie_real_time_hotest/items` 实时热门电影（移动端 UA + Referer，无热度值） | 每 6 小时（北京时间 02/08/14/20 点） |
| douban_movie_soon | 豆瓣待映 | 热榜 | `m.douban.com/rexxar/api/v2/movie/coming_soon` 即将上映电影（按日期，想看数作热度） | 每 6 小时（北京时间 02/08/14/20 点） |
| douban_tv_soon | 豆瓣待播 | 热榜 | `m.douban.com/rexxar/api/v2/tv/coming_soon` 即将播出剧集（按日期，想看数作热度） | 每 6 小时（北京时间 02/08/14/20 点） |
| ithome_rss | IT之家 | 资讯流 | `ithome.com/rss/` | 每 30 分钟 |
| douyin | 抖音 | 热榜 | **NAS 节点推送** `POST /api/ingest/douyin` | NAS 决定，建议 10 min |

## 存储

- **KV `HOT_KV`**：读路径快照（API 直接读这里）
  - `hot:source:<id>` → 单源最新榜单 `SourceSnapshot`
  - `hot:category:<all|ai|tech|embodied|auto>` → 跨平台话题聚合 `CategorySnapshot`
  - `feed:latest` → 垂类资讯 `FeedSnapshot`
  - `status:<id>` → 各源健康状态（按源独立 key，避免并发写覆盖）；`meta:latest` → 最近一次聚合统计
- **D1 `DB`**：`items`（当前在榜条目）、`snapshots`（名次/热度快照，保留 7 天）、`source_status`（采集状态）

## API

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 存活检查 |
| GET | `/api/meta` | 源列表 + 各源状态 + 分类计数 |
| GET | `/api/hot?category=all&limit=100` | 跨平台聚合话题（`TopicItem`：`sources[]` 带各平台名次/热度/链接） |
| GET | `/api/hot?source=weibo&category=ai` | 单源原始榜单（`HotItem`） |
| GET | `/api/feed?category=ai&limit=60` | 垂类资讯流（IT之家 RSS） |
| POST | `/api/ingest/douyin` | NAS 推送入口，`Authorization: Bearer <INGEST_TOKEN>` |
| POST | `/api/admin/collect` | 手动触发一次全量采集，同样用 `INGEST_TOKEN` 鉴权 |

`category` 取值：`all | ai | tech | embodied | auto`。

### NAS 推送格式（抖音）

```http
POST /api/ingest/douyin
Authorization: Bearer <INGEST_TOKEN>
Content-Type: application/json

{
  "fetchedAt": "2026-12-22T09:00:00Z",
  "items": [
    { "title": "词条标题", "heat": 12345678, "rank": 1, "label": "热", "url": "https://www.douyin.com/...", "summary": "可选" }
  ]
}
```

约束：`items` 1–100 条，`title` 必填且 ≤200 字；`url` 缺省时自动生成抖音搜索链接。

## 本地开发

```bash
npm install
npm run db:init:local                      # 初始化本地 D1 表
npm run dev                                # http://127.0.0.1:8787，支持 /__scheduled 测试 Cron

# 触发一次全量采集（token 见 .dev.vars）
curl -X POST -H "Authorization: Bearer <INGEST_TOKEN>" http://127.0.0.1:8787/api/admin/collect
curl http://127.0.0.1:8787/api/meta
npm test && npm run typecheck
```

> 本地 dev 默认端口 8787，如被占用用 `--port` 指定。

## 部署

资源已在 `wrangler.jsonc` 中绑定（D1 `suxinhot`、KV `HOT_KV`），路由 `hot.ljhsu.xin/*`（zone `ljhsu.xin`）已随部署下发。

> 说明：`hot.ljhsu.xin` 已存在一条代理的 A 记录，Cloudflare 不允许再用 Custom Domain 方式绑定，所以改用 Worker Route 覆盖该主机名（原 DNS 记录未被删除）。若以后想用 Custom Domain，先在 DNS 里删掉 hot 的旧记录，再把 `routes` 改成 `{ "pattern": "hot.ljhsu.xin", "custom_domain": true }` 重新部署即可。

首次部署（已执行过，仅换环境时参考）：

```bash
npm run db:init:remote                                  # 在远端 D1 建表
npx wrangler secret put INGEST_TOKEN                    # 设置推送 / 管理 token（与 .dev.vars 中一致）
cd ../web && npm run build                              # 构建前端到 web/dist
cd ../worker && npm run deploy                          # 部署 Worker + 静态资源
```

Cron：`*/10 * * * *`（UTC）。每次执行快源；整点/半点额外执行 IT之家 RSS；GitHub Trending 每天北京时间 00:00（UTC 16:00）抓取一次，若失败会在 00:00–00:50 内每 10 分钟重试直到当天成功；每 6 小时清理 7 天前的 `snapshots`。

已知情况：
- GitHub Trending 在 Cloudflare 出口偶尔返回 `429`（共享 IP 被限频），失败时保留上一次成功快照并在状态里显示「失败/延迟」，当小时内会自动重试；如长期不稳定，可把 GitHub 也交给 NAS 节点推送。
- 本地网络可能无法直连 `*.workers.dev`（DNS 污染），线上访问请用 `hot.ljhsu.xin`；本地调试线上可用 `npx wrangler dev --remote`。