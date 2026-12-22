# 抖音热榜 NAS 推送节点

轻量 Node 容器：每 10 分钟抓取一次抖音热榜，标准化后推送到 SuxinHot Worker 的 `POST /api/ingest/douyin`。

- 只依赖 Node 22 自带 `fetch`，不需要浏览器 / Playwright
- 数据来源：`www.douyin.com/aweme/v1/web/hot/search/list/`（公开热榜接口），启动时会申请匿名 `ttwid` 提高成功率
- 推送内容：`{ fetchedAt, items: [{ title, heat, rank, url, label }] }`，`url` 指向 `https://www.douyin.com/hot/<sentence_id>`
- 失败自动 60 秒后重试；容器 `restart: unless-stopped`，NAS 重启后自动拉起

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `INGEST_TOKEN` | 必填 | 与 Worker 的 `INGEST_TOKEN` 一致 |
| `INGEST_URL` | `https://hot.ljhsu.xin/api/ingest/douyin` | 推送地址 |
| `INTERVAL_SECONDS` | `600` | 抓取间隔（最小 60） |
| `RETRY_SECONDS` | `60` | 失败后重试间隔（最小 10） |
| `RUN_ONCE` | - | 设为 `1` 只执行一轮 |
| `DRY_RUN` | - | 设为 `1` 只抓取打印、不推送 |

## 本地运行

```bash
# 直接跑脚本（不推送）
DRY_RUN=1 RUN_ONCE=1 node app.mjs

# 推送一次
INGEST_TOKEN=<token> RUN_ONCE=1 node app.mjs

# Docker Compose
cp .env.example .env   # 填入 INGEST_TOKEN
docker compose up -d --build
docker compose logs -f
```

## 部署到飞牛 fnOS

方式一（已采用）：在 NAS 的 `Docker → Compose → 新增项目` 中创建项目 `suxinhot-douyin`，路径选 `存储空间 2/我的文件/dockerfile/suxinhot-douyin`，使用「创建 docker-compose.yml」贴入内嵌脚本的配置（镜像 `node:22-alpine`，启动命令把 `APP_B64` 还原为 `/tmp/app.mjs` 后运行），勾选「创建项目后立即启动」。这样不需要额外上传文件，升级脚本时重新粘贴配置即可。

方式二（仓库标准方式）：把本目录的 `Dockerfile`、`app.mjs`、`compose.yaml` 和 `.env` 放到 NAS 的同一目录，在该目录执行：

```bash
docker compose up -d --build
```

## 日志与验证

- fnOS：Docker → 容器 → `suxinhot-douyin` → 日志，正常每 10 分钟出现一条 `已推送 50 条热榜`
- 线上验证：`GET https://hot.ljhsu.xin/api/meta` 里 `douyin` 状态 `ok: true`、`count: 50`；`GET /api/hot?source=douyin` 返回原始榜单