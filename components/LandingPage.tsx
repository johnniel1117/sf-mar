'use client'

import { useEffect, useState, useMemo } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  FileSpreadsheet, AlertTriangle, Truck, LogOut,
  TrendingUp, ArrowUpRight, ArrowDownRight, X, ClipboardList, BarChart3,
  Tags,
} from 'lucide-react'
import { signOut } from '@/lib/actions/auth'
import LogoGridBackground from './LogoBackground'
import { ConfirmationModal } from '@/components/modals/ConfirmationModal'
import { OutboundAnalyticsPanel } from '@/components/OutboundAnalytics'
import type { TripManifest } from '@/lib/services/tripManifestService'
import { TripManifestNotifications } from '@/components/TripManifestNotifications'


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

// Order: Picking List → Serial List → Trip Manifest → Accrual Report → Damage Report
const SERVICES = [
  {
    href: '/picking-list', label: 'Picking List', desc: 'Generate picking lists from booking data',
    icon: ClipboardList, index: '01',
    preview: ['Match delivery note numbers', 'Review matched items and quantities', 'Export or print picking lists'],
  },
  {
    href: '/excel-uploader', label: 'Serial List', desc: 'Upload and process barcode data',
    icon: FileSpreadsheet, index: '02',
    preview: ['Upload barcode spreadsheets', 'Match serials to delivery notes', 'Retrieve saved records and print'],
  },
  {
    href: '/trip-manifest', label: 'Trip Manifest', desc: 'Manage and track shipment details',
    icon: Truck, index: '03',
    preview: ['Create a trip and add delivery documents', 'Review and save shipment details', 'Browse saved manifests and analytics'],
  },
  {
    href: '/accrual-report', label: 'Accrual Report', desc: 'Generate accrual reports from booking data',
    icon: BarChart3, index: '04',
    preview: ['Generate reports from booking data', 'Review dispatch quantities and volume', 'Export report details'],
  },
  // {
  //   href: '/damage-report', label: 'Damage Report', desc: 'Document and track damaged products',
  //   icon: AlertTriangle, index: '05',
  //   preview: ['Create and track damage reports', 'Review saved reports', 'Manage material mappings'],
  // },
  {
    href: '/category-mapping', label: 'Category & CBM', desc: 'Edit product categories and cubic-meter values',
    icon: Tags, index: '06',
    preview: ['Search product material codes', 'Edit models, categories, and CBM', 'Add or delete product mappings'],
  },
]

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
      return {
        label: MONTH_LABELS[d.getMonth()],
        qty:   relevant.reduce((s, m) => s + (m.items || []).reduce((si, it) => si + (it.total_quantity || 0), 0), 0),
        trips: relevant.length,
      }
    })
  }, [manifests])

  const maxQty       = Math.max(...monthlyData.map(d => d.qty), 1)
  const current      = monthlyData[monthlyData.length - 1]
  const prev         = monthlyData[monthlyData.length - 2]
  const delta        = prev.qty === 0 ? null : Math.round(((current.qty - prev.qty) / prev.qty) * 100)
  const positive     = delta !== null && delta >= 0
  const totalAllTime = manifests.reduce((s, m) => s + (m.items || []).reduce((si, it) => si + (it.total_quantity || 0), 0), 0)

  const animCurrentQty   = useCountUp(current.qty,      1000, 0)
  const animCurrentTrips = useCountUp(current.trips,    800,  100)
  const animTotalAllTime = useCountUp(totalAllTime,      1400, 200)
  const animManifests    = useCountUp(manifests.length,  800,  300)

  return (
    <div className="space-y-7">
      {/* Sparkline */}
      <div>
        <p className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#6E7681] mb-3">Qty · last 6 months</p>
        <div className="flex items-end gap-1.5" style={{ height: 80 }}>
          {monthlyData.map((d, i) => {
            const BAR_MAX   = 60
            const isCurrent = i === monthlyData.length - 1
            const isPrev    = i === monthlyData.length - 2
            const hPx       = Math.max(Math.round((d.qty / maxQty) * BAR_MAX), 8)
            return (
              <div key={d.label} className="flex-1 flex flex-col items-center gap-1.5">
                <div
                  className="w-full rounded-sm transition-all duration-500"
                  style={{
                    height: hPx,
                    flexShrink: 0,
                    background: isCurrent
                      ? 'linear-gradient(180deg, #E8192C 0%, #F5A623 100%)'
                      : isPrev
                      ? 'rgba(245,166,35,0.50)'
                      : 'rgba(255,255,255,0.12)',
                    boxShadow: isCurrent
                      ? '0 0 14px rgba(232,25,44,0.7), 0 0 28px rgba(245,166,35,0.35)'
                      : isPrev
                      ? '0 0 8px rgba(245,166,35,0.25)'
                      : 'none',
                  }}
                />
                <span
                  className="text-[9px] font-bold"
                  style={{ color: isCurrent ? '#F5A623' : isPrev ? '#8a6820' : '#484F58' }}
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
        <div className="flex items-baseline justify-between pb-4">
          <span className="text-[10px] uppercase tracking-widest font-bold text-[#6E7681]">
            {MONTH_LABELS[new Date().getMonth()]} qty
          </span>
          <div className="text-right">
            <p className="text-2xl text-white tabular-nums leading-none">{animCurrentQty.toLocaleString()}</p>
            {delta !== null && (
              <div className={`flex items-center justify-end gap-0.5 mt-0.5 text-[10px] font-bold ${positive ? 'text-emerald-400' : 'text-red-400'}`}>
                {positive ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                {Math.abs(delta)}% vs {prev.label}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-baseline justify-between py-4">
          <span className="text-[10px] uppercase tracking-widest font-bold text-[#6E7681]">Trips</span>
          <p className="text-2xl text-white tabular-nums">{animCurrentTrips}</p>
        </div>
        <div className="flex items-baseline justify-between py-4">
          <span className="text-[10px] uppercase tracking-widest font-bold text-[#6E7681]">All-time qty</span>
          <p className="text-2xl text-white tabular-nums">{animTotalAllTime.toLocaleString()}</p>
        </div>
        <div className="flex items-baseline justify-between pt-4">
          <span className="text-[10px] uppercase tracking-widest font-bold text-[#6E7681]">Manifests</span>
          <p className="text-2xl text-white tabular-nums">{animManifests}</p>
        </div>
      </div>

      {/* Full analytics */}
      <button
        onClick={onExpand}
        className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#6E7681] hover:text-[#C1F85C] transition-colors group"
      >
        Full analytics
        <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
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
  const [hoveredService, setHoveredService] = useState<(typeof SERVICES)[number] | null>(null)
  

  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
  const now   = new Date()

  const thisMonthManifests  = manifests.filter(m => {
    const d = new Date(m.manifest_date || '')
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
  })
  const totalTripsThisMonth = thisMonthManifests.length
  const totalQtyThisMonth   = thisMonthManifests.reduce(
    (sum, m) => sum + (m.items || []).reduce((s, i) => s + (i.total_quantity || 0), 0), 0
  )

  const animTrips = useCountUp(totalTripsThisMonth, 900,  0)
  const animQty   = useCountUp(totalQtyThisMonth,   1200, 150)

  useEffect(() => {
  if (!showAnalyticsModal) return
  const onKey = (e: KeyboardEvent) => {
    // If a detail drawer is open, Esc closes only the drawer
    if (e.key === 'Escape' && !document.querySelector('[role="dialog"]')) setShowAnalyticsModal(false)
  }
  window.addEventListener('keydown', onKey)
  return () => window.removeEventListener('keydown', onKey)
}, [showAnalyticsModal])

  return (
    <div className="h-screen bg-[#0D1117] overflow-hidden relative">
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



      {/* Background */}
      <div className="fixed inset-0 opacity-30 pointer-events-none">
        <LogoGridBackground />
      </div>
      <div className="fixed inset-0 bg-gradient-to-br from-[#0D1117]/5 via-[#0D1117]/95 to-[#0D1117] pointer-events-none" />
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background: 'radial-gradient(75% 48% at 0% 0%, rgba(157,123,248,0.12), transparent 72%), radial-gradient(60% 42% at 100% 8%, rgba(96,165,250,0.075), transparent 72%), radial-gradient(72% 45% at 72% 100%, rgba(157,123,248,0.065), transparent 74%)',
        }}
      />
      <div className="fixed top-0 right-0 w-[800px] h-[800px] bg-[#0D1117]/15 rounded-full blur-[120px] pointer-events-none" />
      <div className="fixed bottom-0 left-0 w-[600px] h-[600px] bg-[#0D1117]/15 rounded-full blur-[100px] pointer-events-none" />

      {/* Foreground */}
      <div className="relative z-10 flex flex-col h-full">

        {/* Header */}
        <header className="flex-shrink-0 border-b border-[#21262D] backdrop-blur">
          <div className="max-w-[1320px] mx-auto px-5 sm:px-8 h-[64px] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <img src="/sf-light.png" alt="SF Express" className="h-5 sm:h-6 w-auto" />
              <div className="w-px h-4 bg-[#30363D]" />
              <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#6E7681]">Dashboard</span>
            </div>

            <div className="flex items-center gap-4 sm:gap-5">
              {role?.toLowerCase() === 'viewer' && viewerId && (
                <TripManifestNotifications
                  manifests={manifests}
                  onOpenManifest={manifest => {
                    if (manifest.id) {
                      router.push(`/trip-manifest?manifestId=${encodeURIComponent(manifest.id)}`)
                    } else {
                      router.push('/trip-manifest')
                    }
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
                  {role && <p className="text-[10px] text-[#6E7681] capitalize mt-0.5">{role}</p>}
                </div>
              </div>

              <div className="w-px h-4 bg-[#30363D]" />

              <button
                onClick={() => setShowSignOutModal(true)}
                className="flex items-center gap-1.5 text-[11px] font-bold text-[#6E7681] hover:text-white transition-colors uppercase tracking-widest"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto min-h-0">
          <div className="max-w-[1320px] mx-auto px-5 sm:px-8">

            {/* Hero */}
            <div className="pt-10 sm:pt-14 pb-8 sm:pb-10 border-b border-[#21262D]">
              <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-6">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.25em] font-bold text-white mb-3">{today}</p>
                  <h1 className="text-[clamp(2.2rem,5.5vw,4.2rem)] text-white leading-[0.93] tracking-tight" style={{ fontFamily: 'var(--font-bricolage)' }}>
                    {greeting},<br />
                    <span className=" text-[#C1F85C]">{displayName}.</span>
                  </h1>
                </div>

                {/* Stats strip */}
                <div className="flex items-center gap-8 sm:gap-10">
                  <div>
                    <p className="text-[10px] uppercase tracking-widest font-bold text-[#6E7681] mb-1.5">
                      {now.toLocaleString('en-US', { month: 'short' })} trips
                    </p>
                    <p className="text-5xl text-white tabular-nums leading-none">
                      {String(animTrips).padStart(2, '0')}
                    </p>
                  </div>
                  <div className="w-px h-14 bg-[#21262D]" />
                  <div>
                    <p className="text-[10px] uppercase tracking-widest font-bold text-[#6E7681] mb-1.5">Units out</p>
                    <p className="text-5xl text-white tabular-nums leading-none">
                      {animQty >= 1000
                        ? `${(animQty / 1000).toFixed(1)}k`
                        : animQty.toLocaleString()}
                    </p>
                  </div>
                  {manifests.length > 0 && (
                    <>
                      <div className="w-px h-14 bg-[#21262D]" />
                      <button
                        onClick={() => setShowAnalyticsModal(true)}
                        className="flex flex-col items-start gap-2 group"
                      >
                        <p className="text-[10px] uppercase tracking-widest font-bold text-[#6E7681] group-hover:text-[#C1F85C] transition-colors">Analytics</p>
                        <div className="flex items-center gap-1.5 text-[#C1F85C]">
                          <TrendingUp className="w-10 h-10" />
                          <ArrowUpRight className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity" />
                        </div>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Two-column body */}
            <div
              className="grid grid-cols-1 lg:grid-cols-[1fr_300px] xl:grid-cols-[1fr_420px] divide-y lg:divide-y-0 lg:divide-x divide-[#21262D]"
              onMouseLeave={() => setHoveredService(null)}
            >

              {/* LEFT — services */}
              <div className="py-8 sm:py-10 lg:pr-12">
                <p className="text-[10px] uppercase tracking-[0.25em] font-bold text-[#6E7681] mb-2">Services</p>

                <div className="divide-y divide-[#21262D]">
                  {SERVICES.filter((service) => service.href !== '/category-mapping' || role === 'admin').map((service) => {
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
                      <div className="flex min-h-[72px] sm:min-h-[80px] items-center gap-5 sm:gap-6 py-4 sm:py-5 transition-all duration-200 group-hover:pl-1.5">
                        <span className="text-[11px] font-bold text-[#484F58] w-5 flex-shrink-0 group-hover:text-[#6E7681] transition-colors tabular-nums">
                          {index}
                        </span>
                        <div className="w-9 h-9 flex-shrink-0 flex items-center justify-center rounded-lg border border-[#30363D] bg-[#161B22] group-hover:border-[#9d7bf8]/40 group-hover:bg-[#9d7bf8] transition-all duration-200">
                          <Icon className="w-4 h-4 text-[#6E7681] group-hover:text-[#ffff] transition-colors duration-200" strokeWidth={1.5} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[14px] font-semibold text-[#C9D1D9] group-hover:text-white transition-colors leading-snug">
                            {label}
                          </p>
                          <p className={`text-[12px] text-[#6E7681] mt-0.5 ${
                            hoveredService?.href === href ? 'invisible' : ''
                          }`}>
                            {desc}
                          </p>
                        </div>
                        <ArrowUpRight className="w-3.5 h-3.5 text-[#484F58] group-hover:text-[#9d7bf8] flex-shrink-0 transition-all duration-200 opacity-0 group-hover:opacity-100" />
                      </div>
                    </Link>
                    )
                  })}
                </div>
              </div>

              {/* RIGHT — analytics sidebar */}
              <div className="hidden lg:block py-8 sm:py-10 pl-12 relative">
                <div>
                  <p className="text-[20px] uppercase tracking-[0.25em] font-bold text-[#ffff] mb-6">Outbound</p>
                  {manifests.length === 0 ? (
                    <div className="space-y-3 py-2">
                      <TrendingUp className="w-5 h-5 text-[#484F58]" />
                      <p className="text-sm font-bold text-[#6E7681]">No data yet</p>
                      <p className="text-[12px] text-[#484F58] leading-relaxed max-w-[200px]">
                        Create your first trip manifest to see outbound analytics.
                      </p>
                      <Link href="/trip-manifest">
                        <span className="text-[11px] font-bold text-[#C1F85C] uppercase tracking-widest hover:underline cursor-pointer">
                          Get started →
                        </span>
                      </Link>
                    </div>
                  ) : (
                    <OutboundSidebar manifests={manifests} onExpand={() => setShowAnalyticsModal(true)} />
                  )}
                </div>
                {hoveredService && (
                  <div className="absolute inset-0 z-10 rounded-2xl border border-white/10 bg-[#161B22]/35 px-4 py-6 backdrop-blur-2xl shadow-[0_8px_32px_rgba(0,0,0,0.35)] animate-in fade-in slide-in-from-left-2 duration-200 sm:px-5 sm:py-8">
                    <div aria-live="polite">
                    <div className="flex items-center gap-3 mb-5">
                      <div className="w-9 h-9 flex items-center justify-center rounded-lg border border-white/30 bg-white/10">
                        <hoveredService.icon className="w-4 h-4 text-white" strokeWidth={1.5} />
                      </div>
                      <div>
                        <p className="text-[9px] uppercase tracking-[0.2em] font-bold text-[#6E7681]">Preview</p>
                        <h2 className="text-sm font-semibold text-white">{hoveredService.label}</h2>
                      </div>
                    </div>
                    <p className="text-[12px] text-[#8B949E] leading-relaxed mb-5">{hoveredService.desc}</p>
                    <div className="rounded-lg border border-[#30363D] bg-[#0D1117] overflow-hidden mb-4 shadow-lg">
                      <div className="h-7 flex items-center gap-1.5 px-2.5 border-b border-[#30363D] bg-[#161B22]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#F85149]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-[#F5A623]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-[#3FB950]" />
                        <span className="ml-1 text-[8px] text-[#6E7681] truncate">{hoveredService.label} workspace</span>
                      </div>
                      <div className="flex min-h-[150px]">
                        <div className="min-w-0 flex-1 p-2.5">
                          <p className="text-[7px] uppercase tracking-[0.16em] font-bold text-[#6E7681]">
                            {hoveredService.href === '/trip-manifest' ? 'Workspace' : 'Workspace'}
                          </p>
                          <p className="text-[11px] font-bold text-[#C1F85C] mt-0.5 mb-2">
                            {hoveredService.href === '/trip-manifest' ? 'Create Manifest' : hoveredService.label}
                          </p>
                          <div className="space-y-1.5">
                            {(hoveredService.href === '/trip-manifest'
                              ? ['Trip Info · Enter truck and trip details', 'Scan Docs · Add delivery documents', 'Review · Confirm and save the manifest']
                              : hoveredService.preview
                            ).slice(0, 3).map((item, index) => (
                              <div key={item} className="flex items-center gap-1.5 rounded border border-[#21262D] bg-[#161B22] p-1.5">
                                <span className="w-3 h-3 flex-shrink-0 rounded-sm bg-white/10 text-[6px] text-white flex items-center justify-center">
                                  {index + 1}
                                </span>
                                <span className="text-[7px] leading-tight text-[#8B949E]">{item}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#30363D] bg-[#161B22] p-4">
                      <p className="text-[9px] uppercase tracking-[0.18em] font-bold text-[#6E7681] mb-3">
                        {hoveredService.href === '/trip-manifest' ? 'Inside this service' : 'Inside this service'}
                      </p>
                      <div className="space-y-3">
                        {hoveredService.preview.map((item, index) => (
                          <div key={item} className="flex items-start gap-2.5">
                            <span className="mt-0.5 w-4 h-4 flex-shrink-0 rounded-full border border-white/30 text-[9px] text-white flex items-center justify-center">
                              {String(index + 1).padStart(2, '0')}
                            </span>
                            <p className="text-[11px] leading-relaxed text-[#B1BAC4]">{item}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                      <p className="mt-4 text-[9px] uppercase tracking-widest text-[#484F58]">Click to open service</p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="border-t border-[#21262D] py-5 flex items-center justify-between">
              <p className="text-[11px] text-[#484F58]">SF Express · Cebu Warehouse</p>
              <p className="text-[11px] text-[#484F58]">{new Date().getFullYear()}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}