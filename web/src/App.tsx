import { useCallback, useState } from "react"

import { CategoryTabs } from "@/components/category-tabs"
import { FeedPanel } from "@/components/feed-panel"
import { HotPanel } from "@/components/hot-panel"
import { SiteHeader } from "@/components/site-header"
import { SourceStatusCard } from "@/components/source-status-card"
import { Separator } from "@/components/ui/separator"
import { useDashboard } from "@/hooks/use-dashboard"
import type { CategoryFilter } from "@/lib/api"

export function App() {
  const [category, setCategory] = useState<CategoryFilter>("all")
  const [source, setSource] = useState("all")

  const {
    meta,
    hot,
    feed,
    loadingHot,
    loadingFeed,
    hotError,
    feedError,
    refreshing,
    lastRefreshedAt,
    refresh,
    retryHot,
    retryFeed,
  } = useDashboard(category, source)

  const onRefresh = useCallback(() => {
    void refresh(false)
  }, [refresh])

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <SiteHeader
        updatedAt={hot?.updatedAt ?? (lastRefreshedAt ? new Date(lastRefreshedAt).toISOString() : null)}
        refreshing={refreshing}
        onRefresh={onRefresh}
      />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-5 sm:px-6">
        <CategoryTabs value={category} onChange={setCategory} counts={meta?.counts} />

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="flex min-w-0 flex-col gap-6">
            <HotPanel
              hot={hot}
              loading={loadingHot}
              error={hotError}
              source={source}
              onSourceChange={setSource}
              sources={meta?.sources ?? []}
              onRetry={retryHot}
            />
            <FeedPanel items={feed?.items ?? []} loading={loadingFeed} error={feedError} onRetry={retryFeed} />
          </div>

          <aside className="lg:sticky lg:top-20">
            <SourceStatusCard meta={meta} />
          </aside>
        </div>
      </main>

      <footer className="mt-4 border-t">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-muted-foreground sm:px-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-medium text-foreground">SuxinHot</span>
            <span>聚合微博、抖音、知乎、头条、百度、IT之家、GitHub 公开热榜</span>
          </div>
          <Separator />
          <p>内容版权归原平台所有，本站仅展示标题与摘要，点击跳转原站查看。</p>
        </div>
      </footer>
    </div>
  )
}

export default App