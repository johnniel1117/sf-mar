'use client'

import { useEffect, useState, useMemo, useRef } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Truck, LogOut, TrendingUp, ArrowUpRight, ArrowDownRight,
  ClipboardList, BarChart3, Tags, Printer, X,
} from 'lucide-react'
import { signOut } from '@/lib/actions/auth'
import LogoGridBackground from './LogoBackground'
import { DailyDispatch } from './DailyDispatch'
import { ConfirmationModal } from '@/components/modals/ConfirmationModal'
import { OutboundAnalyticsPanel } from '@/components/OutboundAnalytics'
import type { TripManifest } from '@/lib/services/tripManifestService'
import { TripManifestNotifications } from '@/components/TripManifestNotifications'
import { TripManifestPDFGenerator } from '@/lib/utils/tripManifestPdfGenerator'
import { YearInReview } from '@/components/YearInReview'

// ── Hooks ─────────────────────────────────────────────────────────────────────

function useGreeting() {
  const [greeting, setGreeting] = useState('Good Day')
  useEffect(() => {
    const h = new Date().getHours()
    if (h >= 5 && h < 12) setGreeting('Good Morning')
    else if (h >= 12 && h < 18) setGreeting('Good Afternoon')
    else setGreeting('Good Evening')
  }, [])
  return greeting
}

function useCountUp(target: number, duration = 1200, delay = 0) {
  const [value, setValue] = useState(0)
  useEffect(() => {
    if (target === 0) { setValue(0); return }
    let startTime: number | null = null
    let raf: number
    const startDelay = setTimeout(() => {
      const step = (timestamp: number) => {
        if (!startTime) startTime = timestamp
        const progress = Math.min((timestamp - startTime) / duration, 1)
        const eased = 1 - Math.pow(1 - progress, 3)
        setValue(Math.floor(eased * target))
        if (progress < 1) raf = requestAnimationFrame(step)
        else setValue(target)
      }
      raf = requestAnimationFrame(step)
    }, delay)
    return () => { clearTimeout(startDelay); cancelAnimationFrame(raf) }
  }, [target, duration, delay])
  return value
}

// ── Constants ─────────────────────────────────────────────────────────────────

const MONTH_LABELS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

// Order: Warehouse Documents → Trip Manifest → Accrual Report → Category & CBM
const SERVICES = [
  {
    href: '/picking-list', label: 'Warehouse Documents', desc: 'Create picking lists and serial lists',
    icon: ClipboardList, index: '01',
    preview: ['Switch between Picking List and Serial List', 'Match delivery notes or retrieve saved records', 'Review, export, and print warehouse documents'],
  },
  {
    href: '/trip-manifest', label: 'Trip Manifest', desc: 'Manage and track shipment details',
    icon: Truck, index: '02',
    preview: ['Create a trip and add delivery documents', 'Review and save shipment details', 'Browse saved manifests and analytics'],
  },
  {
    href: '/accrual-report', label: 'Accrual Report', desc: 'Generate accrual reports from booking data',
    icon: BarChart3, index: '03',
    preview: ['Generate reports from booking data', 'Review dispatch quantities and volume', 'Export report details'],
  },
  {
    href: '/category-mapping', label: 'Category & CBM', desc: 'Edit product categories and cubic-meter values',
    icon: Tags, index: '04',
    preview: ['Search product material codes', 'Edit models, categories, and CBM', 'Add or delete product mappings'],
  },
]

const sumQty = (list: TripManifest[]) =>
  list.reduce((s, m) => s + (m.items || []).reduce((si, it) => si + (it.total_quantity || 0), 0), 0)

const SECONDARY_BUTTON =
  'flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#30363D] bg-[#161B22] px-4 py-2.5 text-sm font-medium text-[#C9D1D9] transition-colors hover:border-[#9CA3AF] hover:bg-[#21262D] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C1F85C]'

// ── Sidebar analytics ─────────────────────────────────────────────────────────

