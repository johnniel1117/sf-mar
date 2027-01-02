'use client'

import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { AnimatePresence, MotionConfig, animate, motion, useMotionValue, useReducedMotion, type Variants } from 'framer-motion'
import { Pause, Play, RotateCcw, X } from 'lucide-react'
import type { TripManifest } from '@/lib/services/tripManifestService'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const SLIDE_SECONDS = 6
const EASE = [0.22, 1, 0.36, 1] as const

type Mode = 'month' | 'year'
type Ranked = [name: string, value: number]
type Item = NonNullable<TripManifest['items']>[number]

interface YearInReviewProps {
  manifests: TripManifest[]
  displayName: string
  onClose: () => void
}

interface Slide {
  id: string
  bg: string
  fg: string
  shape: string
  content: ReactNode
}

const stagger: Variants = { show: { transition: { staggerChildren: 0.12, delayChildren: 0.3 } } }
const rise: Variants = {
  hidden: { opacity: 0, y: 32 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE } },
}

const dateOf = (m: TripManifest) => new Date(m.manifest_date || m.created_at || '')
const qty = (item: Item) => Number(item.actual_qty_dispatch ?? item.total_quantity ?? 0)
const unitsOf = (list: TripManifest[]) => list.reduce((s, m) => s + (m.items ?? []).reduce((t, i) => t + qty(i), 0), 0)

function rank(entries: [string | undefined | null, number][]): Ranked[] {
  const totals = new Map<string, number>()
  for (const [raw, value] of entries) {
    const name = raw?.trim()
    if (name) totals.set(name, (totals.get(name) ?? 0) + value)
  }
  return [...totals].sort((a, b) => b[1] - a[1]).slice(0, 5)
}

function CountUp({ value, digits = 0 }: { value: number; digits?: number }) {
  const [shown, setShown] = useState(0)
  const reduced = useReducedMotion()
  useEffect(() => {
    if (reduced) return setShown(value)
    const controls = animate(0, value, { duration: 1.4, delay: 0.4, ease: EASE, onUpdate: setShown })
    return () => controls.stop()
  }, [value, reduced])
  return <span className="tabular-nums">{shown.toLocaleString(undefined, { maximumFractionDigits: digits })}</span>
}

const Title = ({ children }: { children: ReactNode }) => (
  <motion.h2 variants={rise} className="text-[clamp(1.9rem,6dvh,2.9rem)] font-black leading-[0.98] tracking-tight">{children}</motion.h2>
)
const Big = ({ children }: { children: ReactNode }) => (
  <motion.p variants={rise} className="break-words text-[clamp(3.5rem,13dvh,6.5rem)] font-black leading-none tracking-tighter">{children}</motion.p>
)
const Note = ({ children }: { children: ReactNode }) => (
  <motion.p variants={rise} className="text-base font-semibold leading-snug sm:text-lg">{children}</motion.p>
)

function RankList({ rows, unit }: { rows: Ranked[]; unit: string }) {
  if (!rows.length) return <Note>Nothing recorded yet.</Note>
  return (
    <motion.ol variants={stagger} className="space-y-3">
      {rows.map(([name, value], i) => (
        <motion.li key={name} variants={rise} className="flex items-center gap-4">
          <span className="w-7 text-3xl font-black">{i + 1}</span>
          <div className="min-w-0">
            <p className={`truncate font-black ${i === 0 ? 'text-2xl' : 'text-lg'}`}>{name}</p>
            <p className="text-sm font-medium opacity-75">{value.toLocaleString()} {unit}</p>
          </div>
        </motion.li>
      ))}
    </motion.ol>
  )
}

