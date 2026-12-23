import { HugeiconsIcon } from "@hugeicons/react"
import { DatabaseIcon, ServerStack01Icon } from "@hugeicons/core-free-icons"
import { cn } from "cn"

import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import type { MetaResponse } from "@/lib/api"
import { CATEGORY_TABS, formatDateTime, isSourceStale, timeAgo } from "@/lib/format"

interface SourceStatusCardProps {
  meta: MetaResponse | null
}

export function SourceStatusCard({ meta }: SourceStatusCardProps) {
  const sources = meta?.sources ?? []
  const okCount = sources.filter((s) => s.status?.ok && !isSourceStale(s.kind, s.status.lastSuccessAt, s.id)).length

  return (
    <div className="flex flex-col gap-4">
      <Card size="sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <HugeiconsIcon icon={ServerStack01Icon} size={16} />
            数据源状态
          </CardTitle>
          <CardDescription className="flex items-center justify-between gap-2">
            <span>每 10 分钟自动采集</span>
            {sources.length > 0 && (
              <Badge variant={okCount === sources.length ? "secondary" : "outline"}>
                {okCount}/{sources.length} 正常
              </Badge>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-0">
          {sources.length === 0 ? (
            <p className="text-xs text-muted-foreground">正在读取数据源状态…</p>
          ) : (
            <ul className="flex flex-col">
              {sources.map((s, idx) => {
                const status = s.status
                const stale = isSourceStale(s.kind, status?.lastSuccessAt, s.id)
                const dotClass = !status
                  ? "bg-muted-foreground/40"
                  : status.ok && !stale
                    ? "bg-primary"
                    : status.ok
                      ? "bg-muted-foreground"
                      : "bg-destructive"
                return (
                  <li key={s.id} className="flex flex-col gap-1">
                    {idx > 0 && <Separator className="mb-2" />}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className={cn("size-2 shrink-0 rounded-full", dotClass)} />
                        <span className="truncate text-sm font-medium">{s.name}</span>
                        {s.kind === "article" && <Badge variant="outline">资讯</Badge>}
                        {status && !status.ok && <Badge variant="destructive">失败</Badge>}
                        {status && status.ok && stale && <Badge variant="outline">延迟</Badge>}
                      </div>
                      <span
                        className="shrink-0 text-xs text-muted-foreground tabular-nums"
                        title={status?.lastSuccessAt ? formatDateTime(status.lastSuccessAt) : undefined}
                      >
                        {status ? `${status.count} 条 · ${timeAgo(status.lastSuccessAt)}` : "未采集"}
                      </span>
                    </div>
                    {status?.lastError && (
                      <p className="truncate pl-4 text-xs text-destructive" title={status.lastError}>
                        {status.lastError}
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <HugeiconsIcon icon={DatabaseIcon} size={16} />
            频道收录
          </CardTitle>
        </CardHeader>
        <CardContent className="flex-row flex-wrap gap-1.5">
          {CATEGORY_TABS.map((tab) => (
            <Badge key={tab.value} variant="outline">
              {tab.label}
              <span className="text-muted-foreground tabular-nums">
                {meta?.counts?.[tab.value] ?? 0}
              </span>
            </Badge>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}