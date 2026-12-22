'use client'

import { useMemo, useState, useEffect, useRef } from 'react'
import { getDispatchedQty, type TripManifest } from '@/lib/services/tripManifestService'

// ── Design tokens (original palette, purple replaced with white) ─────────────
const C = {
  bg:           '#0D1117',
  surface:      '#161B22',
  surfaceHover: '#21262D',
  border:       '#30363D',
  borderHover:  '#8B949E',
  divider:      '#21262D',

  accent:       '#FFFFFF',
  accentSoft:   'rgba(255,255,255,0.08)',
  accentGlow:   'rgba(255,255,255,0.18)',

  lime:         '#C1F85C',
  limeSoft:     'rgba(193,248,92,0.12)',
  limeGlow:     'rgba(193,248,92,0.30)',

  up:           '#34d399',
  down:         '#f87171',

  textPrimary:  '#C9D1D9',
  textSilver:   '#B1BAC4',
  textSub:      '#8B949E',
  textMuted:    '#6E7681',
  textGhost:    '#484F58',
  mar:    '#9D7BF8',
}

// ── Constants ─────────────────────────────────────────────────────────────────

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const FLEET_COLORS = ['#C1F85C', '#60A5FA', '#F472B6', '#FBBF24', '#A78BFA', '#34D399']

// ── Hooks ─────────────────────────────────────────────────────────────────────

function useCountUp(target: number, duration = 1000, trigger = true) {
  const [value, setValue] = useState(0)
  useEffect(() => {
    if (!trigger || target === 0) { setValue(0); return }
    let start: number | null = null
    let raf: number
    const step = (ts: number) => {
      if (!start) start = ts
      const progress = Math.min((ts - start) / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 4)
      setValue(Math.floor(eased * target))
      if (progress < 1) raf = requestAnimationFrame(step)
      else setValue(target)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target, duration, trigger])
  return value
}

function useInView(ref: React.RefObject<Element>) {
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) setInView(true) }, { threshold: 0.1 })
    obs.observe(el)
    return () => obs.disconnect()
  }, [ref])
  return inView
}

// ── Data builders ─────────────────────────────────────────────────────────────

type MonthPoint = {
  label: string
  year: number
  month: number
  totalQty: number
  totalTrips: number
  totalDocs: number
  totalCbm: number
}

function buildMonthlyData(manifests: TripManifest[], months = 6): MonthPoint[] {
  const now = new Date()
  return Array.from({ length: months }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 1)
    const relevant = manifests.filter(m => {
      const md = new Date(m.manifest_date || m.created_at || '')
      return md.getFullYear() === d.getFullYear() && md.getMonth() === d.getMonth()
    })
    const totalQty   = relevant.reduce((s, m) => s + (m.items || []).reduce((si, it) => si + (it.total_quantity || 0), 0), 0)
    const totalTrips = relevant.length
    const totalCbm   = relevant.reduce((s, m) => s + manifestCbm(m), 0)
    const totalDocs  = relevant.reduce((s, m) => s + (m.items?.length || 0), 0)
    return { label: MONTH_LABELS[d.getMonth()], year: d.getFullYear(), month: d.getMonth(), totalCbm, totalQty, totalTrips, totalDocs }
  })
}

function calcDelta(curr: number, prev: number): number | null {
  return prev === 0 ? null : Math.round(((curr - prev) / prev) * 100)
}

function monthSeries(manifests: TripManifest[], months: number, pick: (m: TripManifest) => number): number[] {
  const now = new Date()
  return Array.from({ length: months }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 1)
    return manifests.reduce((sum, m) => {
      const md = new Date(m.manifest_date || m.created_at || '')
      return md.getFullYear() === d.getFullYear() && md.getMonth() === d.getMonth() ? sum + pick(m) : sum
    }, 0)
  })
}

const manifestQty = (m: TripManifest) => (m.items || []).reduce((s, i) => s + (i.total_quantity || 0), 0)

// Change total_cbm here if your item field has another name
const itemCbm = (it: object) => Number((it as { total_cbm?: number | string }).total_cbm) || 0
const manifestCbm = (m: TripManifest) => (m.items || []).reduce((s, i) => s + itemCbm(i), 0)
const fmtNum = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 2 })

// ── Smooth line helper (monotone cubic, no overshoot) ────────────────────────

type Pt = { x: number; y: number }

function smoothPath(pts: Pt[]): string {
  const n = pts.length
  if (n === 0) return ''
  if (n === 1) return `M${pts[0].x},${pts[0].y}`

  const dx: number[] = []
  const m: number[] = []
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1].x - pts[i].x
    m[i] = (pts[i + 1].y - pts[i].y) / dx[i]
  }

  const t: number[] = new Array(n)
  t[0] = m[0]
  t[n - 1] = m[n - 2]
  for (let i = 1; i < n - 1; i++) {
    t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2
  }
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue }
    const a = t[i] / m[i]
    const b = t[i + 1] / m[i]
    const s = a * a + b * b
    if (s > 9) {
      const tau = 3 / Math.sqrt(s)
      t[i] = tau * a * m[i]
      t[i + 1] = tau * b * m[i]
    }
  }

  let d = `M${pts[0].x},${pts[0].y}`
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3
    d += ` C${pts[i].x + h},${pts[i].y + t[i] * h} ${pts[i + 1].x - h},${pts[i + 1].y - t[i + 1] * h} ${pts[i + 1].x},${pts[i + 1].y}`
  }
  return d
}

// ── Sparkline (mini market-card chart) ───────────────────────────────────────

