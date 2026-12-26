'use client'

import type { ReactNode } from 'react'
import { Box, FileText, Package, Truck, type LucideIcon } from 'lucide-react'

export type MetricKey = 'totalQty' | 'totalCbm' | 'totalTrips' | 'totalDocs'

export const METRIC_STYLE: Record<MetricKey, { color: string; icon: LucideIcon }> = {
  totalQty:   { color: '#C1F85C', icon: Package },
  totalCbm:   { color: '#60A5FA', icon: Box },
  totalTrips: { color: '#F472B6', icon: Truck },
  totalDocs:  { color: '#FBBF24', icon: FileText },
}

export interface KpiItem {
  key: MetricKey
  label: string
  value: ReactNode
  delta: ReactNode
  spark?: ReactNode // no longer shown
}

export function KpiCards({ items, active, onSelect }: { items: KpiItem[]; active: MetricKey; onSelect: (key: MetricKey) => void }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 mb-4">
      {items.map(({ key, label, value, delta }) => {
        const { icon: Icon } = METRIC_STYLE[key]
        const on = active === key
        return (
          <button
            key={key}
            type="button"
            aria-pressed={on}
            onClick={() => onSelect(key)}
            className="relative min-w-0 overflow-hidden rounded-2xl border p-3 sm:p-4 text-left backdrop-blur-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            style={{
              borderColor: on ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.08)',
              background: on ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.02)',
            }}
          >
            <span className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2 text-[12px] font-medium text-slate-300">
                <Icon size={15} className="text-slate-300" aria-hidden />
                <span className="truncate">{label}</span>
              </span>
              {delta}
            </span>
            <span className="mt-3 block text-2xl sm:text-3xl font-semibold tabular-nums tracking-tight text-white">{value}</span>
          </button>
        )
      })}
    </div>
  )
}