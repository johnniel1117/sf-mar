'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Home } from 'lucide-react'
import { AccrualReportTab } from '@/components/tabs/AccrualReportTab'
import type { TripManifest } from '@/lib/services/tripManifestService'

const C = {
  bg: '#0D1117',
  divider: '#21262D',
  textPrimary: '#C9D1D9',
  textSub: '#8B949E',
  textSilver: '#B1BAC4',
}

export default function AccrualReportPage() {
  const [manifests, setManifests] = useState<TripManifest[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isHeaderCompact, setIsHeaderCompact] = useState(false)

  useEffect(() => {
    const fetchManifests = async () => {
      try {
        const response = await fetch('/api/trip-manifest')
        if (!response.ok) throw new Error('Failed to fetch manifests')
        const data = await response.json()
        setManifests(data || [])
      } catch (err) {
        console.error('Error fetching manifests:', err)
        setError(err instanceof Error ? err.message : 'Unknown error')
      } finally {
        setLoading(false)
      }
    }

    fetchManifests()
  }, [])

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0D1117] flex items-center justify-center">
        <div className="text-center">
          <p className="text-[#C9D1D9] text-lg font-semibold">Loading Accrual Report...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#0D1117] flex items-center justify-center">
        <div className="text-center max-w-md">
          <p className="text-lg font-semibold mb-2" style={{ color: C.textPrimary }}>Error Loading Report</p>
          <p className="text-[#B1BAC4]">{error}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="h-screen flex flex-col overflow-hidden" style={{backgroundColor: C.bg}}>
      {/* ── Navigation Bar ── */}
      <nav className="flex-shrink-0 h-16 z-[60] flex items-center px-4 sm:px-6 gap-3"
        style={{background: C.bg, borderBottom: `1px solid ${C.divider}`}}>
        
        {/* Home Button */}
        <Link
          href="/"
          className="p-2.5 rounded-full hover:bg-[#21262D] transition-colors flex-shrink-0"
          style={{ color: C.textSub }}
          title="Home"
        >
          <Home className="w-4 h-4" />
        </Link>

        <div className="w-px h-5 flex-shrink-0" style={{backgroundColor: C.divider}} />
        <div className="flex items-center gap-3 flex-shrink-0">
          <img src="/sf-light.png" alt="SF Express" className="h-5 w-auto" />
          <div className="w-px h-4 hidden sm:block" style={{backgroundColor: C.divider}} />
          <p className="text-xs font-semibold" style={{color: C.textSub}}>Accrual Report</p>
        </div>
      </nav>

      {/* ── Main Content ── */}
      <div className="flex-1 min-h-0 p-4 sm:p-6">
        <div className="h-full overflow-hidden rounded-2xl border flex flex-col"
          style={{ background: C.bg, borderColor: C.divider }}>
          <div
            className="flex-1 min-h-0 overflow-y-auto"
            onScroll={event => {
              const container = event.currentTarget
              if (container.scrollHeight <= container.clientHeight + 1) {
                setIsHeaderCompact(false)
                return
              }
              setIsHeaderCompact(compact => compact ? container.scrollTop > 1 : container.scrollTop > 80)
            }}
          >
            <AccrualReportTab manifests={manifests} isHeaderCompact={isHeaderCompact} />
          </div>
        </div>
      </div>
    </div>
  )
}