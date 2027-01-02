'use client'

import { ArrowUpRight, ChevronRight } from 'lucide-react'
import type { TripManifest } from '@/lib/services/tripManifestService'

export function DailyDispatch({ manifests, role, onOpenActivity, onOpenManifest }: {
  manifests: TripManifest[]
  role?: string
  onOpenActivity?: () => void
  onOpenManifest?: (manifest: TripManifest) => void
}) {
  const displayCount = role?.toLowerCase() === 'viewer' ? 3 : 2

  const recent = [...manifests]
    .sort((a, b) =>
      new Date(b.manifest_date || b.created_at || '').getTime() -
      new Date(a.manifest_date || a.created_at || '').getTime()
    )
    .slice(0, displayCount)

  return (
    <section className="mt-4 overflow-hidden rounded-xl border border-[#30363D] bg-[#0D1117]/70">
      <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: '1px solid #21262D' }}>
        <div>
          {/* <p className="text-[9px] uppercase tracking-[0.22em] font-bold text-[#6E7681]">Recent activity</p> */}
          <p className="mt-1 text-[18px] font-semibold text-[#C9D1D9]">Latest trip manifests</p>
        </div>
        {/* {recent.length > 0 && (
          <span className="rounded-full px-2 py-1 text-[9px] font-bold tabular-nums text-[#C1F85C]" style={{ background: 'rgba(193,248,92,0.10)' }}>
            {recent.length} new
          </span>
        )} */}
      </div>

      {recent.length === 0 ? (
        <div className="px-4 py-5">
          <p className="text-[12px] text-[#6E7681]">No recent trip manifests.</p>
        </div>
      ) : (
        <div>
          {recent.map((manifest, index) => {
            const qty = (manifest.items || []).reduce((sum, item) => sum + (item.total_quantity || 0), 0)
            const date = manifest.manifest_date
              ? new Date(manifest.manifest_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
              : '—'

            return (
              <button
                key={manifest.id || `${manifest.manifest_number}-${index}`}
                type="button"
                onClick={() => onOpenManifest?.(manifest)}
                className="group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.035]"
                style={{ borderBottom: index < recent.length - 1 ? '1px solid #21262D' : 'none' }}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[12px] font-bold text-[#0D1117]" style={{ background: '#FFFFFF', border: '1px solid #30363D' }}>
                  ↗
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-semibold text-[#C9D1D9] group-hover:text-white">
                    {manifest.manifest_number || manifest.id?.slice(0, 8) || 'Manifest'}
                  </p>
                  <p className="mt-0.5 truncate text-[9px] text-[#6E7681]">
                    {manifest.driver_name || 'No driver'} · {date}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[12px] font-bold tabular-nums text-white">{qty.toLocaleString()}</p>
                  <p className="text-[8px] uppercase tracking-widest text-[#484F58]">units</p>
                </div>
                <ChevronRight className="h-3.5 w-3.5 flex-shrink-0 text-[#484F58] transition-colors group-hover:text-[#C1F85C]" />
              </button>
            )
          })}

          {manifests.length > displayCount && (
            <button
              type="button"
              onClick={onOpenActivity}
              className="flex w-full items-center justify-center gap-1.5 px-4 py-3 text-sm font-medium text-[#C9D1D9] transition-colors hover:bg-white/[0.035] hover:text-white"
              style={{ borderTop: '1px solid #21262D' }}
            >
              See more <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </section>
  )
}