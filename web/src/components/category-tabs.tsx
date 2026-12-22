import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { CategoryFilter } from "@/lib/api"
import { CATEGORY_TABS } from "@/lib/format"

interface CategoryTabsProps {
  value: CategoryFilter
  onChange: (value: CategoryFilter) => void
  counts?: Record<string, number>
}

export function CategoryTabs({ value, onChange, counts }: CategoryTabsProps) {
  return (
    <Tabs
      value={value}
      onValueChange={(next) => {
        const found = CATEGORY_TABS.find((t) => t.value === next)
        if (found) onChange(found.value)
      }}
    >
      <TabsList variant="line" className="max-w-full justify-start overflow-x-auto">
        {CATEGORY_TABS.map((tab) => (
          <TabsTrigger key={tab.value} value={tab.value} className="px-3">
            {tab.label}
            {counts && tab.value !== "all" && counts[tab.value] !== undefined && (
              <span className="text-xs text-muted-foreground tabular-nums">{counts[tab.value]}</span>
            )}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}