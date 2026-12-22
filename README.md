# SuxinHot

聚合微博、抖音、知乎、头条、百度、IT之家、GitHub 等平台热榜，按 AI、科技、具身智能、汽车等方向分类的热点资讯站。

- 线上地址：<https://hot.ljhsu.xin>
- 前端：`web/`（Vite + React + TypeScript + Tailwind CSS + shadcn/ui）
- 后端：`worker/`（Cloudflare Worker + Hono，Cron 采集，KV 读缓存，D1 落库，同时托管前端静态资源）
- 抖音节点：`douyin-node/`（NAS Docker 容器，定时抓取抖音热榜并推送到 Worker）

## 目录

```
web/          前端源码与构建产物（构建输出到 web/dist，由 Worker 托管）
worker/       Worker 后端、采集适配器、D1 表结构与部署说明
douyin-node/  抖音热榜 NAS 推送容器（Docker + Node 22）
```

## 架构速览

- **采集**：Worker Cron 每 10 分钟抓取微博 / 知乎 / 百度 / 头条 / IT之家日榜；每 30 分钟抓取 IT之家 RSS；GitHub Trending 每天北京时间 00:00 抓取一次（失败当小时内每 10 分钟重试）。抖音由 NAS 上的 `douyin-node` 容器每 10 分钟推送到 `POST /api/ingest/douyin`。
- **聚类**：标题归一化后跨平台合并为话题，按关键词归类到 `ai / tech / embodied / auto`。
- **存储**：KV 存读路径快照（`hot:source:*`、`hot:category:*`、`feed:latest`、`status:*`）；D1 存 `items`、`snapshots`（7 天）、`source_status`。
- **接口**：`/api/meta`、`/api/hot`、`/api/feed`、`/api/ingest/douyin`、`/api/admin/collect`，详见 `worker/README.md`。

## 本地开发

```bash
# 前端
cd web && npm install && npm run dev

# 后端
cd worker && npm install
cp .dev.vars.example .dev.vars                           # 然后改成自己的随机 token
npm run db:init:local
npm run dev
```

## 部署

```bash
cd web && npm run build          # 构建前端到 web/dist
cd ../worker && npm run deploy   # 部署 Worker + 静态资源到 hot.ljhsu.xin
```

抖音节点（NAS 上，见 [`douyin-node/README.md`](douyin-node/README.md)）：

```bash
cd douyin-node
cp .env.example .env             # 填入 INGEST_TOKEN
docker compose up -d --build
```

首次部署、密钥设置（`wrangler secret put INGEST_TOKEN`）、D1 远端建表与域名路由说明见 [`worker/README.md`](worker/README.md)。