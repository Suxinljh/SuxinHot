import { HugeiconsIcon } from "@hugeicons/react"
import {
  Alert01Icon,
  ArrowUpRight01Icon,
  Fire02Icon,
  InboxIcon,
  RefreshIcon,
} from "@hugeicons/core-free-icons"
import { cn } from "cn"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { Category, HotResult, SourceInfo, TopicSource } from "@/lib/api"
import { CATEGORY_META, formatHeat } from "@/lib/format"

interface HotPanelProps {
  hot: HotResult | null
  loading: boolean
  error: { message: string; status?: number } | null
  source: string
  onSourceChange: (source: string) => void
  sources: SourceInfo[]
  onRetry: () => void
}

interface Row {
  key: string
  title: string
  url: string
  rank: number
  heat: number | null
  label: string | null
  category: Category
  summary: string | null
  sources: TopicSource[]
}

const FALLBACK_HOT_SOURCES: Array<Pick<SourceInfo, "id" | "name">> = [
  { id: "weibo", name: "微博" },
  { id: "douyin", name: "抖音" },
  { id: "zhihu", name: "知乎" },
  { id: "toutiao", name: "头条" },
  { id: "baidu", name: "百度" },
  { id: "ithome_rank", name: "IT之家" },
  { id: "github", name: "GitHub" },
  { id: "douban", name: "豆瓣" },
  { id: "douban_movie_soon", name: "豆瓣待映" },
  { id: "douban_tv_soon", name: "豆瓣待播" },
]

function labelVariant(label: string): "destructive" | "secondary" | "outline" {
  if (label === "沸" || label === "爆" || label === "热") return "destructive"
  if (label === "新") return "secondary"
  return "outline"
}

function toRows(hot: HotResult | null): Row[] {
  if (!hot) return []
  if (hot.mode === "topic") {
    return hot.items.map((t, i) => ({
      key: t.key,
      title: t.title,
      url: t.sources[0]?.url ?? "#",
      rank: i + 1,
      heat: t.heat,
      label: null,
      category: t.category,
      summary: null,
      sources: t.sources,
    }))
  }
  return [...hot.items]
    .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
    .map((it, i) => ({
      key: it.key,
      title: it.title,
      url: it.url,
      rank: it.rank ?? i + 1,
      heat: it.heat,
      label: it.label,
      category: it.category,
      summary: it.summary,
      sources: [
        {
          source: it.source,
          sourceName: it.sourceName,
          rank: it.rank,
          heat: it.heat,
          url: it.url,
          label: it.label,
        },
      ],
    }))
}

function HotRow({ row, showSources }: { row: Row; showSources: boolean }) {
  const cat = CATEGORY_META[row.category]
  return (
    <li className="flex items-start gap-3 px-4 py-3 sm:px-6">
      <span
        className={cn(
          "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md font-heading text-sm font-semibold tabular-nums",
          row.rank <= 3 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
        )}
      >
        {row.rank}
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <a
            href={row.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group/link inline-flex items-start gap-1 text-[15px] leading-snug font-medium underline-offset-4 hover:underline"
          >
            <span>{row.title}</span>
            <HugeiconsIcon
              icon={ArrowUpRight01Icon}
              size={14}
              className="mt-1 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/link:opacity-100"
            />
          </a>
          {row.category !== "general" && <Badge variant={cat.badgeVariant}>{cat.short}</Badge>}
          {row.label && <Badge variant={labelVariant(row.label)}>{row.label}</Badge>}
        </div>

        {row.summary && (
          <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">{row.summary}</p>
        )}

        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          {showSources &&
            row.sources.map((s) => (
              <Badge
                key={s.source}
                variant="outline"
                render={<a href={s.url} target="_blank" rel="noopener noreferrer" />}
              >
                {s.sourceName}
                {s.rank ? ` #${s.rank}` : ""}
              </Badge>
            ))}
          {row.sources.length > 1 && <Badge variant="secondary">{row.sources.length} 平台同时在榜</Badge>}
          {formatHeat(row.heat) && (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <HugeiconsIcon icon={Fire02Icon} size={12} />
              {formatHeat(row.heat)}
            </span>
          )}
        </div>
      </div>
    </li>
  )
}

function LoadingRows() {
  return (
    <div className="flex flex-col gap-4 px-4 py-4 sm:px-6">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex items-start gap-3">
          <Skeleton className="size-6 rounded-md" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-3 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function HotPanel({
  hot,
  loading,
  error,
  source,
  onSourceChange,
  sources,
  onRetry,
}: HotPanelProps) {
  const hotSources = sources.filter((s) => s.kind === "hot")
  const options = hotSources.length
    ? hotSources.map((s) => ({ id: s.id, name: s.name }))
    : FALLBACK_HOT_SOURCES
  const rows = toRows(hot)
  const isSourceMode = hot?.mode === "source"
  const sourceName = options.find((o) => o.id === source)?.name

  return (
    <Card className="gap-0">
      <CardHeader className="border-b pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <HugeiconsIcon icon={Fire02Icon} size={18} />
            热榜聚合
            {!loading && !error && <Badge variant="secondary">{rows.length} 条</Badge>}
          </CardTitle>
          <CardDescription>
            {isSourceMode
              ? `${sourceName ?? ""} 原始榜单 · 按名次排序`
              : "跨平台话题合并 · 综合名次、平台权重与多平台在榜加分"}
          </CardDescription>
        </div>

        <div className="-mx-4 overflow-x-auto px-4 pt-1 sm:mx-0 sm:px-0">
          <ToggleGroup
            variant="outline"
            size="sm"
            value={[source]}
            onValueChange={(values) => onSourceChange(values[0] ?? "all")}
            className="w-max"
          >
            <ToggleGroupItem value="all">全部来源</ToggleGroupItem>
            {options.map((opt) => (
              <ToggleGroupItem key={opt.id} value={opt.id}>
                {opt.name}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      </CardHeader>

      <CardContent className="px-0">
        {loading ? (
          <LoadingRows />
        ) : error ? (
          error.status === 404 ? (
            <Empty className="border-0">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <HugeiconsIcon icon={InboxIcon} />
                </EmptyMedia>
                <EmptyTitle>该来源暂无数据</EmptyTitle>
                <EmptyDescription>
                  {source === "douyin"
                    ? "NAS 采集节点还没有推送数据，推送后这里会自动出现。"
                    : "该源尚未完成首次采集，稍等片刻后刷新试试。"}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="px-4 py-4 sm:px-6">
              <Alert variant="destructive">
                <HugeiconsIcon icon={Alert01Icon} />
                <AlertTitle>热榜加载失败</AlertTitle>
                <AlertDescription>{error.message}</AlertDescription>
              </Alert>
              <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
                <HugeiconsIcon icon={RefreshIcon} data-icon="inline-start" />
                重试
              </Button>
            </div>
          )
        ) : rows.length === 0 ? (
          <Empty className="border-0">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HugeiconsIcon icon={InboxIcon} />
              </EmptyMedia>
              <EmptyTitle>这个频道暂时没有上榜话题</EmptyTitle>
              <EmptyDescription>
                热榜每 10 分钟更新一次，可以切回「全部」看看其他热点。
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ol className="divide-y divide-border">
            {rows.map((row) => (
              <HotRow key={row.key} row={row} showSources={!isSourceMode} />
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}