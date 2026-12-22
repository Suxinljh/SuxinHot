export type CategoryFilter = "all" | "ai" | "tech" | "embodied" | "auto"
export type Category = Exclude<CategoryFilter, "all"> | "general"

export interface TopicSource {
  source: string
  sourceName: string
  rank: number | null
  heat: number | null
  url: string
  label: string | null
}

export interface TopicItem {
  key: string
  title: string
  category: Category
  score: number
  heat: number | null
  sources: TopicSource[]
}

export interface HotItem {
  source: string
  sourceName: string
  board: string
  key: string
  title: string
  url: string
  rank: number | null
  heat: number | null
  label: string | null
  summary: string | null
  category: Category
  fetchedAt: string
  score: number
}

export interface Article {
  key: string
  source: string
  sourceName: string
  title: string
  url: string
  summary: string
  publishedAt: string
  category: Category
  fetchedAt: string
}

export interface SourceStatus {
  id: string
  ok: boolean
  lastSuccessAt: string | null
  lastAttemptAt: string | null
  lastError: string | null
  count: number
}

export interface SourceInfo {
  id: string
  name: string
  kind: "hot" | "article"
  weight: number
  description: string
  status: SourceStatus | null
}

export interface MetaResponse {
  generatedAt: string | null
  topicCount: number
  counts: Record<string, number>
  categories: CategoryFilter[]
  sources: SourceInfo[]
}

export interface CategoryHotResponse {
  category: CategoryFilter
  updatedAt: string | null
  items: TopicItem[]
}

export interface SourceHotResponse {
  source: string
  name: string
  updatedAt: string
  category: CategoryFilter
  items: HotItem[]
}

export interface FeedResponse {
  category: CategoryFilter
  updatedAt: string | null
  total: number
  items: Article[]
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { Accept: "application/json" } })
  if (!res.ok) {
    let message = `请求失败（${res.status}）`
    try {
      const body = (await res.json()) as { error?: string }
      if (body?.error) message = body.error
    } catch {
      // ignore body parse error
    }
    throw new ApiError(message, res.status)
  }
  return (await res.json()) as T
}

export function fetchMeta(): Promise<MetaResponse> {
  return getJson<MetaResponse>("/api/meta")
}

export type HotResult =
  | { mode: "topic"; updatedAt: string | null; items: TopicItem[] }
  | { mode: "source"; updatedAt: string | null; items: HotItem[] }

export async function fetchHot(category: CategoryFilter, source: string): Promise<HotResult> {
  if (source && source !== "all") {
    const data = await getJson<SourceHotResponse>(
      `/api/hot?source=${encodeURIComponent(source)}&category=${category}&limit=200`
    )
    return { mode: "source", updatedAt: data.updatedAt, items: data.items }
  }
  const data = await getJson<CategoryHotResponse>(`/api/hot?category=${category}&limit=200`)
  return { mode: "topic", updatedAt: data.updatedAt, items: data.items }
}

export function fetchFeed(category: CategoryFilter): Promise<FeedResponse> {
  return getJson<FeedResponse>(`/api/feed?category=${category}&limit=60`)
}