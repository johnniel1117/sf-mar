'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'

// Mirrors the tokens in CreateManifestTab so the overlay matches the page.
const P = {
  red: '#D80C24',
  grid: '#FFFFFF',
  route: '#FFFFFF',
  stopFill: '#0D1117',
  label: '#8B949E',
  text: '#C9D1D9',
  accent: '#C1F85C',
  track: '#21262D',
} as const

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
const OVERLAY_TRANSITION_MS = 420

// Full dashed route, plus the same route split into one path per leg so each
// leg can be measured and "filled in" on its own.
const ROUTE_D = 'M60 300 C150 300 170 120 280 120 S400 260 480 240 S600 90 650 90'
const LEGS_D = [
  'M60 300 C150 300 170 120 280 120',
  'M280 120 C390 120 400 260 480 240',
  'M480 240 C560 220 600 90 650 90',
] as const

const STOPS = [
  { x: 60, y: 300, label: 'Warehouse' },
  { x: 280, y: 120, label: 'Sorting' },
  { x: 480, y: 240, label: 'In transit' },
  { x: 650, y: 90, label: 'Delivered' },
] as const

const DOT_R = 18
const LOGO_SCALE = 0.9
const LOGO_SIZE = (DOT_R * 2 * 1553 / 162) * LOGO_SCALE
const LOGO_TEXT_WIDTH = 320 * LOGO_SCALE
const LOGO_GROUP_WIDTH = LOGO_SIZE + LOGO_TEXT_WIDTH
const LOGO_REVEAL_DELAY_MS = 1800
const LOGO_REVEAL_MS = 900
// Coordinates of the red mark in the transparent sf-light.png asset.
const LOGO_RED_CENTER = { x: 1096 / 1553, y: 791 / 1552 }
const END = { x: 250, y: 190 } // where the dot settles into the logo's red circle
const HOLD = 400 // ms paused at each stop
const LEG_MS = 1200 // ms for an average-length leg
const GHOSTS = 6
const FINISH_SPEED = 2 // how much faster the route completes once loading is done
const FINALE_LOOP_MS = 2400 // finale length while still loading
const FINALE_DONE_MS = 2300 // finale length on the last pass

type Pt = { x: number; y: number }

interface RouteLoadingOverlayProps {
  label?: string
  processed?: number
  total?: number
  /** Set true when the work is finished; the animation completes its pass, then calls onFinished. */
  done?: boolean
  onFinished?: () => void
}