function OutboundSidebar({ manifests, onExpand }: { manifests: TripManifest[]; onExpand: () => void }) {
  const monthlyData = useMemo(() => {
    const now = new Date()
    return Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1)
      const relevant = manifests.filter(m => {
        const md = new Date(m.manifest_date || '')
        return md.getFullYear() === d.getFullYear() && md.getMonth() === d.getMonth()
      })
      return { label: MONTH_LABELS[d.getMonth()], qty: sumQty(relevant), trips: relevant.length }
    })
  }, [manifests])

  const maxQty   = Math.max(...monthlyData.map(d => d.qty), 1)
  const current  = monthlyData[monthlyData.length - 1]
  const prev     = monthlyData[monthlyData.length - 2]
  // No delta until the current month has data
  const delta    = prev.qty === 0 || current.qty === 0
    ? null
    : Math.round(((current.qty - prev.qty) / prev.qty) * 100)
  const positive = delta !== null && delta >= 0

  const animCurrentQty   = useCountUp(current.qty,       1000, 0)
  const animCurrentTrips = useCountUp(current.trips,     800,  100)
  const animTotalAllTime = useCountUp(sumQty(manifests), 1400, 200)
  const animManifests    = useCountUp(manifests.length,  800,  300)

  const rowClass = 'flex items-baseline justify-between py-4 first:pt-0 last:pb-0'
  const labelClass = 'text-[11px] uppercase tracking-widest font-bold text-[#9CA3AF]'

  return (
    <div className="space-y-7">
      {/* Sparkline */}
      <div>
        <p className="text-[11px] uppercase tracking-[0.2em] font-bold text-[#9CA3AF] mb-3">Qty · last 6 months</p>
        <div className="flex items-end gap-1.5" style={{ height: 80 }}>
          {monthlyData.map((d, i) => {
            const isCurrent = i === monthlyData.length - 1
            return (
              <div key={d.label} className="flex-1 flex flex-col items-center gap-1.5">
                <div
                  className="w-full rounded-sm transition-all duration-500"
                  title={`${d.label}: ${d.qty.toLocaleString()}`}
                  style={{
                    height: Math.max(Math.round((d.qty / maxQty) * 60), 8),
                    flexShrink: 0,
                    background: isCurrent ? '#C1F85C' : 'rgba(148,163,184,0.30)',
                  }}
                />
                <span
                  className="text-[11px] font-bold"
                  style={{ color: isCurrent ? '#C1F85C' : '#9CA3AF' }}
                >
                  {d.label}
                </span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Stats */}
      <div className="divide-y divide-[#21262D]">
        <div className={rowClass}>
          <span className={labelClass}>{current.label} qty</span>
          <div className="text-right">
            <p className="text-2xl text-white tabular-nums leading-none">{animCurrentQty.toLocaleString()}</p>
            {current.qty === 0 && (
              <p className="mt-1 text-[11px] text-[#9CA3AF]">No outbound yet</p>
            )}
            {delta !== null && (
              <div className={`flex items-center justify-end gap-0.5 mt-0.5 text-[11px] font-bold ${positive ? 'text-emerald-400' : 'text-red-400'}`}>
                {positive ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                {Math.abs(delta)}% vs {prev.label}
              </div>
            )}
          </div>
        </div>
        <div className={rowClass}>
          <span className={labelClass}>Trips</span>
          <p className="text-2xl text-white tabular-nums">{animCurrentTrips}</p>
        </div>
        <div className={rowClass}>
          <span className={labelClass}>All-time qty</span>
          <p className="text-2xl text-white tabular-nums">{animTotalAllTime.toLocaleString()}</p>
        </div>
        <div className={rowClass}>
          <span className={labelClass}>Manifests</span>
          <p className="text-2xl text-white tabular-nums">{animManifests.toLocaleString()}</p>
        </div>
      </div>

      <button type="button" onClick={onExpand} className={SECONDARY_BUTTON}>
        View full analytics
        <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
      </button>
    </div>
  )
}

// ── Main ──────────────────────────────────────────────────────────────────────

interface LandingClientProps {
  displayName: string
  role?: string
  viewerId?: string
  manifests?: TripManifest[]
}

export function LandingClient({ displayName, role, viewerId, manifests = [] }: LandingClientProps) {
  const router = useRouter()
  const greeting = useGreeting()
  const [showSignOutModal,   setShowSignOutModal]   = useState(false)
  const [showAnalyticsModal, setShowAnalyticsModal] = useState(false)
  const [showActivityModal, setShowActivityModal] = useState(false)
  const [showYearInReview, setShowYearInReview] = useState(false)
  const [manifestPreviewHtml, setManifestPreviewHtml] = useState<string | null>(null)
  const [manifestPreviewTitle, setManifestPreviewTitle] = useState('Trip Manifest')
  const manifestPreviewRef = useRef<HTMLIFrameElement>(null)
  const [hoveredService, setHoveredService] = useState<(typeof SERVICES)[number] | null>(null)

  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
  const now   = new Date()

  // In January the recap covers the year that just ended
  const recapYear = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear()
  const recapManifests = manifests.filter(
    m => new Date(m.manifest_date || '').getFullYear() === recapYear
  )

  const animRecapQty = useCountUp(sumQty(recapManifests), 1400, 200)

  useEffect(() => {
    if (!showAnalyticsModal && !showActivityModal && !showYearInReview && !manifestPreviewHtml) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowAnalyticsModal(false)
        setShowActivityModal(false)
        setShowYearInReview(false)
        setManifestPreviewHtml(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showAnalyticsModal, showActivityModal, showYearInReview, manifestPreviewHtml])

  const openManifestPDF = (manifest: TripManifest) => {
    setShowActivityModal(false)
    setManifestPreviewTitle(manifest.manifest_number || 'Trip Manifest')
    setManifestPreviewHtml('<body style="margin:0;display:grid;place-items:center;height:100vh;font-family:Arial,sans-serif;color:#6E7681;background:#0D1117"><p>Generating trip manifest preview…</p></body>')

    void TripManifestPDFGenerator.buildDetailedPreview(manifest)
      .then(html => setManifestPreviewHtml(html))
      .catch(error => {
        console.error('Unable to build Trip Manifest preview:', error)
        setManifestPreviewHtml('<body style="margin:0;display:grid;place-items:center;height:100vh;font-family:Arial,sans-serif;color:#F85149;background:#0D1117"><p>Could not generate the Trip Manifest preview.</p></body>')
      })
  }

  return (
    <div className="h-[100dvh] min-h-[100dvh] max-h-[100dvh] w-full bg-[#0D1117] overflow-hidden overscroll-none relative">
      <ConfirmationModal
        isOpen={showSignOutModal}
        title="Sign out"
        message={`You'll be signed out of your account, ${displayName}.`}
        confirmText="Sign out"
        cancelText="Cancel"
        onConfirm={async () => { await signOut() }}
        onCancel={() => setShowSignOutModal(false)}
      />

      {/* Analytics modal */}
      {showAnalyticsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200"
          onClick={() => setShowAnalyticsModal(false)}
        >
          <div className="absolute inset-0 bg-[#0D1117]/80 backdrop-blur-md" />
          <div
            className="relative z-10 w-full max-w-7xl h-[92dvh] animate-in zoom-in-95 slide-in-from-bottom-4 duration-300"
            onClick={e => e.stopPropagation()}
          >
            <OutboundAnalyticsPanel manifests={manifests} />
          </div>
        </div>
      )}

      {/* Recent activity modal */}
      {showActivityModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200"
          onClick={() => setShowActivityModal(false)}
        >
          <div className="absolute inset-0 bg-[#0D1117]/80 backdrop-blur-md" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Recent activity"
            className="relative z-10 w-full max-w-xl max-h-[82dvh] overflow-hidden rounded-2xl border animate-in zoom-in-95 slide-in-from-bottom-4 duration-300"
            style={{ background: '#0D1117', borderColor: '#30363D', boxShadow: '0 24px 80px rgba(0,0,0,.55)' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 sm:px-6" style={{ borderBottom: '1px solid #21262D' }}>
              <div>
                <p className="text-[11px] uppercase tracking-[0.22em] font-bold text-[#C1F85C]">Daily dispatch</p>
                <h2 className="mt-1 text-lg font-bold text-white">Recent activity</h2>
              </div>
            </div>

            <div className="max-h-[calc(82dvh-73px)] overflow-y-auto p-3 sm:p-4">
              {[...manifests]
                .sort((a, b) => new Date(b.manifest_date || b.created_at || '').getTime() - new Date(a.manifest_date || a.created_at || '').getTime())
                .slice(0, 25)
                .map((manifest, index, recent) => {
                  const qty = (manifest.items || []).reduce((sum, item) => sum + (item.total_quantity || 0), 0)
                  const date = manifest.manifest_date
                    ? new Date(manifest.manifest_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                    : '—'
                  return (
                    <button
                      key={manifest.id || `${manifest.manifest_number}-${index}`}
                      type="button"
                      onClick={() => openManifestPDF(manifest)}
                      className="group flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left transition-colors hover:bg-white/[0.035]"
                      style={{ borderBottom: index < recent.length - 1 ? '1px solid #21262D' : 'none' }}
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold text-[#0D1117]" style={{ background: '#FFFFFF', border: '1px solid #30363D' }}>↗</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-[#C9D1D9] group-hover:text-white">
                          {manifest.manifest_number
                            ? manifest.manifest_number.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
                            : manifest.id?.slice(0, 8) || 'Manifest'}
                        </p>
                        <p className="mt-1 truncate text-[11px] text-[#9CA3AF]">
                          {manifest.driver_name || 'No driver'}{manifest.trucker ? ` · ${manifest.trucker}` : ''} · {date}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[14px] font-bold tabular-nums text-white">{qty.toLocaleString()}</p>
                        <p className="text-[11px] uppercase tracking-widest text-[#9CA3AF]">units</p>
                      </div>
                      <ArrowUpRight className="h-3.5 w-3.5 flex-shrink-0 text-[#9CA3AF] transition-colors group-hover:text-[#C1F85C]" />
                    </button>
                  )
                })}
            </div>
          </div>
        </div>
      )}

      {/* Trip Manifest preview */}
      {manifestPreviewHtml && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6"
          onClick={() => setManifestPreviewHtml(null)}
          style={{ background: 'rgba(13,17,23,0.88)', backdropFilter: 'blur(12px)' }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${manifestPreviewTitle} preview`}
            className="relative flex h-[92dvh] w-full max-w-[980px] flex-col overflow-hidden rounded-2xl border shadow-2xl"
            style={{ background: '#FFFFFF', borderColor: '#30363D' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex h-12 flex-shrink-0 items-center justify-between px-4" style={{ background: '#0D1117', borderBottom: '1px solid #30363D' }}>
              <div className="min-w-0">
                <p className="truncate text-[11px] uppercase tracking-[0.18em] font-bold text-[#C9D1D9]">
                  {manifestPreviewTitle}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => manifestPreviewRef.current?.contentWindow?.print()}
                  className="flex h-8 items-center gap-2 rounded-full px-3 text-[11px] font-bold uppercase tracking-widest text-[#0D1117]"
                  style={{ background: '#C1F85C' }}
                >
                  <Printer className="h-3.5 w-3.5" /> Print
                </button>
                <button
                  type="button"
                  onClick={() => setManifestPreviewHtml(null)}
                  aria-label="Close manifest preview"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#9CA3AF] transition-colors hover:bg-[#21262D] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <iframe
              ref={manifestPreviewRef}
              title={`${manifestPreviewTitle} PDF preview`}
              srcDoc={manifestPreviewHtml}
              className="min-h-0 w-full flex-1 border-0 bg-white"
            />
          </div>
        </div>
      )}

      {/* Year in Review overlay */}
      {showYearInReview && (
        <YearInReview
          manifests={manifests}
          displayName={displayName}
          onClose={() => setShowYearInReview(false)}
        />
      )}

      {/* Background */}
      <div className="fixed inset-0 opacity-15 pointer-events-none">
        <LogoGridBackground />
      </div>
      <div className="fixed inset-0 bg-gradient-to-br from-[#0D1117]/5 via-[#0D1117]/95 to-[#0D1117] pointer-events-none" />
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background: 'radial-gradient(75% 48% at 0% 0%, rgba(157,123,248,0.12), transparent 72%), radial-gradient(60% 42% at 100% 8%, rgba(96,165,250,0.075), transparent 72%), radial-gradient(72% 45% at 72% 100%, rgba(157,123,248,0.065), transparent 74%)',
        }}
      />

      {/* Foreground */}
      <div className="relative z-10 flex flex-col h-full">

        {/* Header */}
        <header className="relative z-[100] flex-shrink-0 border-b border-[#21262D] backdrop-blur">
          <div className="max-w-[1320px] mx-auto px-4 sm:px-8 h-[56px] sm:h-[clamp(56px,8dvh,64px)] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <img src="/sf-light.png" alt="SF Express" className="h-5 sm:h-6 w-auto" />
              <div className="w-px h-4 bg-[#30363D]" />
              <span className="text-[11px] uppercase tracking-[0.2em] font-bold text-[#9CA3AF]">Dashboard</span>
            </div>

            <div className="flex items-center gap-4 sm:gap-[clamp(1.25rem,3vw,2.5rem)]">
              {role?.toLowerCase() === 'viewer' && viewerId && (
                <TripManifestNotifications
                  manifests={manifests}
                  onOpenManifest={manifest => {
                    router.push(manifest.id
                      ? `/trip-manifest?manifestId=${encodeURIComponent(manifest.id)}`
                      : '/trip-manifest')
                  }}
                />
              )}

              <div className="flex items-center gap-2.5">
                <div
                  className="w-7 h-7 rounded-full flex items-center justify-center text-white text-[11px] font-bold flex-shrink-0"
                  style={{ background: 'linear-gradient(135deg, #9d7bf8, #5e2ee4)' }}
                >
                  {displayName.charAt(0).toUpperCase()}
                </div>
                <div className="hidden sm:block">
                  <p className="text-[12px] font-semibold text-white leading-none">{displayName}</p>
                  {role && <p className="text-[11px] font-medium text-[#9CA3AF] capitalize mt-1">{role}</p>}
                </div>
              </div>

              <div className="w-px h-4 bg-[#30363D]" />

              <button
                onClick={() => setShowSignOutModal(true)}
                aria-label="Sign out"
                className="flex items-center gap-1.5 text-[11px] font-bold text-[#9CA3AF] hover:text-white transition-colors uppercase tracking-widest"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable body */}
        <div className="flex-1 min-h-0 overflow-hidden">
          <div className="max-w-[1320px] mx-auto px-4 sm:px-8 min-h-full flex flex-col">

            {/* Hero */}
            <div className="flex-shrink-0 pt-3 sm:pt-[clamp(.75rem,2.6vh,2.75rem)] pb-3 sm:pb-[clamp(.75rem,2.2vh,2rem)] border-b border-[#21262D]">
              <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 sm:gap-[clamp(.75rem,2vh,1.5rem)]">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.25em] font-bold text-white mb-3">{today}</p>
                  <h1 className="text-[clamp(1.85rem,7.5vw,2.25rem)] sm:text-[clamp(2.2rem,5.2vw,4.2rem)] text-white leading-[0.93] tracking-tight" style={{ fontFamily: 'var(--font-bricolage)' }}>
                    {greeting},<br />
                    <span className="text-[#C1F85C]">{displayName}.</span>
                  </h1>
                </div>

                {recapManifests.length > 0 && (
                  <div
                    className="relative isolate w-full max-w-[440px] -rotate-2 self-start transition-transform duration-300 hover:-translate-y-1 hover:rotate-0 sm:self-auto before:absolute before:inset-0 before:translate-x-4 before:translate-y-4 before:rounded-2xl before:bg-white before:content-[''] after:absolute after:inset-0 after:translate-x-2.5 after:translate-y-2.5 after:rounded-2xl after:bg-[#5e2ee4] after:content-['']"
                  >
                  <button
                    type="button"
                    onClick={() => setShowYearInReview(true)}
                    className="group relative z-10 flex w-full overflow-hidden rounded-2xl bg-gradient-to-br from-[#E4FF9E] via-[#C1F85C] to-[#8FE04A] text-left text-[#0D1117] transition-all duration-300 animate-in fade-in slide-in-from-right-8 active:translate-y-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white motion-reduce:animate-none motion-reduce:transition-none"
                  >
                    {/* Light sweep */}
                    <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-white/50 blur-md transition-all duration-700 group-hover:left-[130%] motion-reduce:hidden" />

                    <span className="min-w-0 flex-1 px-5 py-3">
                      <span className="block text-[12px] font-bold">{recapYear}, delivered</span>
                      <span className="flex items-baseline gap-2">
                        <span className="text-[2.5rem] leading-none tabular-nums" style={{ fontFamily: 'var(--font-bricolage)' }}>
                          {animRecapQty.toLocaleString()}
                        </span>
                        <span className="text-[12px] font-bold">units</span>
                      </span>

                      <span aria-hidden="true" className="relative mt-1 block h-5 border-b-2 border-dashed border-[#0D1117]/40">
                        <Truck className="absolute bottom-0.5 left-0 h-4 w-4 transition-all duration-1000 ease-in-out group-hover:left-[calc(100%-1rem)] group-focus-visible:left-[calc(100%-1rem)] motion-reduce:transition-none" />
                      </span>
                    </span>

                    {/* Tear-off stub */}
                    <span className="relative flex w-24 flex-shrink-0 flex-col items-center justify-center gap-2 border-l-2 border-dashed border-[#0D1117]/40">
                      <span aria-hidden="true" className="absolute -left-2.5 -top-2.5 h-5 w-5 rounded-full bg-[#0D1117]" />
                      <span aria-hidden="true" className="absolute -bottom-2.5 -left-2.5 h-5 w-5 rounded-full bg-[#0D1117]" />
                      <span className="text-[11px] font-bold tabular-nums">
                        {recapManifests.length.toLocaleString()} {recapManifests.length === 1 ? 'trip' : 'trips'}
                      </span>
                      <span
                        aria-hidden="true"
                        className="h-9 w-14"
                        style={{ background: 'repeating-linear-gradient(90deg, #0D1117 0 2px, transparent 2px 4px, #0D1117 4px 5px, transparent 5px 8px)' }}
                      />
                      <span className="flex items-center gap-1 rounded-full bg-[#0D1117] px-3 py-1 text-[11px] font-bold text-[#C1F85C]">
                        Open <ArrowUpRight aria-hidden="true" className="h-3 w-3 transition-transform group-hover:rotate-45" />
                      </span>
                    </span>
                  </button>
                  </div>
                )}
              </div>
            </div>

            {/* Two-column body */}
            <div
              className="min-h-0 flex-1 grid grid-cols-1 lg:grid-cols-[1fr_300px] xl:grid-cols-[1fr_420px] divide-y lg:divide-y-0 lg:divide-x divide-[#21262D] overflow-hidden"
              onMouseLeave={() => setHoveredService(null)}
            >
              {/* LEFT: services */}
              <div className="flex min-h-0 flex-col py-[clamp(.5rem,1.8vh,2rem)] lg:pr-12">
                <p className="text-[11px] uppercase tracking-[0.25em] font-bold text-[#9CA3AF] mb-2">Services</p>

                <div className="divide-y divide-[#21262D]">
                  {SERVICES.filter(s => s.href !== '/category-mapping' || role === 'admin').map(service => {
                    const { href, label, desc, icon: Icon, index } = service
                    return (
                      <Link
                        key={href}
                        href={href}
                        className="group block"
                        onMouseEnter={() => setHoveredService(service)}
                        onFocus={() => setHoveredService(service)}
                        onBlur={() => setHoveredService(null)}
                      >
                        <div className="flex min-h-[48px] sm:min-h-[clamp(48px,7vh,72px)] items-center gap-3 sm:gap-5 py-2 sm:py-[clamp(.35rem,1vh,1rem)] transition-all duration-200 group-hover:pl-1.5">
                          <span className="text-[11px] font-bold text-[#9CA3AF] w-5 flex-shrink-0 group-hover:text-[#9CA3AF] transition-colors tabular-nums">
                            {index}
                          </span>
                          <div
                            className="w-9 h-9 flex items-center justify-center rounded-lg border border-white/50 bg-white"
                          >
                            <Icon className="w-4 h-4 text-[#0D1117]" strokeWidth={1.5} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[14px] font-semibold text-[#C9D1D9] group-hover:text-white transition-colors leading-snug">{label}</p>
                            <p className={`hidden sm:block text-[12px] text-[#9CA3AF] mt-0.5 ${hoveredService?.href === href ? 'lg:invisible' : ''}`}>{desc}</p>
                          </div>
                          <ArrowUpRight className="w-3.5 h-3.5 text-[#9CA3AF] group-hover:text-[#9d7bf8] flex-shrink-0 transition-all opacity-0 group-hover:opacity-100" />
                        </div>
                      </Link>
                    )
                  })}
                </div>

                <div className="[@media(max-height:720px)]:hidden">
                  <DailyDispatch
                    manifests={manifests}
                    role={role}
                    onOpenActivity={() => setShowActivityModal(true)}
                    onOpenManifest={openManifestPDF}
                  />
                </div>
              </div>

              {/* RIGHT: analytics sidebar */}
              <div className="hidden lg:block py-[clamp(.75rem,2.2vh,2.5rem)] pl-12 relative overflow-hidden">
                <div>
                  <p className="text-[20px] uppercase tracking-[0.25em] font-bold text-white mb-6">Outbound</p>
                  {manifests.length === 0 ? (
                    <div className="flex flex-col items-start gap-3 py-2">
                      <TrendingUp className="w-5 h-5 text-[#9CA3AF]" />
                      <p className="text-sm font-bold text-[#9CA3AF]">No data yet</p>
                      <p className="text-[12px] text-[#9CA3AF] leading-relaxed max-w-[200px]">
                        Create your first trip manifest to see outbound analytics.
                      </p>
                      <Link href="/trip-manifest" className="text-[11px] font-bold text-[#C1F85C] uppercase tracking-widest hover:underline">
                        Get started →
                      </Link>
                    </div>
                  ) : (
                    <OutboundSidebar manifests={manifests} onExpand={() => setShowAnalyticsModal(true)} />
                  )}
                </div>

                {hoveredService && (
                  <div className="hidden lg:block absolute inset-0 z-10 rounded-2xl border border-white/10 bg-[#161B22]/35 px-5 py-6 backdrop-blur-2xl shadow-[0_8px_32px_rgba(0,0,0,0.35)] animate-in fade-in slide-in-from-left-2 duration-200">
                    <div aria-live="polite">
                      <div className="flex items-center gap-3 mb-4">
                        <div className="w-9 h-9 flex items-center justify-center rounded-lg border border-white/30 bg-white/10">
                          <hoveredService.icon className="w-4 h-4 text-white" strokeWidth={1.5} />
                        </div>
                        <div>
                          <p className="text-[11px] uppercase tracking-[0.2em] font-bold text-[#9CA3AF]">Preview</p>
                          <h2 className="text-sm font-semibold text-white">{hoveredService.label}</h2>
                        </div>
                      </div>
                      <p className="text-[12px] text-[#9CA3AF] leading-relaxed mb-4">{hoveredService.desc}</p>

                      {/* Mock window */}
                      <div className="rounded-lg border border-[#30363D] bg-[#0D1117] overflow-hidden mb-4 shadow-lg">
                        <div className="h-7 flex items-center gap-1.5 px-2.5 border-b border-[#30363D] bg-[#161B22]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#F85149]" />
                          <span className="w-1.5 h-1.5 rounded-full bg-[#F5A623]" />
                          <span className="w-1.5 h-1.5 rounded-full bg-[#3FB950]" />
                          <span className="ml-1 text-[8px] text-[#9CA3AF] truncate">{hoveredService.label} workspace</span>
                        </div>
                        <div className="min-h-[150px] p-2.5">
                          <p className="text-[7px] uppercase tracking-[0.16em] font-bold text-[#9CA3AF]">Workspace</p>
                          <p className="text-[11px] font-bold text-[#C1F85C] mt-0.5 mb-2">
                            {hoveredService.href === '/trip-manifest' ? 'Create Manifest' : hoveredService.label}
                          </p>
                          <div className="space-y-1.5">
                            {(hoveredService.href === '/trip-manifest'
                              ? ['Trip Info · Enter truck and trip details', 'Scan Docs · Add delivery documents', 'Review · Confirm and save the manifest']
                              : hoveredService.preview
                            ).map((item, i) => (
                              <div key={item} className="flex items-center gap-1.5 rounded border border-[#21262D] bg-[#161B22] p-1.5">
                                <span className="w-3 h-3 flex-shrink-0 rounded-sm bg-white/10 text-[6px] text-white flex items-center justify-center">{i + 1}</span>
                                <span className="text-[7px] leading-tight text-[#9CA3AF]">{item}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="rounded-lg border border-[#30363D] bg-[#161B22] p-4">
                        <p className="text-[11px] uppercase tracking-[0.18em] font-bold text-[#9CA3AF] mb-3">Inside this service</p>
                        <div className="space-y-3">
                          {hoveredService.preview.map((item, i) => (
                            <div key={item} className="flex items-start gap-2.5">
                              <span className="mt-0.5 w-4 h-4 flex-shrink-0 rounded-full border border-white/30 text-[11px] text-white flex items-center justify-center">
                                {String(i + 1).padStart(2, '0')}
                              </span>
                              <p className="text-[11px] leading-relaxed text-[#B1BAC4]">{item}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                      <p className="mt-4 text-[11px] uppercase tracking-widest text-[#9CA3AF]">Click to open service</p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="hidden sm:flex flex-shrink-0 -mx-5 sm:-mx-8 border-t border-transparent px-5 sm:px-8 py-[clamp(.65rem,2.5dvh,1.25rem)] items-center justify-between relative before:content-[''] before:absolute before:top-0 before:left-1/2 before:-translate-x-1/2 before:w-screen before:border-t before:border-[#21262D]">
              <p className="text-[11px] text-[#9CA3AF]">SF Express · Cebu Warehouse</p>
              <p className="text-[11px] text-[#9CA3AF]">{now.getFullYear()}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}