function Sparkline({ values, color = C.lime, id }: { values: number[]; color?: string; id: string }) {
  const W = 100
  const H = 40
  if (values.length < 2) return null
  const min  = Math.min(...values)
  const max  = Math.max(...values)
  const span = max - min || 1
  const pts: Pt[] = values.map((v, i) => ({
    x: (i / (values.length - 1)) * W,
    y: max === min ? H / 2 : H - 4 - ((v - min) / span) * (H - 8),
  }))
  const line = smoothPath(pts)
  const area = `${line} L${W},${H} L0,${H} Z`
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-full block">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={1.75} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

// ── Delta badge ───────────────────────────────────────────────────────────────

function DeltaBadge({ value, size = 'sm', pill = false }: { value: number | null; size?: 'xs' | 'sm'; pill?: boolean }) {
  if (value === null) return <span className="text-[10px] font-mono" style={{ color: C.textMuted }}>—</span>
  const flat = value === 0
  const pos = value > 0
  const color = flat ? C.textSub : pos ? C.up : C.down
  const cls = size === 'xs' ? 'text-[10px]' : 'text-[10px]'
  return (
    <span
      className={`inline-flex items-center gap-1 font-mono font-bold tabular-nums ${cls} ${pill ? 'px-2 py-1 rounded-md' : ''}`}
      style={{ color, background: pill ? (flat ? C.accentSoft : pos ? 'rgba(52,211,153,0.12)' : 'rgba(248,113,113,0.12)') : 'transparent' }}
    >
      <span className="text-[7px] leading-none">{flat ? '–' : pos ? '▲' : '▼'}</span>
      {Math.abs(value)}%
    </span>
  )
}

// ── Animated number ───────────────────────────────────────────────────────────

function AnimatedNumber({ value, format = 'number' }: { value: number; format?: 'number' | 'compact' }) {
  const ref = useRef<HTMLSpanElement>(null!)
  const inView = useInView(ref)
  const count = useCountUp(value, 900, inView)
  const display = format === 'compact' && count >= 1000
    ? `${(count / 1000).toFixed(1)}k`
    : count.toLocaleString()
  return <span ref={ref}>{display}</span>
}

// ── Price-style area chart ───────────────────────────────────────────────────

type Metric = 'totalQty' | 'totalCbm' | 'totalTrips' | 'totalDocs'
type Range = 3 | 6 | 12

const RANGES: { key: Range; label: string }[] = [
  { key: 3,  label: '3M' },
  { key: 6,  label: '6M' },
  { key: 12, label: '1Y' },
]

const METRIC_UNIT: Record<Metric, string> = { totalQty: 'units', totalCbm: 'cbm', totalTrips: 'trips', totalDocs: 'docs' }



function AreaGraph({ manifests, activeMetric }: { manifests: TripManifest[]; activeMetric: Metric }) {
  const [range, setRange]     = useState<Range>(6)
  const [hovered, setHovered] = useState<number | null>(null)
  const [mounted, setMounted] = useState(false)
  const [width, setWidth]     = useState(0)
  const [height, setHeight] = useState(0)

  const wrapRef = useRef<HTMLDivElement>(null!)
  const inView  = useInView(wrapRef)

  const data = useMemo(() => buildMonthlyData(manifests, range), [manifests, range])
  const color = C.accent
  const glow  = C.accentGlow

  useEffect(() => {
    if (!inView) return
    const t = setTimeout(() => setMounted(true), 100)
    return () => clearTimeout(t)
  }, [inView])

  // Redraw the line when range or metric changes
  useEffect(() => {
    setMounted(false)
    const t = setTimeout(() => setMounted(true), 60)
    return () => clearTimeout(t)
  }, [range, activeMetric])

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    setWidth(el.clientWidth)
    const ro = new ResizeObserver(([e]) => { setWidth(e.contentRect.width); setHeight(e.contentRect.height) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const values  = data.map(d => d[activeMetric])
  const n       = data.length
  const allZero = values.every(v => v === 0)

  const H = Math.max(height, 180)
  const PAD = { t: 16, r: 68, b: 30, l: 8 }
  const plotW = Math.max(width - PAD.l - PAD.r, 1)
  const plotH = H - PAD.t - PAD.b

  const min = Math.min(...values)
  const max = Math.max(...values)
  let lo: number
  let hi: number
  if (max === min) {
    lo = 0
    hi = Math.max(max * 1.2, 1)
  } else {
    const pad = (max - min) * 0.18
    lo = Math.max(min - pad, 0)
    hi = max + pad
  }

  const xs = (i: number) => PAD.l + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW)
  const ys = (v: number) => PAD.t + plotH - ((v - lo) / (hi - lo)) * plotH

  const pts: Pt[] = values.map((v, i) => ({ x: xs(i), y: ys(v) }))
  const line  = smoothPath(pts)
  const baseY = PAD.t + plotH
  const area  = pts.length > 1 ? `${line} L${pts[n - 1].x},${baseY} L${pts[0].x},${baseY} Z` : ''

  const shownIdx   = hovered ?? n - 1
  const shown      = data[shownIdx]
  const shownVal   = values[shownIdx]
  const shownDelta = shownIdx > 0 ? calcDelta(shownVal, values[shownIdx - 1]) : null

  const ticks   = Array.from({ length: 3 }, (_, i) => lo + ((hi - lo) * i) / 2)
  const fmtTick = (v: number) => (v >= 10000 ? `${(v / 1000).toFixed(0)}k` : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : Number(v.toFixed(activeMetric === 'totalCbm' ? 1 : 0)).toString())

  const labelEvery = n > 6 ? 2 : 1
  

  const handleMove = (clientX: number, rect: DOMRect) => {
    const mx = clientX - rect.left - PAD.l
    const idx = Math.round((mx / plotW) * (n - 1))
    setHovered(Math.min(Math.max(idx, 0), n - 1))
  }

  if (allZero) {
    return (
      <div className="min-h-0 flex-1 flex items-center justify-center rounded-2xl sm:rounded-3xl" style={{ background: C.surface, border: `1px solid ${C.divider}` }}>
        <p className="text-[11px] uppercase tracking-[0.2em] font-bold" style={{ color: C.textMuted }}>No data for this period</p>
      </div>
    )
  }

  const lastY = ys(values[n - 1])

  return (
    <div className="min-h-0 flex-1 flex flex-col rounded-2xl sm:rounded-3xl p-3 select-none" style={{ background: C.surface, border: `1px solid ${C.divider}` }}>
      {/* Price-style readout + range pills */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-2">
        <div>
          <p className="text-[10px] uppercase tracking-widest font-bold mb-2" style={{ color: C.textMuted }}>
            {hovered === null ? 'Latest' : `${shown.label} ${shown.year}`}
          </p>
          <p className="font-bold tabular-nums leading-none text-white font-mono" style={{ fontSize: 'clamp(1.8rem, 4vw, 2.6rem)' }}>
            {fmtNum(shownVal)}
            <span className="text-[11px] uppercase tracking-widest font-bold ml-2" style={{ color: C.textMuted }}>{METRIC_UNIT[activeMetric]}</span>
          </p>
          <div className="mt-3">
            <DeltaBadge value={shownDelta} pill />
          </div>
        </div>

        <div className="self-start flex rounded-full p-1 gap-1" style={{ background: C.bg, border: `1px solid ${C.divider}` }}>
          {RANGES.map(r => (
            <button
              key={r.key}
              type="button"
              aria-pressed={range === r.key}
              title={`Show the last ${r.key} months`}
              onClick={() => setRange(r.key)}
              className="px-3.5 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              style={{
                background: range === r.key ? C.accent : 'transparent',
                color: range === r.key ? '#0D1117' : C.textSub,
              }}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Chart */}
      <div ref={wrapRef} className="relative w-full flex-1 min-h-[180px]">
        {width > 0 && (
          <svg
            width={width}
            height={H}
            className="absolute left-0 top-0 touch-none cursor-pointer"
            onClick={() => { const d = data[hovered ?? n - 1]; openDrill({ title: `${d.label} ${d.year}`, match: m => { const x = new Date(m.manifest_date || m.created_at || ''); return x.getFullYear() === d.year && x.getMonth() === d.month } }) }}
            onMouseMove={e => handleMove(e.clientX, e.currentTarget.getBoundingClientRect())}
            onMouseLeave={() => setHovered(null)}
            onTouchMove={e => handleMove(e.touches[0].clientX, e.currentTarget.getBoundingClientRect())}
            onTouchEnd={() => setHovered(null)}
          >
            <defs>
              <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%"   stopColor={color} stopOpacity="0.30" />
                <stop offset="70%"  stopColor={color} stopOpacity="0.05" />
                <stop offset="100%" stopColor={color} stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Grid + right axis */}
            {ticks.map((v, i) => (
              <g key={i}>
                <line x1={PAD.l} x2={PAD.l + plotW} y1={ys(v)} y2={ys(v)} stroke={C.divider} strokeWidth={1} />
                <text x={PAD.l + plotW + 12} y={ys(v) + 3} fontSize={10} fontFamily="ui-monospace, monospace" fill={C.textGhost}>
                  {fmtTick(v)}
                </text>
              </g>
            ))}

            {/* Area + line */}
            <path d={area} fill="url(#areaFill)" style={{ opacity: mounted ? 1 : 0, transition: 'opacity 0.9s ease 0.3s' }} />
            <path
              d={line}
              fill="none"
              stroke={color}
              strokeWidth={2.25}
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={1}
              style={{
                strokeDasharray: 1,
                strokeDashoffset: mounted ? 0 : 1,
                transition: 'stroke-dashoffset 1.2s cubic-bezier(0.16, 1, 0.3, 1)',
                filter: `drop-shadow(0 0 6px ${glow})`,
              }}
            />

            {/* Current value line + price tag */}
            <line x1={PAD.l} x2={PAD.l + plotW} y1={lastY} y2={lastY} stroke={color} strokeOpacity={0.35} strokeDasharray="3 4" />
            <rect x={PAD.l + plotW + 4} y={lastY - 10} width={PAD.r - 8} height={20} rx={4} fill={color} />
            <text
              x={PAD.l + plotW + 4 + (PAD.r - 8) / 2} y={lastY + 3.5}
              textAnchor="middle" fontSize={10} fontWeight={700}
              fontFamily="ui-monospace, monospace" fill="#0D1117"
            >
              {fmtTick(values[n - 1])}
            </text>

            {/* Live dot on latest point */}
            {hovered === null && (
              <g style={{ opacity: mounted ? 1 : 0, transition: 'opacity 0.3s ease 1.1s' }}>
                <circle cx={pts[n - 1].x} cy={pts[n - 1].y} r={4} fill={color} />
                <circle cx={pts[n - 1].x} cy={pts[n - 1].y} r={4} fill="none" stroke={color} strokeWidth={1.5}>
                  <animate attributeName="r" values="4;11" dur="1.8s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0.6;0" dur="1.8s" repeatCount="indefinite" />
                </circle>
              </g>
            )}

            {/* X labels */}
            {data.map((d, i) =>
              i % labelEvery === 0 || i === n - 1 ? (
                <text
                  key={`${d.label}-${d.year}`}
                  x={xs(i)} y={H - 8}
                  textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}
                  fontSize={10} fontFamily="ui-monospace, monospace"
                  fill={hovered === i ? C.accent : C.textMuted}
                >
                  {d.label}
                </text>
              ) : null
            )}

            {/* Crosshair */}
            {hovered !== null && (
              <g pointerEvents="none">
                <line x1={xs(hovered)} x2={xs(hovered)} y1={PAD.t} y2={baseY} stroke={C.accent} strokeOpacity={0.4} strokeDasharray="3 4" />
                <line x1={PAD.l} x2={PAD.l + plotW} y1={ys(shownVal)} y2={ys(shownVal)} stroke={C.accent} strokeOpacity={0.25} strokeDasharray="3 4" />
                <circle cx={xs(hovered)} cy={ys(shownVal)} r={9} fill={color} fillOpacity={0.18} />
                <circle cx={xs(hovered)} cy={ys(shownVal)} r={4.5} fill={C.bg} stroke={C.accent} strokeWidth={2} />
                <rect x={PAD.l + plotW + 4} y={ys(shownVal) - 10} width={PAD.r - 8} height={20} rx={4} fill={C.accent} />
                <text
                  x={PAD.l + plotW + 4 + (PAD.r - 8) / 2} y={ys(shownVal) + 3.5}
                  textAnchor="middle" fontSize={10} fontWeight={700}
                  fontFamily="ui-monospace, monospace" fill="#0D1117"
                >
                  {fmtTick(shownVal)}
                </text>
              </g>
            )}
          </svg>
        )}
{hovered !== null && (
  <div className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-mono shadow-lg transition-all duration-150"
    style={{
      left: Math.min(Math.max(xs(hovered), 60), width - 60),
      top: Math.max(ys(shownVal) - 38, 0),
      background: C.surfaceHover, border: `1px solid ${C.border}`, color: C.textPrimary,
    }}>
    {shown.label}: <b className="text-white">{fmtNum(shownVal)}</b> {METRIC_UNIT[activeMetric]}
  </div>
)}

      </div>

      </div>
  )
}

// ── Allocation chart (portfolio-style donut) ─────────────────────────────────

function RingChart({ data, centerLabel = 'Total' }: { data: { label: string; value: number; color: string }[]; centerLabel?: string }) {
  const total = data.reduce((s, d) => s + d.value, 0)
  const [hovered, setHovered] = useState<number | null>(null)
  const [mounted, setMounted] = useState(false)
  const ref = useRef<HTMLDivElement>(null!)
  const inView = useInView(ref)

  useEffect(() => { if (inView) { const t = setTimeout(() => setMounted(true), 200); return () => clearTimeout(t) } }, [inView])

  if (total === 0) return null

  const SIZE = 132, STROKE = 18
  const R = (SIZE - STROKE) / 2
  const CIRC = 2 * Math.PI * R
  let offset = 0
  const active = hovered === null ? null : data[hovered]

  return (
    <div ref={ref} className="flex items-center gap-4">
      <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
        <svg width={SIZE} height={SIZE} className="-rotate-90 overflow-visible">
          {data.map((d, i) => {
            const len = (d.value / total) * CIRC
            const start = offset
            offset += len
            return (
              <circle key={d.label} cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke={d.color}
                strokeWidth={hovered === i ? STROKE + 6 : STROKE}
                strokeDasharray={`${mounted ? Math.max(len - 2, 1) : 0} ${CIRC}`}
                strokeDashoffset={-start}
                opacity={hovered === null || hovered === i ? 1 : 0.3}
                style={{ transition: 'all .6s cubic-bezier(.22,1,.36,1)' }}
                onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)} />
            )
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-xl font-bold font-mono text-white">
            {active ? `${Math.round((active.value / total) * 100)}%` : total.toLocaleString()}
          </span>
          <span className="max-w-[80px] truncate text-[10px]" style={{ color: C.textMuted }}>{active?.label ?? centerLabel}</span>
        </div>
      </div>
      <div className="flex-1 min-w-0">
        {data.map((d, i) => (
          <div key={d.label}
            {...clickable({ title: d.label, match: m => d.label === 'Other' ? !!m.truck_type && !data.some(x => x.label === m.truck_type) : m.truck_type === d.label })}
            onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)}
            className="flex items-center gap-2 rounded-md px-2 py-1 text-[12px] hover:bg-white/5">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: d.color }} />
            <span className="flex-1 truncate" style={{ color: C.textSilver }}>{d.label}</span>
            <span className="font-mono font-bold text-white">{d.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Market table (exchange-style ranked list) ───────────────────────────────

type MarketItem = {
  name: string
  sub: string
  value: number
  unit: string
  series: number[]
  view: View
}

function MarketTable({ items, valueLabel }: { items: MarketItem[]; valueLabel: string }) {
  return (
    <div>
      <div className="flex items-center gap-4 px-4 pb-3" style={{ borderBottom: `1px solid ${C.divider}` }}>
        <span className="flex-1 text-[10px] uppercase tracking-widest font-bold" style={{ color: C.textGhost }}># Name</span>
        <span className="hidden sm:block w-24 text-center text-[10px] uppercase tracking-widest font-bold" style={{ color: C.textGhost }}>6M trend</span>
        <span className="w-16 text-right text-[10px] uppercase tracking-widest font-bold" style={{ color: C.textGhost }}>1M</span>
        <span className="w-24 text-right text-[10px] uppercase tracking-widest font-bold" style={{ color: C.textGhost }}>{valueLabel}</span>
      </div>

      {items.map((it, i) => {
        const last  = it.series[it.series.length - 1] ?? 0
        const prev  = it.series[it.series.length - 2] ?? 0
        const delta = calcDelta(last, prev)
        const trendColor = delta === null || delta === 0 ? C.textGhost : delta > 0 ? C.lime : C.down
        const isTop = i === 0
        return (
          <div
            key={it.name}
            {...clickable(it.view)}
            className="group flex items-center gap-4 py-4 px-4 rounded-2xl transition-colors duration-150 hover:bg-white/[0.03]"
            style={{ borderBottom: `1px solid ${C.divider}` }}
          >
            <div className="flex-1 min-w-0 flex items-center gap-3">
              <span className="text-[11px] font-mono font-bold w-5 flex-shrink-0" style={{ color: isTop ? C.textPrimary : C.textGhost }}>
                {String(i + 1).padStart(2, '0')}
              </span>
              <div
                className="w-9 h-9 flex-shrink-0 flex items-center justify-center text-[12px] font-bold rounded-full"
                style={{
                  background: isTop ? C.lime : C.surface,
                  border: isTop ? 'none' : `1px solid ${C.border}`,
                  color: isTop ? '#0D1117' : C.textSilver,
                }}
              >
                {it.name.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-[14px] font-semibold truncate group-hover:text-white transition-colors" style={{ color: C.textSilver }}>{it.name}</p>
                <p className="text-[11px] font-mono mt-0.5 truncate" style={{ color: C.textMuted }}>{it.sub}</p>
              </div>
            </div>

            <div className="hidden sm:block w-24 h-8">
              <Sparkline values={it.series} id={`mk-${i}-${it.name.replace(/[^a-zA-Z0-9]/g, '')}`} color={trendColor} />
            </div>

            <div className="w-16 text-right">
              <DeltaBadge value={delta} size="xs" />
            </div>

            <div className="w-24 text-right">
              <p className="text-[18px] font-bold tabular-nums leading-none font-mono" style={{ color: C.textPrimary }}>{it.value.toLocaleString()}</p>
              <p className="text-[10px] uppercase tracking-widest font-bold mt-1" style={{ color: C.textGhost }}>{it.unit}</p>
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ── Top destinations ──────────────────────────────────────────────────────────

function TopDestinations({ manifests }: { manifests: TripManifest[] }) {
  const [query, setQuery]     = useState('')
  const [showAll, setShowAll] = useState(false)

  const all = useMemo(() => {
    const map = new Map<string, { qty: number; docs: number; cbm: number }>()
    manifests.forEach(m => {
      ;(m.items || []).forEach(it => {
        const name = it.ship_to_name?.trim() || 'Unknown'
        const ex = map.get(name) || { qty: 0, docs: 0, cbm: 0 }
        map.set(name, { qty: ex.qty + (it.total_quantity || 0), docs: ex.docs + 1, cbm: ex.cbm + itemCbm(it) })
      })
    })
    return [...map.entries()].map(([name, s]) => ({ name, ...s })).sort((a, b) => b.qty - a.qty)
  }, [manifests])

  const totalQty = useMemo(() => all.reduce((s, d) => s + d.qty, 0), [all])
  const searching = query.trim().length > 0

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? all.filter(d => d.name.toLowerCase().includes(q)) : all
  }, [all, query])

  const visibleCount = searching ? filtered.length : showAll ? Math.min(filtered.length, 25) : Math.min(filtered.length, 5)

  const items: MarketItem[] = useMemo(() => {
    const denom = totalQty || 1
    return filtered.slice(0, visibleCount).map(d => ({
      name: d.name,
      sub: `${Math.round((d.qty / denom) * 100)}% of all units · ${d.docs} document${d.docs !== 1 ? 's' : ''}`,
      value: d.qty,
      unit: `${fmtNum(d.cbm)} cbm`,
      view: { title: d.name, match: m => (m.items || []).some(it => (it.ship_to_name?.trim() || 'Unknown') === d.name) },
      series: monthSeries(manifests, 6, m =>
        (m.items || [])
          .filter(it => (it.ship_to_name?.trim() || 'Unknown') === d.name)
          .reduce((s, it) => s + (it.total_quantity || 0), 0)
      ),
    }))
  }, [filtered, visibleCount, manifests, totalQty])

  if (!all.length) return <EmptyState label="No destination data yet" />

  const avgQty = Math.round(totalQty / all.length)
  const canExpand = !searching && filtered.length > 5

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-2 sm:gap-4 p-3 sm:p-4 rounded-2xl sm:rounded-3xl" style={{ background: C.surface }}>
        <div className="text-center">
          <p className="min-h-7 text-[8px] sm:text-[10px] uppercase tracking-wide sm:tracking-widest font-bold leading-tight" style={{ color: C.accent }}>Locations</p>
          <p className="text-base sm:text-[20px] font-bold mt-1 font-mono" style={{ color: C.accent }}>{all.length}</p>
        </div>
        <div className="text-center">
          <p className="min-h-7 text-[8px] sm:text-[10px] uppercase tracking-wide sm:tracking-widest font-bold leading-tight" style={{ color: C.accent }}>Total units</p>
          <p className="text-base sm:text-[20px] font-bold mt-1 font-mono" style={{ color: C.accent }}>{totalQty.toLocaleString()}</p>
        </div>
        <div className="text-center">
          <p className="min-h-7 text-[8px] sm:text-[10px] uppercase tracking-wide sm:tracking-widest font-bold leading-tight" style={{ color: C.accent }}>Avg per location</p>
          <p className="text-base sm:text-[20px] font-bold mt-1 font-mono" style={{ color: C.accent }}>{avgQty.toLocaleString()}</p>
        </div>
      </div>

      <SearchBox value={query} onChange={setQuery} placeholder="Search destinations" />

      {items.length === 0 ? (
        <p className="text-center text-[13px] py-10" style={{ color: C.textMuted }}>
          No destination matches &ldquo;{query.trim()}&rdquo;. Try a shorter name.
        </p>
      ) : (
        <MarketTable items={items} valueLabel="Units" />
      )}

      {canExpand && (
        <ShowMore expanded={showAll} onToggle={() => setShowAll(v => !v)} extra={Math.min(filtered.length, 25) - 5} />
      )}
    </div>
  )
}

// ── Top truckers ──────────────────────────────────────────────────────────────

function TopTruckers({ manifests }: { manifests: TripManifest[] }) {
  const [showAll, setShowAll] = useState(false)
  const truckers = useMemo(() => {
    const map = new Map<string, { trips: number; qty: number; cbm: number }>()
    manifests.forEach(m => {
      const name = m.trucker?.trim() || 'Unknown'
      const ex = map.get(name) || { trips: 0, qty: 0, cbm: 0 }
      map.set(name, { trips: ex.trips + 1, qty: ex.qty + manifestQty(m), cbm: ex.cbm + manifestCbm(m) })
    })
    return [...map.entries()].map(([name, s]) => ({ name, ...s })).sort((a, b) => b.trips - a.trips)
  }, [manifests])

  const items: MarketItem[] = useMemo(() =>
    truckers.slice(0, showAll ? 20 : 5).map(t => ({
      name: t.name,
      sub: `${t.qty.toLocaleString()} units · ${fmtNum(t.cbm)} cbm`,
      value: t.trips,
      unit: 'trips',
      view: { title: t.name, match: m => (m.trucker?.trim() || 'Unknown') === t.name, drivers: true },
      series: monthSeries(manifests.filter(m => (m.trucker?.trim() || 'Unknown') === t.name), 6, () => 1),
    })),
    [truckers, manifests, showAll]
  )

  const drivers = useMemo(() => {
    const map = new Map<string, number>()
    manifests.forEach(m => { const n = m.driver_name?.trim() || 'Unknown'; map.set(n, (map.get(n) || 0) + 1) })
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
  }, [manifests])

  const truckTypes = useMemo(() => {
    const map = new Map<string, number>()
    manifests.forEach(m => { if (m.truck_type) map.set(m.truck_type, (map.get(m.truck_type) || 0) + 1) })
    const sorted = [...map.entries()].sort((a, b) => b[1] - a[1])
    if (sorted.length <= 6) return sorted

    const visible = sorted.slice(0, 5)
    const otherCount = sorted.slice(5).reduce((sum, [, count]) => sum + count, 0)
    return [...visible, ['Other', otherCount] as [string, number]]
  }, [manifests])

  if (!truckers.length) return <EmptyState label="No trucker data yet" />

  return (
    <div className="space-y-4">
      <div>
        <SectionLabel>Trucking companies</SectionLabel>
        <MarketTable items={items} valueLabel="Trips" />
        {truckers.length > 5 && (
          <ShowMore expanded={showAll} onToggle={() => setShowAll(v => !v)} extra={Math.min(truckers.length, 20) - 5} />
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-4" style={{ borderTop: `1px solid ${C.divider}` }}>
        {truckTypes.length > 0 && (
          <div>
            <SectionLabel>Fleet allocation</SectionLabel>
            <div className="p-4 rounded-2xl" style={{ border: `1px solid ${C.divider}`, background: C.surface }}>
              <RingChart
                centerLabel="Trips"
                data={truckTypes.map(([type, count], i) => ({
                  label: type,
                  value: count,
                  color: FLEET_COLORS[i % FLEET_COLORS.length],
                }))}
              />
            </div>
          </div>
        )}

        {drivers.length > 0 && (
          <div>
            <SectionLabel>Top drivers</SectionLabel>
            <div className="rounded-2xl overflow-hidden" style={{ border: `1px solid ${C.divider}` }}>
              {drivers.map(([name, trips], i) => (
                <div
                  key={name}
                  {...clickable({ title: name, match: m => (m.driver_name?.trim() || 'Unknown') === name })}
                  className="flex items-center justify-between py-4 px-4"
                  style={{ borderBottom: i < drivers.length - 1 ? `1px solid ${C.divider}` : 'none', background: i % 2 === 0 ? 'transparent' : C.surface + '40' }}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-2 h-2 rounded-full" style={{ background: i === 0 ? C.lime : C.border }} />
                    <span className="text-[13px] font-semibold" style={{ color: i === 0 ? C.textPrimary : C.textSub }}>{name}</span>
                  </div>
                  <span className="text-[13px] font-bold font-mono tabular-nums px-3 py-1 rounded-md" style={{ color: C.accent, background: C.accentSoft }}>{trips}×</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Recent activity (transaction-list style) ────────────────────────────────

function RecentActivity({ manifests }: { manifests: TripManifest[] }) {
  const [showAll, setShowAll] = useState(false)
  const recent = useMemo(() =>
    [...manifests]
      .sort((a, b) =>
        new Date(b.manifest_date || b.created_at || '').getTime() -
        new Date(a.manifest_date || a.created_at || '').getTime()
      )
      ,
    [manifests]
  )
  const visible = recent.slice(0, showAll ? 25 : 5)
  if (!recent.length) return <EmptyState label="No activity yet" />

  return (
    <div className="rounded-3xl overflow-hidden" style={{ border: `1px solid ${C.divider}`, background: C.surface }}>
      {visible.map((m, idx) => {
        const qty  = manifestQty(m)
        const date = m.manifest_date
          ? new Date(m.manifest_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
          : '—'
        const isRecent = idx === 0

        return (
          <div
            key={m.id}
            {...clickable(tripView(m))}
            className="group flex items-center justify-between gap-4 py-4 px-5 transition-colors duration-150 hover:bg-white/[0.03]"
            style={{ borderBottom: idx < visible.length - 1 ? `1px solid ${C.divider}` : 'none' }}
          >
            <div className="flex items-center gap-4 min-w-0">
              <div
                className="w-10 h-10 rounded-full flex-shrink-0 flex items-center justify-center text-[15px] font-bold"
                style={{ background: C.limeSoft, color: C.lime }}
              >
                ↗
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold truncate font-mono group-hover:text-white transition-colors" style={{ color: C.textSilver }}>
                  {m.manifest_number || m.id?.slice(0, 8) || '—'}
                </p>
                <p className="text-[11px] mt-1 truncate" style={{ color: C.textMuted }}>
                  {m.driver_name || 'No driver'}
                  {m.trucker && ` · ${m.trucker}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 flex-shrink-0">
              {isRecent && (
                <span className="hidden sm:inline text-[10px] uppercase tracking-widest font-bold px-2.5 py-1 rounded-full" style={{ color: C.lime, background: C.limeSoft }}>
                  Latest
                </span>
              )}
              <div className="text-right">
                <p className="text-[18px] font-bold tabular-nums leading-none font-mono text-white">{qty.toLocaleString()}</p>
                <p className="text-[10px] uppercase tracking-widest font-bold mt-1.5" style={{ color: C.textGhost }}>{fmtNum(manifestCbm(m))} cbm · {date}</p>
              </div>
            </div>
          </div>
        )
      })}
      {recent.length > 5 && (
        <div className="p-3" style={{ borderTop: `1px solid ${C.divider}` }}>
          <ShowMore expanded={showAll} onToggle={() => setShowAll(v => !v)} extra={Math.min(recent.length, 25) - 5} />
        </div>
      )}
    </div>
  )
}

// ── Shared primitives ─────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-4 sm:mb-6">
      <p className="text-[11px] uppercase tracking-widest font-bold" style={{ color: C.textMuted }}>{children}</p>
    </div>
  )
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <input
      type="search"
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
      className="w-full rounded-full px-5 py-3 text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/60"
      style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.textPrimary }}
    />
  )
}

function ShowMore({ expanded, onToggle, extra }: { expanded: boolean; onToggle: () => void; extra: number }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      className="w-full mt-3 py-3 rounded-full text-[11px] font-bold uppercase tracking-widest transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
      style={{ color: C.textSub, border: `1px solid ${C.divider}` }}
    >
      {expanded ? 'Show less' : `Show ${extra} more`}
    </button>
  )
}

function EmptyState({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center gap-1">
      <p className="text-[12px] font-bold uppercase tracking-widest" style={{ color: C.textPrimary }}>{label}</p>
      <p className="text-[12px] mt-2 max-w-xs" style={{ color: C.textMuted }}>Save a manifest and this section will fill in on its own.</p>
    </div>
  )
}

// ── Full Analytics Panel ──────────────────────────────────────────────────────

// ── Click-through details ────────────────────────────────────────────────────

type View = { title: string; match: (m: TripManifest) => boolean; drivers?: boolean; trip?: boolean }

const openDrill = (view: View) => window.dispatchEvent(new CustomEvent<View>('drill', { detail: view }))

function clickable(view: View) {
  return {
    role: 'button' as const,
    tabIndex: 0,
    'data-drill': true,
    onClick: () => openDrill(view),
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDrill(view) } },
  }
}

const tripView = (m: TripManifest): View => ({ title: m.manifest_number || 'Manifest', match: x => x === m, trip: true })

function DrillRow({ view, title, sub, value }: { view: View; title: string; sub: string; value: string }) {
  return (
    <div {...clickable(view)} className="flex items-center justify-between gap-4 py-3 px-4 rounded-2xl hover:bg-white/[0.06]" style={{ borderBottom: `1px solid ${C.divider}` }}>
      <div className="min-w-0">
        <p className="text-[13px] font-semibold truncate" style={{ color: C.textSilver }}>{title}</p>
        <p className="text-[11px] truncate" style={{ color: C.textMuted }}>{sub}</p>
      </div>
      <span className="text-[13px] font-bold font-mono text-white flex-shrink-0">{value}</span>
    </div>
  )
}

function TripInfo({ m }: { m: TripManifest }) {
  const info = [
    ['Date', m.manifest_date],  ['Driver', m.driver_name], ['Trucker', m.trucker],
    ['Truck type', m.truck_type], ['Plate no.', m.plate_no], ['Container van', m.container_van_no], ['Seal no.', m.seal_no],
    ['Start', m.time_start], ['End', m.time_end], ['Units', fmtNum(manifestQty(m))], ['CBM', fmtNum(manifestCbm(m))], ['Remarks', m.remarks],
  ]
  return (
    <>
      <div className="grid grid-cols-2 gap-4 p-4 rounded-2xl mb-4" style={{ background: C.surface, border: `1px solid ${C.divider}` }}>
        {info.map(([k, v]) => (
          <div key={k}>
            <p className="text-[10px] uppercase tracking-widest font-bold" style={{ color: C.textGhost }}>{k}</p>
            <p className="text-[13px] break-words" style={{ color: C.textPrimary }}>{v || '—'}</p>
          </div>
        ))}
      </div>
      {(m.items || []).map((it, i) => (
        <div key={i} className="flex justify-between gap-4 py-3 px-4" style={{ borderBottom: `1px solid ${C.divider}` }}>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold truncate" style={{ color: C.textSilver }}>{it.ship_to_name || 'Unknown'}</p>
            <p className="text-[11px] font-mono" style={{ color: C.textMuted }}>{it.document_number}</p>
          </div>
          <div className="text-right font-mono flex-shrink-0">
            <p className="text-[13px] text-white">{fmtNum(getDispatchedQty(it))} / {fmtNum(it.total_quantity)}</p>
            <p className="text-[11px]" style={{ color: C.textMuted }}>{fmtNum(itemCbm(it))} cbm</p>
          </div>
        </div>
      ))}
    </>
  )
}

const MOTION = `
[data-drill]{cursor:pointer}
@keyframes drawerIn{from{transform:translateX(100%)}}
@keyframes drawerOut{to{transform:translateX(100%)}}
@keyframes fadeIn{from{opacity:0}}
@keyframes fadeOut{to{opacity:0}}
@keyframes fromRight{from{opacity:0;transform:translateX(24px)}}
@keyframes fromLeft{from{opacity:0;transform:translateX(-24px)}}
@media (prefers-reduced-motion:reduce){[data-motion]{animation-duration:1ms!important}}
`
const EASE = 'cubic-bezier(.22,1,.36,1)'

function Drill({ manifests }: { manifests: TripManifest[] }) {
  const [stack, setStack] = useState<View[]>([])
  const [closing, setClosing] = useState(false)
  const [dir, setDir] = useState<'fromRight' | 'fromLeft'>('fromRight')

  const back = () => {
    if (stack.length > 1) { setDir('fromLeft'); setStack(s => s.slice(0, -1)) }
    else setClosing(true)
  }

  useEffect(() => {
    const push = (e: Event) => {
      setClosing(false)
      setDir('fromRight')
      setStack(s => [...s, (e as CustomEvent<View>).detail])
    }
    window.addEventListener('drill', push)
    return () => window.removeEventListener('drill', push)
  }, [])

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && stack.length) back() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  })

  const view = stack[stack.length - 1]
  const list = view ? manifests.filter(view.match) : []
  const drivers = view?.drivers ? [...new Set(list.map(m => m.driver_name?.trim() || 'Unknown'))] : []

  return (
    <>
      <style>{MOTION}</style>
      {view && (
        <div data-motion className="absolute inset-0 z-20 flex justify-end overflow-hidden bg-black/60"
          style={{ animation: `${closing ? 'fadeOut' : 'fadeIn'} .28s ease forwards` }}
          onClick={() => setClosing(true)}>
          <div data-motion role="dialog" aria-label={view.title} className="h-full w-full max-w-md flex flex-col"
            style={{ background: C.bg, borderLeft: `1px solid ${C.border}`, animation: `${closing ? 'drawerOut' : 'drawerIn'} .28s ${EASE} forwards` }}
            onClick={e => e.stopPropagation()}
            onAnimationEnd={e => { if (closing && e.target === e.currentTarget) { setStack([]); setClosing(false) } }}>
            <div className="flex items-center gap-2 p-3" style={{ borderBottom: `1px solid ${C.divider}` }}>
              <button type="button" aria-label="Back" onClick={back}
                className="px-3 py-1.5 rounded-full text-white hover:bg-white/10">←</button>
              <p className="flex-1 truncate font-bold text-white">{view.title}</p>
            </div>
            <div data-motion key={stack.length} className="flex-1 overflow-y-auto p-3" style={{ animation: `${dir} .25s ${EASE}` }}>
              {view.trip && list[0] ? <TripInfo m={list[0]} /> : (
                <>
                  {drivers.map(d => {
                    const trips = list.filter(m => (m.driver_name?.trim() || 'Unknown') === d)
                    return <DrillRow key={d} title={d} sub="Driver" value={`${trips.length} trips`} view={{ title: d, match: m => trips.includes(m) }} />
                  })}
                  {list.map((m, i) => (
                    <DrillRow key={m.id || i} title={m.manifest_number || '—'} sub={`${m.manifest_date} · ${m.driver_name} · ${fmtNum(manifestCbm(m))} cbm`} value={`${fmtNum(manifestQty(m))} units`} view={tripView(m)} />
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}

type Tab = 'overview' | 'destinations' | 'truckers' | 'activity'

interface OutboundAnalyticsPanelProps {
  manifests: TripManifest[]
}

export function OutboundAnalyticsPanel({ manifests }: OutboundAnalyticsPanelProps) {
  const [activeMetric, setActiveMetric] = useState<Metric>('totalQty')
  const [activeTab,    setActiveTab]    = useState<Tab>('overview')

  const monthlyData    = useMemo(() => buildMonthlyData(manifests, 6), [manifests])
  const monthlyBreakdown = useMemo(() => buildMonthlyData(manifests, 6), [manifests])
  const current        = monthlyData[monthlyData.length - 1]
  const previous       = monthlyData[monthlyData.length - 2] || { totalQty: 0, totalCbm: 0, totalTrips: 0, totalDocs: 0 }
  
  
  
  

  const METRICS: { key: Metric; label: string; value: number; delta: number | null }[] = [
    { key: 'totalQty',   label: 'Units shipped', value: current.totalQty,   delta: calcDelta(current.totalQty,   previous.totalQty)   },
    { key: 'totalCbm',   label: 'CBM',   value: current.totalCbm,   delta: calcDelta(current.totalCbm,   previous.totalCbm)   },
    { key: 'totalTrips', label: 'Trips',         value: current.totalTrips, delta: calcDelta(current.totalTrips, previous.totalTrips) },
    { key: 'totalDocs',  label: 'Documents',     value: current.totalDocs,  delta: calcDelta(current.totalDocs,  previous.totalDocs)  },
  ]

  const activeInfo = METRICS.find(m => m.key === activeMetric) ?? METRICS[0]

  const TABS: { key: Tab; label: string }[] = [
    { key: 'overview',     label: 'Overview'     },
    { key: 'destinations', label: 'Destinations' },
    { key: 'truckers',     label: 'Truckers'     },
    { key: 'activity',     label: 'Activity'     },
  ]

  return (
    <div
      className="relative h-full overflow-hidden flex flex-col"
      style={{ background: C.bg, border: `1px solid ${C.divider}`, borderRadius: 16 }}
    >
      {/* ── Header ── */}
      <Drill manifests={manifests} />
      <style data-anim>{"\n@keyframes rise{from{opacity:0;transform:translateY(12px)}}\ndiv:has(> style[data-anim]) button[aria-pressed]{animation:rise .45s ease backwards;transition:translate .2s,background-color .2s,border-color .2s,color .2s}\ndiv:has(> style[data-anim]) button[aria-pressed]:hover{translate:0 -2px}\ndiv:has(> style[data-anim]) button[aria-pressed]:active{translate:0 1px}\ndiv:has(> style[data-anim]) button:nth-child(2){animation-delay:.06s}\ndiv:has(> style[data-anim]) button:nth-child(3){animation-delay:.12s}\ndiv:has(> style[data-anim]) button:nth-child(4){animation-delay:.18s}\ndiv:has(> style[data-anim]) [data-drill]{animation:rise .4s ease backwards;transition:translate .2s,background-color .2s}\ndiv:has(> style[data-anim]) [data-drill]:hover{translate:4px 0}\ndiv:has(> style[data-anim]) [data-drill]:nth-child(2){animation-delay:.04s}\ndiv:has(> style[data-anim]) [data-drill]:nth-child(3){animation-delay:.08s}\ndiv:has(> style[data-anim]) [data-drill]:nth-child(4){animation-delay:.12s}\ndiv:has(> style[data-anim]) [data-drill]:nth-child(5){animation-delay:.16s}\ndiv:has(> style[data-anim]) [data-drill]:nth-child(n+6){animation-delay:.2s}\n@media (prefers-reduced-motion:reduce){div:has(> style[data-anim]) *{animation:none!important;transition:none!important;translate:none!important}}\n"}</style>
      <div className="px-5 sm:px-8 pt-5 sm:pt-6 pb-4" style={{ borderBottom: `1px solid ${C.divider}` }}>

        {/* Title row */}
        <div className="flex items-start justify-between gap-5 mb-3">
          <div className="flex-1">
            <div className="flex items-center gap-2.5 mb-3">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-50" style={{ background: C.lime }} />
                <span className="relative inline-flex rounded-full h-2 w-2" style={{ background: C.mar}} />
              </span>
              <p className="text-[10px] uppercase tracking-[0.3em] text-white font-bold">Outbound analytics</p>
            </div>
            <h2 className="text-[clamp(1.6rem,4vw,2.6rem)] font-bold leading-[0.93] tracking-tight" style={{ color: C.lime, fontFamily: 'var(--font-bricolage)' }}>
              {manifests.length}
              <span className="font-normal" style={{ color: C.textGhost }}> manifest{manifests.length !== 1 ? 's' : ''}</span>
            </h2>
          </div>
          </div>

        {/* Market-card metric selector */}
        <div className="grid grid-cols-2 lg:grid-cols-4 auto-rows-fr gap-2 sm:gap-3 mb-4 sm:mb-5">
          {METRICS.map(({ key, label, value, delta }) => {
            const active = activeMetric === key
            return (
              <button
                key={key}
                onClick={() => setActiveMetric(key)}
                type="button"
                aria-pressed={active}
                title={`Show ${label.toLowerCase()} on the chart`}
                className="h-full flex flex-col text-left rounded-xl sm:rounded-2xl px-3 sm:px-5 py-3 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                style={{
                  background: active ? C.surface : 'transparent',
                  border: `1px solid ${active ? C.accent : C.border}`,
                }}
              >
                <div className="flex flex-1 items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-widest font-bold mb-3" style={{ color: active ? C.textPrimary : C.textGhost }}>
                      {label}
                    </p>
                    <p className="text-[clamp(1.15rem,2.5vw,1.8rem)] font-bold tabular-nums leading-none font-mono" style={{ color: C.textPrimary }}>
                      <AnimatedNumber value={value} />
                    </p>
                  </div>
                  <div className="flex-shrink-0 text-right">
                    <DeltaBadge value={delta} size="xs" pill />
                  </div>
                </div>
                </button>
            )
          })}
        </div>

        {/* Pill tabs */}
        <div className="inline-flex max-w-full overflow-x-auto rounded-full p-1 gap-1" style={{ background: C.surface, border: `1px solid ${C.divider}` }}>
          {TABS.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              type="button"
              aria-pressed={activeTab === key}
              className="px-3 sm:px-4 py-2 rounded-full text-[10px] sm:text-[11px] font-bold uppercase tracking-wider sm:tracking-widest transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              style={{
                background: activeTab === key ? C.accent : 'transparent',
                color: activeTab === key ? '#0D1117' : C.textMuted,
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Content ── */}
      <div className="p-3 sm:p-4 overflow-y-auto flex-1">
        <div data-motion key={activeTab} className="lg:h-full" style={{ animation: `fromRight .3s ${EASE}` }}>

        {activeTab === 'overview' && (
          <div className="space-y-4 sm:space-y-6 lg:h-full">

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 items-stretch lg:h-full">
              <div className="min-w-0 flex flex-col">
                <SectionLabel>
                  {activeInfo.label} over time
                </SectionLabel>
                <AreaGraph manifests={manifests} activeMetric={activeMetric} />
              </div>

              {/* Monthly breakdown */}
              <div className="min-w-0 flex flex-col">
                <SectionLabel>Monthly breakdown</SectionLabel>
                <div className="min-h-0 flex-1 rounded-2xl sm:rounded-3xl overflow-hidden flex flex-col" style={{ border: `1px solid ${C.divider}`, background: C.surface }}>
                  <div className="grid grid-cols-6 gap-1 py-2 px-3 sm:px-5" style={{ borderBottom: `1px solid ${C.divider}`, background: C.divider + '30' }}>
                    {['Month', 'Qty', 'CBM', 'Trips', 'Docs', 'Avg'].map(h => (
                      <span key={h} className="min-w-0 text-[9px] sm:text-[11px] uppercase tracking-wide sm:tracking-wider font-bold" style={{ color: C.textSilver }}>{h}</span>
                    ))}
                  </div>
                  <div className="flex-1 flex flex-col">
                    {[...monthlyBreakdown].reverse().map((d, i, arr) => {
                      const avg     = d.totalTrips > 0 ? Math.round(d.totalQty / d.totalTrips) : 0
                      const isCurr  = i === 0
                      const prevRow = i < arr.length - 1 ? arr[i + 1] : null
                      const qDelta  = prevRow ? calcDelta(d.totalQty, prevRow.totalQty) : null

                      return (
                        <div
                          key={`${d.label}-${d.year}`}
                          {...clickable({ title: `${d.label} ${d.year}`, match: m => { const x = new Date(m.manifest_date || m.created_at || ''); return x.getFullYear() === d.year && x.getMonth() === d.month } })}
                          className="grid grid-cols-6 gap-1 flex-1 items-center py-2 px-3 sm:px-5"
                          style={{
                            borderBottom: `1px solid ${C.divider}`,
                            background: isCurr ? C.accentSoft : i % 2 === 0 ? 'transparent' : C.divider + '10',
                          }}
                        >
                          <span className="min-w-0 text-[11px] sm:text-[13px] font-bold" style={{ color: isCurr ? C.accent : C.textSub }}>
                            {d.label}
                            {isCurr && <span className="ml-2 text-[10px] uppercase tracking-widest" style={{ color: C.lime }}>now</span>}
                          </span>
                          <span className="min-w-0 text-[11px] sm:text-[13px] font-bold tabular-nums" style={{ color: C.textPrimary }}>
                            {d.totalQty.toLocaleString()}
                            {qDelta !== null && (
                              <span className="ml-1.5 text-[10px] font-bold" style={{ color: qDelta >= 0 ? C.up : C.down }}>
                                {qDelta >= 0 ? '▲' : '▼'}{Math.abs(qDelta)}%
                              </span>
                            )}
                          </span>
                          <span className="min-w-0 text-[11px] sm:text-[13px] tabular-nums" style={{ color: C.textSub }}>{fmtNum(d.totalCbm)}</span>
                          <span className="min-w-0 text-[11px] sm:text-[13px] tabular-nums" style={{ color: C.textSub }}>{d.totalTrips}</span>
                          <span className="min-w-0 text-[11px] sm:text-[13px] tabular-nums" style={{ color: C.textSub }}>{d.totalDocs}</span>
                          <span className="min-w-0 text-[11px] sm:text-[13px] tabular-nums" style={{ color: C.textSub }}>{avg || '—'}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'destinations' && (
          <div>
            <SectionLabel>Top destinations</SectionLabel>
            <div className="mt-4">
              <TopDestinations manifests={manifests} />
            </div>
          </div>
        )}

        {activeTab === 'truckers' && <TopTruckers manifests={manifests} />}

        {activeTab === 'activity' && (
          <div>
            <SectionLabel>Recent manifests</SectionLabel>
            <div className="mt-4">
              <RecentActivity manifests={manifests} />
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  )
}

// ── Quick Access Card ─────────────────────────────────────────────────────────

export function OutboundQuickCard({ manifests, onClick }: { manifests: TripManifest[]; onClick: () => void }) {
  const monthlyData = useMemo(() => buildMonthlyData(manifests, 6), [manifests])
  const values      = monthlyData.map(d => d.totalQty)
  const curr        = values[values.length - 1]
  const prev        = values[values.length - 2]
  const delta       = calcDelta(curr, prev)

  return (
    <button
      onClick={onClick}
      type="button"
      className="group text-left w-full p-4 sm:p-5 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
      style={{ border: `1px solid ${C.border}`, background: C.surface, borderRadius: 16 }}
      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = C.borderHover }}
      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = C.border }}
    >
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className="text-[11px] uppercase tracking-widest font-bold mb-1 transition-colors group-hover:text-white" style={{ color: C.textMuted }}>Outbound</p>
          <p className="text-[22px] font-bold tabular-nums leading-none font-mono text-white">{curr.toLocaleString()}</p>
        </div>
        <DeltaBadge value={delta} size="xs" pill />
      </div>

      <div className="h-12">
        <Sparkline values={values} id="spark-quick" color={C.lime} />
      </div>

      <p className="text-[11px] uppercase tracking-widest font-bold mt-3" style={{ color: C.textGhost }}>{fmtNum(monthlyData[monthlyData.length - 1].totalCbm)} cbm</p>
    </button>
  )
}