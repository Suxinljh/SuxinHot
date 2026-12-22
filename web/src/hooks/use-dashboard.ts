import { useCallback, useEffect, useRef, useState } from "react"

import {
  ApiError,
  fetchFeed,
  fetchHot,
  fetchMeta,
  type CategoryFilter,
  type FeedResponse,
  type HotResult,
  type MetaResponse,
} from "@/lib/api"

const REFRESH_INTERVAL_MS = 60_000

interface DashboardState {
  meta: MetaResponse | null
  hot: HotResult | null
  feed: FeedResponse | null
  loadingHot: boolean
  loadingFeed: boolean
  hotError: { message: string; status?: number } | null
  feedError: string | null
  refreshing: boolean
  lastRefreshedAt: number | null
}

function toError(err: unknown): { message: string; status?: number } {
  if (err instanceof ApiError) return { message: err.message, status: err.status }
  if (err instanceof Error) return { message: err.message }
  return { message: "请求失败，请稍后重试" }
}

export function useDashboard(category: CategoryFilter, source: string) {
  const [state, setState] = useState<DashboardState>({
    meta: null,
    hot: null,
    feed: null,
    loadingHot: true,
    loadingFeed: true,
    hotError: null,
    feedError: null,
    refreshing: false,
    lastRefreshedAt: null,
  })

  // 防止慢请求覆盖新结果
  const hotSeq = useRef(0)
  const feedSeq = useRef(0)

  const loadHot = useCallback(
    async (silent: boolean) => {
      const seq = ++hotSeq.current
      if (!silent) setState((s) => ({ ...s, loadingHot: true }))
      try {
        const hot = await fetchHot(category, source)
        if (seq !== hotSeq.current) return
        setState((s) => ({ ...s, hot, hotError: null, loadingHot: false }))
      } catch (err) {
        if (seq !== hotSeq.current) return
        setState((s) => ({ ...s, hot: silent ? s.hot : null, hotError: toError(err), loadingHot: false }))
      }
    },
    [category, source]
  )

  const loadFeed = useCallback(
    async (silent: boolean) => {
      const seq = ++feedSeq.current
      if (!silent) setState((s) => ({ ...s, loadingFeed: true }))
      try {
        const feed = await fetchFeed(category)
        if (seq !== feedSeq.current) return
        setState((s) => ({ ...s, feed, feedError: null, loadingFeed: false }))
      } catch (err) {
        if (seq !== feedSeq.current) return
        setState((s) => ({
          ...s,
          feed: silent ? s.feed : null,
          feedError: toError(err).message,
          loadingFeed: false,
        }))
      }
    },
    [category]
  )

  const loadMeta = useCallback(async () => {
    try {
      const meta = await fetchMeta()
      setState((s) => ({ ...s, meta }))
    } catch {
      // meta 失败不阻塞主内容
    }
  }, [])

  /** 手动 / 自动刷新全部数据 */
  const refresh = useCallback(
    async (silent = false) => {
      if (!silent) setState((s) => ({ ...s, refreshing: true }))
      await Promise.all([loadMeta(), loadHot(silent), loadFeed(silent)])
      setState((s) => ({ ...s, refreshing: false, lastRefreshedAt: Date.now() }))
    },
    [loadMeta, loadHot, loadFeed]
  )

  // 频道 / 来源变化时重新加载
  useEffect(() => {
    void refresh(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, source])

  // 每 60 秒静默刷新（页面不可见时跳过）
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh(true)
    }, REFRESH_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [refresh])

  const retryHot = useCallback(() => void refresh(false), [refresh])
  const retryFeed = useCallback(() => void loadFeed(false), [loadFeed])

  return { ...state, refresh, retryHot, retryFeed }
}