function Bars({ data }: { data: { label: string; units: number }[] }) {
  const max = Math.max(...data.map(d => d.units), 1)
  return (
    <div className="flex h-[22dvh] max-h-44 items-end gap-1.5">
      {data.map((d, i) => (
        <div key={d.label} className="flex h-full flex-1 flex-col justify-end gap-2 text-center">
          <motion.div
            className="rounded-md bg-current"
            style={{ height: `${Math.max((d.units / max) * 85, 2)}%`, originY: 1, opacity: d.units === max ? 1 : 0.35 }}
            initial={{ scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{ delay: 0.6 + i * 0.05, duration: 0.7, ease: EASE }}
          />
          <span className="text-[10px] font-bold">{d.label}</span>
        </div>
      ))}
    </div>
  )
}

export function YearInReview({ manifests, displayName, onClose }: YearInReviewProps) {
  const now = new Date()
  const month = now.getMonth()
  const previousMonth = (month + 11) % 12
  const [mode, setMode] = useState<Mode>(month === 0 ? 'year' : 'month')
  const [slide, setSlide] = useState(0)
  const [held, setHeld] = useState(false)
  const [stopped, setStopped] = useState(false)
  const reduced = useReducedMotion()
  const paused = held || stopped || !!reduced

  const periodYear = mode === 'year' || month === 0 ? now.getFullYear() - 1 : now.getFullYear()
  const periodLabel = mode === 'year' ? `${periodYear}` : `${MONTHS[previousMonth]} ${periodYear}`

  const stats = useMemo(() => {
    const period = manifests.filter(m => {
      const d = dateOf(m)
      return d.getFullYear() === periodYear && (mode === 'year' || d.getMonth() === previousMonth)
    })
    const items = period.flatMap(m => m.items ?? [])

    // Year view charts months; month view charts weeks.
    const labels = mode === 'year' ? MONTHS : ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Wk 5']
    const buckets = labels.map((label, i) => {
      const list = period.filter(m => (mode === 'year' ? dateOf(m).getMonth() : Math.floor((dateOf(m).getDate() - 1) / 7)) === i)
      return { label, trips: list.length, units: unitsOf(list) }
    })

    return {
      trips: period.length,
      units: unitsOf(period),
      cbm: items.reduce((s, i) => s + (Number(i.total_cbm) || 0), 0),
      documents: items.length,
      buckets,
      peak: [...buckets].sort((a, b) => b.units - a.units || b.trips - a.trips)[0],
      destinations: rank(items.map(i => [i.ship_to_name, qty(i)])),
      drivers: rank(period.map(m => [m.driver_name, 1])),
      truckers: rank(period.map(m => [m.trucker, 1])),
      plates: rank(period.map(m => [m.plate_no, 1])),
    }
  }, [manifests, periodYear, previousMonth, mode])

  const intro: Slide = {
    id: 'intro', bg: '#3B2FD9', fg: '#FFF7E8', shape: '#FF6B4A',
    content: <><Big>{periodLabel}</Big><Title>{displayName}, here’s your {mode} on the road.</Title><Note>Tap to move. Press and hold to pause.</Note></>,
  }

  const slides: Slide[] = !stats.trips
    ? [intro, { id: 'empty', bg: '#121018', fg: '#FFF7E8', shape: '#3B2FD9', content: <><Title>No trips in {periodLabel}.</Title><Note>Add trip manifests, or switch between month and year above.</Note></> }]
    : [
        intro,
        { id: 'trips', bg: '#FF6B4A', fg: '#1B0B2E', shape: '#FFD86B', content: <><Title>You kept things moving.</Title><Big><CountUp value={stats.trips} /></Big><Note>trip manifests, carrying {stats.documents.toLocaleString()} delivery documents</Note></> },
        { id: 'units', bg: '#FFD86B', fg: '#1B0B2E', shape: '#F7B5D5', content: <><Title>That added up to</Title><Big><CountUp value={stats.units} /></Big><Note>units dispatched and {stats.cbm.toLocaleString(undefined, { maximumFractionDigits: 1 })} CBM recorded</Note></> },
        { id: 'peak', bg: '#F7B5D5', fg: '#2A0F45', shape: '#FF6B4A', content: <><Title>Your biggest {mode === 'year' ? 'month' : 'week'} was</Title><Big>{stats.peak.label}</Big><Note>{stats.peak.units.toLocaleString()} units over {stats.peak.trips} trips</Note><Bars data={stats.buckets} /></> },
        { id: 'places', bg: '#FFF7E8', fg: '#2A1F9D', shape: '#F7B5D5', content: <><Title>Where it all went</Title><RankList rows={stats.destinations} unit="units" /></> },
        { id: 'drivers', bg: '#5B1E7A', fg: '#FFF7E8', shape: '#3B2FD9', content: <><Title>Your top drivers</Title><RankList rows={stats.drivers} unit="trips" /></> },
        {
          id: 'summary', bg: '#121018', fg: '#FFF7E8', shape: '#3B2FD9',
          content: <>
            <Title>Your {periodLabel}, wrapped.</Title>
            <motion.dl variants={rise} className="grid grid-cols-2 gap-x-4 gap-y-5 border-t-4 border-[#C1F85C] pt-5">
              {[
                ['Trips', stats.trips.toLocaleString()],
                ['Units', stats.units.toLocaleString()],
                ['Top destination', stats.destinations[0]?.[0]],
                ['Top driver', stats.drivers[0]?.[0]],
                ['Top trucker', stats.truckers[0]?.[0]],
                ['Top plate', stats.plates[0]?.[0]],
              ].map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-sm opacity-60">{label}</dt>
                  <dd className="truncate text-xl font-black">{value ?? '—'}</dd>
                </div>
              ))}
            </motion.dl>
          </>,
        },
      ]

  const last = slides.length - 1
  const index = Math.min(slide, last)
  const current = slides[index]
  const go = (step: number) => setSlide(s => Math.min(last, Math.max(0, s + step)))
  const restart = (next: Mode = mode) => { setMode(next); setSlide(0); setStopped(false) }

  // Progress drives auto-advance, so pausing freezes both together.
  const progress = useMotionValue(0)
  const playback = useRef<ReturnType<typeof animate> | null>(null)
  const pausedRef = useRef(paused)
  pausedRef.current = paused

  useEffect(() => {
    progress.set(0)
    const controls = animate(progress, 1, {
      duration: SLIDE_SECONDS,
      ease: 'linear',
      onComplete: () => setSlide(s => Math.min(s + 1, last)),
    })
    if (pausedRef.current) controls.pause()
    playback.current = controls
    return () => controls.stop()
  }, [index, mode, last, progress])

  useEffect(() => {
    if (paused) playback.current?.pause()
    else playback.current?.play()
  }, [paused])

  const dialog = useRef<HTMLDivElement>(null)
  useEffect(() => dialog.current?.focus(), [])

  const pressedAt = useRef(0)
  const release = (e: PointerEvent<HTMLDivElement>) => {
    setHeld(false)
    if (Date.now() - pressedAt.current > 250) return
    const box = e.currentTarget.getBoundingClientRect()
    go(e.clientX - box.left < box.width / 2 ? -1 : 1)
  }

  const control = 'flex h-9 w-9 items-center justify-center rounded-full bg-black/25 text-white transition hover:bg-black/40'

  return (
    <MotionConfig reducedMotion="user">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-[80] flex items-center justify-center bg-black/90 backdrop-blur-xl sm:p-6">
        <motion.div
          ref={dialog}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={`${periodLabel} in review`}
          initial={{ y: 40, scale: 0.94 }}
          animate={{ y: 0, scale: 1 }}
          transition={{ duration: 0.5, ease: EASE }}
          className="relative h-[100dvh] w-full max-w-[980px] select-none overflow-hidden outline-none sm:h-[min(800px,92dvh)] sm:rounded-3xl"
          onClick={e => e.stopPropagation()}
          onKeyDown={e => {
            if (e.key === 'Escape') onClose()
            if (e.key === 'ArrowRight') go(1)
            if (e.key === 'ArrowLeft') go(-1)
          }}
        >
          <AnimatePresence initial={false}>
            <motion.section
              key={`${mode}-${current.id}`}
              className="absolute inset-0 flex flex-col justify-center px-8 pb-20 pt-24"
              style={{ background: current.bg, color: current.fg }}
              initial={{ clipPath: 'circle(0% at 85% 85%)' }}
              animate={{ clipPath: 'circle(150% at 85% 85%)' }}
              exit={{ scale: 0.92, opacity: 0.6 }}
              transition={{ duration: 0.75, ease: EASE }}
              aria-live="polite"
            >
              <motion.div
                aria-hidden
                className="absolute -bottom-24 -right-24 h-72 w-72 rounded-[38%] opacity-60"
                style={{ background: current.shape }}
                animate={{ rotate: 360 }}
                transition={{ duration: 24, repeat: Infinity, ease: 'linear' }}
              />
              <motion.div variants={stagger} initial="hidden" animate="show" className="relative space-y-6">
                {current.content}
              </motion.div>
            </motion.section>
          </AnimatePresence>

          <div
            className="absolute inset-0 z-10 touch-manipulation"
            onPointerDown={() => { pressedAt.current = Date.now(); setHeld(true) }}
            onPointerUp={release}
            onPointerCancel={() => setHeld(false)}
            onPointerLeave={() => setHeld(false)}
          />

          <header className="absolute inset-x-4 top-4 z-20 space-y-3">
            <div className="flex gap-1">
              {slides.map((s, i) => (
                <button key={s.id} type="button" onClick={() => setSlide(i)} aria-label={`Go to slide ${i + 1}`} className="flex-1 py-1">
                  <span className="block h-1 overflow-hidden rounded-full bg-black/25">
                    <motion.span className="block h-full origin-left bg-white" style={{ scaleX: i === index ? progress : i < index ? 1 : 0 }} />
                  </span>
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between">
              <div className="flex rounded-full bg-black/25 p-1">
                {(['month', 'year'] as const).map(option => (
                  <button key={option} type="button" onClick={() => restart(option)} aria-pressed={mode === option} className="relative px-4 py-1 text-xs font-bold capitalize text-white">
                    {mode === option && <motion.span layoutId="mode-pill" className="absolute inset-0 rounded-full bg-white" />}
                    <span className={`relative ${mode === option ? 'text-black' : ''}`}>{option}</span>
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <button type="button" className={control} onClick={() => setStopped(v => !v)} aria-label={stopped ? 'Play' : 'Pause'}>
                  {stopped ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                </button>
                <button type="button" className={control} onClick={onClose} aria-label="Close review"><X className="h-4 w-4" /></button>
              </div>
            </div>
          </header>

          {index === last && (
            <motion.footer initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8 }} className="absolute inset-x-8 bottom-6 z-20 flex gap-3">
              <button type="button" onClick={() => restart()} className="flex flex-1 items-center justify-center gap-2 rounded-full border border-white/40 bg-black/40 py-3 text-sm font-bold text-white">
                <RotateCcw className="h-4 w-4" /> Replay
              </button>
              <button type="button" onClick={onClose} className="flex-1 rounded-full bg-white py-3 text-sm font-bold text-black">Done</button>
            </motion.footer>
          )}
        </motion.div>
      </motion.div>
    </MotionConfig>
  )
}