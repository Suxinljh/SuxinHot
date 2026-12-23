import type { Category, CategoryFilter } from "@/lib/api"

export interface CategoryMeta {
  label: string
  short: string
  badgeVariant: "default" | "secondary" | "outline" | "ghost"
}

export const CATEGORY_META: Record<Category, CategoryMeta> = {
  ai: { label: "AI 人工智能", short: "AI", badgeVariant: "default" },
  tech: { label: "科技", short: "科技", badgeVariant: "secondary" },
  embodied: { label: "具身智能", short: "具身智能", badgeVariant: "secondary" },
  auto: { label: "汽车", short: "汽车", badgeVariant: "outline" },
  general: { label: "综合", short: "综合", badgeVariant: "ghost" },
}

export const CATEGORY_TABS: Array<{ value: CategoryFilter; label: string }> = [
  { value: "all", label: "全部" },
  { value: "ai", label: "AI 人工智能" },
  { value: "tech", label: "科技" },
  { value: "embodied", label: "具身智能" },
  { value: "auto", label: "汽车" },
]

export function formatHeat(value: number | null | undefined): string | null {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) return null
  if (value >= 100_000_000) return `${(value / 100_000_000).toFixed(1)} 亿`
  if (value >= 10_000) return `${(value / 10_000).toFixed(value >= 1_000_000 ? 0 : 1)} 万`
  return value.toLocaleString("zh-CN")
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return "—"
  const ts = new Date(iso).getTime()
  if (Number.isNaN(ts)) return "—"
  const diff = Date.now() - ts
  if (diff < 0) return "刚刚"
  const minute = 60_000
  const hour = 60 * minute
  const day = 24 * hour
  if (diff < minute) return "刚刚"
  if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`
  if (diff < day) return `${Math.floor(diff / hour)} 小时前`
  if (diff < 7 * day) return `${Math.floor(diff / day)} 天前`
  return new Date(ts).toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" })
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

/** 低频源的新鲜度阈值（豆瓣每 6 小时采集一次） */
const SOURCE_STALE_LIMIT_MS: Record<string, number> = {
  douban: 7 * 60 * 60_000,
  douban_movie_soon: 7 * 60 * 60_000,
  douban_tv_soon: 7 * 60 * 60_000,
}

/** 源是否新鲜（热榜 45 分钟、资讯流 90 分钟；低频源按 SOURCE_STALE_LIMIT_MS） */
export function isSourceStale(
  kind: "hot" | "article",
  iso: string | null | undefined,
  sourceId?: string
): boolean {
  if (!iso) return true
  const ts = new Date(iso).getTime()
  if (Number.isNaN(ts)) return true
  const limit = (sourceId ? SOURCE_STALE_LIMIT_MS[sourceId] : undefined) ?? (kind === "hot" ? 45 : 90) * 60_000
  return Date.now() - ts > limit
}