import { HugeiconsIcon } from "@hugeicons/react"
import {
  Alert01Icon,
  ArrowUpRight01Icon,
  InboxIcon,
  NewspaperIcon,
  RefreshIcon,
} from "@hugeicons/core-free-icons"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import type { Article } from "@/lib/api"
import { CATEGORY_META, timeAgo } from "@/lib/format"

interface FeedPanelProps {
  items: Article[]
  loading: boolean
  error: string | null
  onRetry: () => void
}

function LoadingCards() {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {Array.from({ length: 4 }).map((_, i) => (
        <Card key={i} size="sm">
          <CardHeader>
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-3/5" />
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

export function FeedPanel({ items, loading, error, onRetry }: FeedPanelProps) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight">
            <HugeiconsIcon icon={NewspaperIcon} size={18} />
            垂类资讯
          </h2>
          <p className="text-sm text-muted-foreground">来自 IT之家 RSS，按发布时间排序</p>
        </div>
        {!loading && !error && <Badge variant="secondary">{items.length} 篇</Badge>}
      </div>

      {loading ? (
        <LoadingCards />
      ) : error ? (
        <div className="flex flex-col gap-3">
          <Alert variant="destructive">
            <HugeiconsIcon icon={Alert01Icon} />
            <AlertTitle>资讯流加载失败</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
          <Button variant="outline" size="sm" className="w-fit" onClick={onRetry}>
            <HugeiconsIcon icon={RefreshIcon} data-icon="inline-start" />
            重试
          </Button>
        </div>
      ) : items.length === 0 ? (
        <Card>
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HugeiconsIcon icon={InboxIcon} />
              </EmptyMedia>
              <EmptyTitle>这个频道暂时没有相关资讯</EmptyTitle>
              <EmptyDescription>资讯流每 30 分钟更新一次，可以切回「全部」查看。</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {items.map((article) => {
            const cat = CATEGORY_META[article.category]
            return (
              <Card key={article.url} size="sm" className="justify-between">
                <CardHeader>
                  <CardTitle className="text-[15px] leading-snug">
                    <a
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-start gap-1 underline-offset-4 hover:underline"
                    >
                      <span>{article.title}</span>
                      <HugeiconsIcon
                        icon={ArrowUpRight01Icon}
                        size={14}
                        className="mt-1 shrink-0 text-muted-foreground"
                      />
                    </a>
                  </CardTitle>
                  {article.summary && (
                    <CardDescription className="line-clamp-2 leading-relaxed">
                      {article.summary}
                    </CardDescription>
                  )}
                </CardHeader>
                <CardContent className="flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    {article.category !== "general" && <Badge variant={cat.badgeVariant}>{cat.short}</Badge>}
                    <span>{article.sourceName}</span>
                  </div>
                  <time dateTime={article.publishedAt} className="shrink-0">
                    {timeAgo(article.publishedAt)}
                  </time>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </section>
  )
}