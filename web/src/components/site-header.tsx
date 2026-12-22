import { HugeiconsIcon } from "@hugeicons/react"
import { Fire02Icon, RefreshIcon } from "@hugeicons/core-free-icons"
import { cn } from "cn"

import { ThemeToggle } from "@/components/theme-toggle"
import { Button } from "@/components/ui/button"
import { formatDateTime, timeAgo } from "@/lib/format"

interface SiteHeaderProps {
  updatedAt: string | null
  refreshing: boolean
  onRefresh: () => void
}

export function SiteHeader({ updatedAt, refreshing, onRefresh }: SiteHeaderProps) {
  return (
    <header className="sticky top-0 z-10 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <HugeiconsIcon icon={Fire02Icon} size={20} />
          </div>
          <div className="flex min-w-0 flex-col leading-none">
            <span className="font-heading text-base font-bold tracking-tight">SuxinHot</span>
            <span className="hidden text-xs text-muted-foreground sm:inline">
              全网热点聚合 · AI / 科技 / 具身智能 / 汽车
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span
            className="hidden text-xs text-muted-foreground md:inline"
            title={updatedAt ? `数据更新于 ${formatDateTime(updatedAt)}` : undefined}
          >
            {updatedAt ? `更新于 ${timeAgo(updatedAt)}` : "等待数据"}
          </span>
          <Button variant="outline" size="sm" onClick={onRefresh} disabled={refreshing}>
            <HugeiconsIcon
              icon={RefreshIcon}
              data-icon="inline-start"
              className={cn(refreshing && "animate-spin")}
            />
            {refreshing ? "刷新中" : "刷新"}
          </Button>
          <ThemeToggle />
        </div>
      </div>
    </header>
  )
}