export function RouteLoadingOverlay({ label, processed, total, done = false, onFinished }: RouteLoadingOverlayProps) {
  const [visible, setVisible] = useState(false)
  const [exiting, setExiting] = useState(false)
  const doneRef = useRef(done)
  const onFinishedRef = useRef(onFinished)
  const reducedRef = useRef(false)
  const finishingRef = useRef(false)
  const exitTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => { doneRef.current = done }, [done])
  useEffect(() => { onFinishedRef.current = onFinished }, [onFinished])
  // With reduced motion there's no pass to wait for, so finish straight away.
  useEffect(() => { if (done && reducedRef.current) onFinishedRef.current?.() }, [done])

  const mapRef = useRef<SVGGElement>(null)
  const dotRef = useRef<SVGEllipseElement>(null)
  const pulseRef = useRef<SVGCircleElement>(null)
  const logoRef = useRef<HTMLDivElement>(null)
  const statusRef = useRef<HTMLSpanElement>(null)
  const legRefs = useRef<(SVGPathElement | null)[]>([])
  const trailRefs = useRef<(SVGPathElement | null)[]>([])
  const stopRefs = useRef<(SVGCircleElement | null)[]>([])
  const ghostRefs = useRef<(SVGCircleElement | null)[]>([])

  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true))
    return () => cancelAnimationFrame(raf)
  }, [])

  useEffect(() => () => {
    if (exitTimeoutRef.current) clearTimeout(exitTimeoutRef.current)
  }, [])

  useEffect(() => {
    const map = mapRef.current
    const dot = dotRef.current
    const pulse = pulseRef.current
    const logo = logoRef.current
    const legs = legRefs.current
    const trails = trailRefs.current
    if (!map || !dot || !pulse || !logo || legs.some(l => !l) || trails.some(t => !t)) return

    const lens = legs.map(l => l!.getTotalLength())
    const avg = lens.reduce((a, b) => a + b, 0) / lens.length
    const durs = lens.map(len => (LEG_MS * len) / avg)
    trails.forEach((t, i) => { t!.style.strokeDasharray = `${lens[i]}` })

    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
    const clamp = (v: number) => Math.max(0, Math.min(1, v))

    const setDot = (x: number, y: number, sx = 1, sy = 1, rot = 0) => {
      dot.setAttribute('cx', `${x}`)
      dot.setAttribute('cy', `${y}`)
      dot.setAttribute('rx', `${DOT_R * sx}`)
      dot.setAttribute('ry', `${DOT_R * sy}`)
      dot.setAttribute('transform', `rotate(${rot} ${x} ${y})`)
      dot.setAttribute('opacity', '1')
    }
    // fill legs before `leg` fully, leg `leg` by fraction `f`, the rest empty
    const fillTrails = (leg: number, f: number) => {
      trails.forEach((t, i) => {
        const off = i < leg ? 0 : i === leg ? lens[i] * (1 - f) : lens[i]
        t!.style.strokeDashoffset = `${off}`
      })
    }
    const markStops = (upTo: number) => {
      stopRefs.current.forEach((s, i) => s?.setAttribute('stroke', i <= upTo ? P.red : P.route))
    }
    const setStatus = (s: string) => { if (statusRef.current) statusRef.current.textContent = s }
    const ping = (p: Pt, k: number) => {
      pulse.setAttribute('cx', `${p.x}`)
      pulse.setAttribute('cy', `${p.y}`)
      pulse.setAttribute('r', `${DOT_R + k * 26}`)
      pulse.setAttribute('opacity', (1 - k).toFixed(2))
    }
    const showLogo = (k: number) => {
      logo.style.opacity = `${k}`
    }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      reducedRef.current = true
      if (doneRef.current) onFinishedRef.current?.()
      map.setAttribute('opacity', '0')
      setDot(END.x, END.y)
      showLogo(1)
      return
    }

    const hist: Pt[] = []
    const drawGhosts = (moving: boolean) => {
      ghostRefs.current.forEach((g, i) => {
        const h = hist[hist.length - 1 - (i + 1) * 2]
        if (!g) return
        if (h && moving) {
          g.setAttribute('cx', `${h.x}`)
          g.setAttribute('cy', `${h.y}`)
          g.setAttribute('opacity', (0.28 - i * 0.045).toFixed(2))
        } else g.setAttribute('opacity', '0')
      })
    }
    const pushHist = (p: Pt) => { hist.push(p); if (hist.length > 20) hist.shift() }

    let vt = 0 // virtual clock, so the route can speed up once loading is done
    let last: number | null = null
    let raf = 0

    const frame = (ts: number) => {
      const dt = last === null ? 0 : Math.min(ts - last, 64)
      last = ts
      vt += dt * (doneRef.current ? FINISH_SPEED : 1)
      const t = vt
      let acc = 0

      for (let i = 0; i < STOPS.length; i++) {
        const stop = STOPS[i]

        if (t < acc + HOLD) {
          // paused at a stop: squash on landing + pulse ring
          const k = (t - acc) / HOLD
          const sq = Math.sin(Math.min(k * 3, 1) * Math.PI) * 0.25
          map.setAttribute('opacity', '1')
          showLogo(0)
          fillTrails(i, 0)
          markStops(i)
          ping(stop, k)
          setStatus(stop.label)
          drawGhosts(false)
          setDot(stop.x, stop.y, 1 + sq, 1 - sq)
          break
        }
        acc += HOLD

        if (i === STOPS.length - 1) {
          // finale: fade the map, glide to centre, reveal the logo
          const q = t - acc
          const a = ease(clamp(q / 1000))
          const x = stop.x + (END.x - stop.x) * a
          const y = stop.y + (END.y - stop.y) * a
          const b = clamp((q - 1000) / 450)
          const pop = 1 + Math.sin(b * Math.PI) * 0.18
          const logoOpacity = clamp((q - LOGO_REVEAL_DELAY_MS) / LOGO_REVEAL_MS)
          map.setAttribute('opacity', (1 - clamp(q / 600)).toFixed(2))
          pulse.setAttribute('opacity', '0')
          pushHist({ x, y })
          drawGhosts(q < 1000)
          setDot(x, y, pop, pop)
          dot.setAttribute('opacity', `${1 - logoOpacity}`)
          showLogo(logoOpacity)
          if (q > (doneRef.current ? FINALE_DONE_MS : FINALE_LOOP_MS)) {
            if (doneRef.current) {
              if (!finishingRef.current) {
                finishingRef.current = true
                setExiting(true)
                exitTimeoutRef.current = setTimeout(() => onFinishedRef.current?.(), OVERLAY_TRANSITION_MS)
              }
              return
            }
            vt = 0 // still loading: go round again
            hist.length = 0
          }
          break
        }

        if (t < acc + durs[i]) {
          // travelling: stretch along the direction of motion, leave ghosts
          const u = (t - acc) / durs[i]
          const e = ease(u)
          const leg = legs[i]!
          const p = leg.getPointAtLength(lens[i] * e)
          const p2 = leg.getPointAtLength(Math.min(lens[i], lens[i] * e + 1))
          const rot = (Math.atan2(p2.y - p.y, p2.x - p.x) * 180) / Math.PI
          const v = Math.sin(u * Math.PI) * 0.35
          pulse.setAttribute('opacity', '0')
          fillTrails(i, e)
          markStops(i)
          setStatus(`En route to ${STOPS[i + 1].label.toLowerCase()}`)
          pushHist(p)
          drawGhosts(true)
          setDot(p.x, p.y, 1 + v, 1 - v * 0.6, rot)
          break
        }
        acc += durs[i]
      }

      raf = requestAnimationFrame(frame)
    }

    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  const hasCount = typeof total === 'number' && total > 0
  const count = done ? total ?? 0 : Math.min(processed ?? 0, total ?? 0)
  const pct = hasCount ? (count / total!) * 100 : 0

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      style={{
        background: 'rgba(13,17,23,0.6)',
        backdropFilter: visible && !exiting ? 'blur(14px)' : 'blur(0px)',
        WebkitBackdropFilter: visible && !exiting ? 'blur(14px)' : 'blur(0px)',
        opacity: visible && !exiting ? 1 : 0,
        transition: `opacity ${OVERLAY_TRANSITION_MS}ms ${EASE}, backdrop-filter ${OVERLAY_TRANSITION_MS}ms ${EASE}`,
      }}
    >
      <div
        className="flex w-full max-w-[640px] flex-col items-center gap-5"
        style={{
          opacity: visible && !exiting ? 1 : 0,
          transform: visible && !exiting ? 'scale(1) translateY(0)' : 'scale(0.98) translateY(8px)',
          transition: `opacity ${OVERLAY_TRANSITION_MS}ms ${EASE}, transform ${OVERLAY_TRANSITION_MS}ms ${EASE}`,
        }}
      >
        <div className="relative w-full">
          <svg viewBox="0 0 720 380" className="block h-auto w-full" aria-hidden="true">
            <defs>
              <radialGradient id="route-grid-fade" cx="360" cy="190" r="470" gradientUnits="userSpaceOnUse">
                <stop offset="45%" stopColor="white" />
                <stop offset="100%" stopColor="black" />
              </radialGradient>
              <mask id="route-grid-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="720" height="380">
                <rect width="720" height="380" fill="url(#route-grid-fade)" />
              </mask>
              <pattern id="route-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M40 0H0V40" fill="none" stroke={P.grid} strokeWidth="1.5" />
              </pattern>
            </defs>
            <rect width="720" height="380" fill="url(#route-grid)" mask="url(#route-grid-mask)" opacity="0.14" rx="12" />

            <g ref={mapRef}>
              <path d={ROUTE_D} fill="none" stroke={P.route} strokeWidth="4" strokeDasharray="2 12" strokeLinecap="round" />
              {LEGS_D.map((d, i) => (
                <path key={`leg-${i}`} ref={el => { legRefs.current[i] = el }} d={d} fill="none" stroke="none" />
              ))}
              {LEGS_D.map((d, i) => (
                <path key={`trail-${i}`} ref={el => { trailRefs.current[i] = el }} d={d} fill="none" stroke={P.grid} strokeWidth="4" strokeLinecap="round" />
              ))}
              {STOPS.map((s, i) => (
                <g key={s.label}>
                  <circle ref={el => { stopRefs.current[i] = el }} cx={s.x} cy={s.y} r="7" fill={P.stopFill} stroke={P.route} strokeWidth="3" />
                  <text x={s.x} y={s.y + (s.y > 200 ? 40 : -30)} textAnchor="middle" fill={P.label} fontSize="14">
                    {s.label}
                  </text>
                </g>
              ))}
            </g>

            {Array.from({ length: GHOSTS }, (_, i) => (
              <circle key={`ghost-${i}`} ref={el => { ghostRefs.current[i] = el }} r={DOT_R - i * 2.5} fill={P.red} opacity="0" />
            ))}
            <circle ref={pulseRef} r={DOT_R} fill="none" stroke={P.red} strokeWidth="3" opacity="0" />
            <ellipse ref={dotRef} cx={STOPS[0].x} cy={STOPS[0].y} rx={DOT_R} ry={DOT_R} fill={P.red} />
          </svg>

          {/* Align the logo's red circle over the travelling dot for a clean crossfade. */}
          <div
            ref={logoRef}
            className="pointer-events-none absolute flex items-center"
            style={{
              left: `${((END.x - LOGO_RED_CENTER.x * LOGO_SIZE) / 720) * 100}%`,
              top: `${((END.y - LOGO_RED_CENTER.y * LOGO_SIZE) / 380) * 100}%`,
              width: `${(LOGO_GROUP_WIDTH / 720) * 100}%`,
              opacity: 0,
              containerType: 'inline-size',
            }}
          >
            <Image
              src="/sf-light.png"
              alt="SF Express"
              width={1553}
              height={1552}
              className="h-auto shrink-0"
              style={{ width: `${(LOGO_SIZE / LOGO_GROUP_WIDTH) * 100}%` }}
              priority
            />
            <div
              className="flex flex-col"
              style={{
                marginLeft: `${(18 / LOGO_GROUP_WIDTH) * 100}%`,
                fontFamily: 'Arial, sans-serif',
                lineHeight: 1.15,
              }}
            >
              <span className="font-bold tracking-[0.04em]" style={{ color: P.text, fontSize: '15cqw' }}>CEBU</span>
              <span className="mt-1 font-semibold tracking-[0.02em]" style={{ color: P.red, fontSize: '6.5cqw' }}>WAREHOUSE</span>
            </div>
          </div>
        </div>

        <div className="flex w-full max-w-[320px] flex-col items-center gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.25em]" style={{ color: P.text }}>
            {label || 'Adding orders'}
            {hasCount && <span className="tabular-nums" style={{ color: P.accent }}> {count}/{total}</span>}
          </p>
          <span ref={statusRef} className="text-[12px]" style={{ color: P.label }}>{STOPS[0].label}</span>
          {hasCount && (
            <div className="h-1 w-full overflow-hidden rounded-full" style={{ background: P.track }}>
              <div className="h-full rounded-full" style={{ width: `${pct}%`, background: P.red, transition: `width 260ms ${EASE}` }} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}   