'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { AnimatePresence, MotionConfig, animate, motion, useMotionValue, useReducedMotion, type Variants } from 'framer-motion'
import { Pause, Play, RotateCcw, X } from 'lucide-react'
import type { TripManifest } from '@/lib/services/tripManifestService'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const SLIDE_SECONDS = 6
const EASE = [0.22, 1, 0.36, 1] as const

// Hand-checked pairs, so random never means unreadable.
const PALETTES = [
  { bg: '#0B3C5D', fg: '#FFFFFF', accent: '#3FD0C9' },
  { bg: '#FF7A59', fg: '#1B1033', accent: '#FFE08A' },
  { bg: '#BDF2D5', fg: '#0B3C5D', accent: '#FF7A59' },
  { bg: '#FFE08A', fg: '#1B1033', accent: '#FF5D8F' },
  { bg: '#3A1C71', fg: '#FFFFFF', accent: '#FF9E7A' },
  { bg: '#3FD0C9', fg: '#1B1033', accent: '#3A1C71' },
  { bg: '#FFD6E8', fg: '#3A1C71', accent: '#FF7A59' },
  { bg: '#14532D', fg: '#FFFFFF', accent: '#FACC15' },
  { bg: '#1D4ED8', fg: '#FFFFFF', accent: '#FB923C' },
  { bg: '#E9D5FF', fg: '#1B1033', accent: '#14B8A6' },
]
const BACKDROPS = ['waves', 'route', 'blobs', 'scallops', 'hills', 'ribbons', 'squiggles'] as const
const LAYOUTS = ['justify-center items-center text-center', 'justify-center', 'justify-end']
// A rolling wave that washes up the screen. Every frame has the same point count, so it animates smoothly.
const wave = (level: number, phase: number) =>
  `polygon(${Array.from({ length: 25 }, (_, i) => `${(i / 24) * 100}% ${level + Math.sin((i / 24) * Math.PI * 3 + phase) * 7}%`).join(', ')}, 100% 130%, 0% 130%)`
const WIPES = [0, Math.PI / 2, Math.PI, Math.PI * 1.5]

// Seeded shuffle: stable across re-renders, new on every open or replay.
function shuffle<T>(list: readonly T[], seed: number): T[] {
  const out = [...list]
  let s = seed
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 16807) % 2147483647
    const j = s % (i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
const newSeed = () => 1 + Math.floor(Math.random() * 2147483000)

type Backdrop = (typeof BACKDROPS)[number]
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
  content: ReactNode
  wide?: boolean
  split?: boolean // title beside the list on large screens
}

const stagger: Variants = { show: { transition: { staggerChildren: 0.12, delayChildren: 0.3 } } }
const rise: Variants = {
  hidden: { opacity: 0, y: 60, scale: 0.6, rotate: -4 },
  show: { opacity: 1, y: 0, scale: 1, rotate: 0, transition: { type: 'spring', stiffness: 260, damping: 16 } },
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

function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0)
  const reduced = useReducedMotion()
  useEffect(() => {
    if (reduced) return setShown(value)
    const controls = animate(0, value, { duration: 1.4, delay: 0.4, ease: EASE, onUpdate: setShown })
    return () => controls.stop()
  }, [value, reduced])
  return <span className="tabular-nums">{Math.round(shown).toLocaleString()}</span>
}

const Title = ({ children }: { children: ReactNode }) => (
  <motion.h2 variants={rise} className="text-[clamp(2rem,5.5dvh,3.5rem)] font-black leading-[1.02] tracking-tighter">{children}</motion.h2>
)
// Giant number or name on a liquid blob.
const Big = ({ children }: { children: ReactNode }) => (
  <motion.p variants={rise} className="max-w-full">
    <span className="inline-block max-w-full -rotate-3 break-words rounded-[58%_42%_53%_47%/48%_60%_40%_52%] bg-[var(--fg)] px-10 py-7 text-[clamp(3rem,12dvh,7rem)] font-black leading-none tracking-tighter text-[var(--bg)]">{children}</span>
  </motion.p>
)
const Note = ({ children }: { children: ReactNode }) => (
  <motion.p variants={rise} className="max-w-md text-lg font-bold leading-snug sm:text-xl">{children}</motion.p>
)

// Leaderboard: a round badge per entry, a pill meter under each name.
function RankList({ rows, unit }: { rows: Ranked[]; unit: string }) {
  if (!rows.length) return <Note>Nothing recorded yet.</Note>
  const max = Math.max(rows[0][1], 1)
  return (
    <motion.ol variants={stagger} className="w-full space-y-3 text-left">
      {rows.map(([name, value], i) => (
        <motion.li key={name} variants={rise} className="flex items-center gap-4">
          <span className={`flex shrink-0 items-center justify-center rounded-full font-black ${i === 0 ? 'h-16 w-16 bg-[var(--accent)] text-3xl text-[var(--bg)]' : 'mx-2 h-12 w-12 bg-[var(--fg)] text-xl text-[var(--bg)]'}`}>{i + 1}</span>
          <div className="min-w-0 flex-1">
            <p className={`truncate font-black tracking-tight ${i === 0 ? 'text-3xl' : 'text-xl'}`}>{name}</p>
            <p className="text-sm font-semibold">{value.toLocaleString()} {unit}</p>
            <motion.div className="mt-1 h-2 origin-left rounded-full bg-current" style={{ width: `${(value / max) * 100}%` }}
              initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.7 + i * 0.1, duration: 0.8, ease: EASE }} />
          </div>
        </motion.li>
      ))}
    </motion.ol>
  )
}

// Rounded columns.
function Bars({ data }: { data: { label: string; units: number }[] }) {
  const max = Math.max(...data.map(d => d.units), 1)
  return (
    <div className="flex h-[22dvh] max-h-48 w-full items-end gap-1.5">
      {data.map((d, i) => (
        <div key={d.label} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
          <motion.div
            className="w-full max-w-12 rounded-full"
            style={{ height: `${Math.max((d.units / max) * 85, 6)}%`, originY: 1, background: d.units === max ? 'var(--accent)' : 'currentColor' }}
            initial={{ scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{ type: 'spring', delay: 0.6 + i * 0.05, stiffness: 180, damping: 12 }}
          />
          <span className="text-[10px] font-bold">{d.label}</span>
        </div>
      ))}
    </div>
  )
}

const loop = (duration: number) => ({ duration, repeat: Infinity, ease: 'easeInOut' as const })
const BLOB_A = 'M310 40C390 60 430 160 380 220S250 220 230 150 230 20 310 40Z'
const BLOB_B = 'M300 10C410 40 390 140 400 230S220 270 200 170 210 -10 300 10Z'
const ROAD = 'M-40 560C120 520 20 420 200 390S420 330 300 220 190 90 450 30'

// Organic, moving background art: water, road, liquid and scalloped edges.
function Art({ kind, color }: { kind: Backdrop; color: string }) {
  return (
    <svg aria-hidden viewBox="0 0 400 600" preserveAspectRatio="none" className="absolute inset-0 h-full w-full opacity-40" fill={color} stroke={color}>
      {kind === 'waves' && [0, 1, 2].map(i => (
        <motion.path key={i} stroke="none" opacity={0.5 + i * 0.2} d={`M-400 ${470 + i * 40}q100 -60 200 0t200 0t200 0t200 0t200 0t200 0V620H-400Z`}
          animate={{ x: [0, 400] }} transition={{ duration: 9 - i * 2, repeat: Infinity, ease: 'linear' }} />
      ))}
      {kind === 'route' && (
        <>
          <path d={ROAD} fill="none" strokeWidth="54" strokeLinecap="round" />
          <motion.path d={ROAD} fill="none" stroke="#fff" strokeWidth="5" strokeDasharray="18 18" animate={{ strokeDashoffset: [0, -72] }} transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }} />
        </>
      )}
      {kind === 'blobs' && (
        <>
          <motion.path stroke="none" initial={{ d: BLOB_A }} animate={{ d: [BLOB_A, BLOB_B, BLOB_A] }} transition={loop(6)} />
          <g transform="rotate(180 200 300)"><motion.path stroke="none" initial={{ d: BLOB_B }} animate={{ d: [BLOB_B, BLOB_A, BLOB_B] }} transition={loop(7)} /></g>
        </>
      )}
      {kind === 'hills' && [0, 1, 2].map(i => (
        <motion.path key={i} stroke="none" opacity={0.4 + i * 0.25} d={`M0 ${450 + i * 45}C80 ${350 + i * 60} 160 ${370 + i * 50} 230 ${450 + i * 35}S350 ${380 + i * 60} 400 ${420 + i * 45}V600H0Z`}
          initial={{ y: 200 }} animate={{ y: 0 }} transition={{ delay: i * 0.15, duration: 1.2, ease: EASE }} />
      ))}
      {kind === 'ribbons' && [60, 110, 490, 540].map((y, i) => (
        <motion.path key={y} d={`M-20 ${y}q55 -50 110 0t110 0t110 0t110 0`} fill="none" strokeWidth="18" strokeLinecap="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: i * 0.2, duration: 1.6, ease: EASE }} />
      ))}
      {kind === 'squiggles' && [[20, 90], [300, 60], [340, 300], [10, 380], [60, 530], [270, 510]].map(([x, y], i) => (
        <motion.path key={i} d={`M${x} ${y}q12 -30 24 0t24 0t24 0`} fill="none" strokeWidth="9" strokeLinecap="round"
          animate={{ y: [0, i % 2 ? 18 : -18, 0] }} transition={loop(3 + (i % 3))} />
      ))}
      {kind === 'scallops' && [0, 600].map((y, row) => (
        <motion.g key={y} animate={{ x: row ? [-80, 0] : [0, -80] }} transition={{ duration: 4, repeat: Infinity, ease: 'linear' }}>
          {Array.from({ length: 8 }, (_, i) => <circle key={i} cx={i * 80} cy={y} r="48" stroke="none" />)}
        </motion.g>
      ))}
    </svg>
  )
}

export function YearInReview({ manifests, displayName, onClose }: YearInReviewProps) {
  const now = new Date()
  const month = now.getMonth()
  const previousMonth = (month + 11) % 12
  const [mode, setMode] = useState<Mode>(month === 0 ? 'year' : 'month')
  const [slide, setSlide] = useState(0)
  const [seed, setSeed] = useState(newSeed)
  const [held, setHeld] = useState(false)
  const [stopped, setStopped] = useState(false)
  const reduced = useReducedMotion()
  const paused = held || stopped || !!reduced

  const periodYear = mode === 'year' || month === 0 ? now.getFullYear() - 1 : now.getFullYear()
  const periodLabel = mode === 'year' ? `${periodYear}` : `${MONTHS[previousMonth]} ${periodYear}`

  const look = useMemo(() => ({
    palettes: shuffle(PALETTES, seed),
    backdrops: shuffle(BACKDROPS, seed + 1),
    layouts: shuffle(LAYOUTS, seed + 2),
    wipes: shuffle(WIPES, seed + 3),
  }), [seed])

  const stats = useMemo(() => {
    const period = manifests.filter(m => {
      const d = dateOf(m)
      return d.getFullYear() === periodYear && (mode === 'year' || d.getMonth() === previousMonth)
    })
    const items = period.flatMap(m => m.items ?? [])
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
    id: 'intro',
    content: <><Big>{periodLabel}</Big><Title>{displayName}, here’s your {mode} on the road.</Title><Note>Tap to move. Press and hold to pause.</Note></>,
  }

  const slides: Slide[] = !stats.trips
    ? [intro, { id: 'empty', content: <><Title>No trips in {periodLabel}.</Title><Note>Add trip manifests, or switch between month and year above.</Note></> }]
    : [
        intro,
        { id: 'trips', content: <><Title>You kept things moving.</Title><Big><CountUp value={stats.trips} /></Big><Note>trip manifests, carrying {stats.documents.toLocaleString()} delivery documents</Note></> },
        { id: 'units', content: <><Title>That added up to</Title><Big><CountUp value={stats.units} /></Big><Note>units dispatched and {stats.cbm.toLocaleString(undefined, { maximumFractionDigits: 1 })} CBM recorded</Note></> },
        { id: 'peak', wide: true, content: <><Title>Your biggest {mode === 'year' ? 'month' : 'week'} was</Title><Big>{stats.peak.label}</Big><Note>{stats.peak.units.toLocaleString()} units over {stats.peak.trips} trips</Note><Bars data={stats.buckets} /></> },
        { id: 'places', wide: true, split: true, content: <><Title>Where it all went</Title><RankList rows={stats.destinations} unit="units" /></> },
        { id: 'drivers', wide: true, split: true, content: <><Title>Your top drivers</Title><RankList rows={stats.drivers} unit="trips" /></> },
        {
          id: 'summary', wide: true,
          content: <motion.div variants={rise} className="mx-auto w-full max-w-5xl rounded-[2rem] border border-white/10 bg-[#1B1033]/95 p-4 text-white shadow-2xl backdrop-blur-sm sm:rounded-[2.5rem] sm:p-6">
            <div className="mb-3 flex items-center gap-3 sm:mb-4">
              <svg aria-hidden viewBox="0 0 240 40" className="h-8 w-24 shrink-0 sm:h-10 sm:w-32">
                <motion.path d="M8 20q28 -24 56 0t56 0t56 0t56 0" fill="none" stroke="#3FD0C9" strokeWidth="6" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.6, duration: 1.5 }} />
              </svg>
              <h2 className="min-w-0 text-[clamp(1.55rem,4dvh,2.25rem)] font-black leading-tight tracking-tighter text-[#3FD0C9]">
                Your {periodLabel}, wrapped.
              </h2>
            </div>
            <dl className="grid grid-cols-2 gap-2 sm:gap-3">
              {[['Trips', stats.trips.toLocaleString()], ['Units', stats.units.toLocaleString()], ['Top destination', stats.destinations[0]?.[0]], ['Top driver', stats.drivers[0]?.[0]], ['Top trucker', stats.truckers[0]?.[0]], ['Top plate', stats.plates[0]?.[0]]].map(([label, value], i) => (
                <div key={label} className={`${i < 2 ? 'bg-[#3FD0C9] text-[#1B1033]' : 'bg-white/10 text-white'} flex min-h-[68px] min-w-0 flex-col justify-center rounded-2xl px-3 py-2 text-center sm:min-h-[82px] sm:rounded-3xl sm:px-5`}>
                  <dt className="text-[10px] font-bold uppercase tracking-[0.12em] opacity-65 sm:text-xs">{label}</dt>
                  <dd className="mt-1 break-words text-[clamp(0.95rem,2.7dvh,1.35rem)] font-black leading-tight" style={{ overflowWrap: 'anywhere' }}>{value ?? '—'}</dd>
                </div>
              ))}
            </dl>
          </motion.div>,
        },
      ]

  const last = slides.length - 1
  const index = Math.min(slide, last)
  const current = slides[index]
  const palette = look.palettes[index % look.palettes.length]
  const layout = current.wide ? 'justify-center' : look.layouts[index % look.layouts.length]
  const phase = look.wipes[index % look.wipes.length]
  const go = (step: number) => setSlide(s => Math.min(last, Math.max(0, s + step)))
  const restart = (next: Mode = mode) => { setMode(next); setSlide(0); setStopped(false); setSeed(newSeed()) }

  // Progress drives auto-advance and the story bar, so pausing freezes them together.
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
  }, [index, mode, seed, last, progress])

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

  const control = 'flex h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white transition hover:scale-110'

  return (
    <MotionConfig reducedMotion="user">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-[80] flex items-center justify-center bg-black/90 p-2 backdrop-blur-xl sm:p-6">
        <motion.div
          ref={dialog}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={`${periodLabel} in review`}
          initial={{ y: 40, scale: 0.8 }}
          animate={{ y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 200, damping: 18 }}
          className="relative isolate h-full w-full max-w-[1280px] select-none overflow-hidden rounded-[3rem] font-sans outline-none sm:h-[min(780px,92dvh)] sm:rounded-[4rem]"
          onClick={e => e.stopPropagation()}
          onKeyDown={e => {
            if (e.key === 'Escape') onClose()
            if (e.key === 'ArrowRight') go(1)
            if (e.key === 'ArrowLeft') go(-1)
          }}
        >
          <AnimatePresence>
            <motion.section
              key={`${seed}-${mode}-${current.id}`}
              className={`absolute inset-0 flex flex-col px-7 pb-24 pt-32 sm:px-10 ${layout}`}
              style={{ background: palette.bg, color: palette.fg, '--bg': palette.bg, '--fg': palette.fg, '--accent': palette.accent } as CSSProperties}
              initial={{ clipPath: wave(112, phase) }}
              animate={{ clipPath: wave(-12, phase + Math.PI * 2) }}
              exit={{ scale: 0.85, opacity: 0.6 }}
              transition={{ duration: 1, ease: EASE }}
              aria-live="polite"
            >
              <Art kind={look.backdrops[index % look.backdrops.length]} color={palette.accent} />
              <motion.div variants={stagger} initial="hidden" animate="show" className={`relative mx-auto flex w-full max-w-5xl flex-col gap-6 [align-items:inherit] ${current.split ? 'lg:grid lg:grid-cols-[1fr_1.3fr] lg:items-center lg:gap-14' : ''}`}>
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

          <header className="absolute inset-x-8 top-5 z-20 space-y-3">
            <div className="flex gap-1">
              {slides.map((s, i) => (
                <button key={s.id} type="button" onClick={() => setSlide(i)} aria-label={`Go to slide ${i + 1}`} className="flex-1 py-1">
                  <span className="block h-1.5 overflow-hidden rounded-full bg-black/35">
                    <motion.span className="block h-full origin-left rounded-full bg-white" style={{ scaleX: i === index ? progress : i < index ? 1 : 0 }} />
                  </span>
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex rounded-full bg-black/40 p-1">
                {(['month', 'year'] as const).map(option => (
                  <button key={option} type="button" onClick={() => restart(option)} aria-pressed={mode === option} className="relative px-4 py-1.5 text-xs font-bold capitalize text-white">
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
            <motion.footer initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8 }} className="absolute inset-x-8 bottom-6 z-20 mx-auto flex max-w-md gap-3">
              <button type="button" onClick={() => restart()} className="flex flex-1 items-center justify-center gap-2 rounded-full bg-black/70 py-3 text-sm font-bold text-white">
                <RotateCcw className="h-4 w-4" /> Replay
              </button>
              <button type="button" onClick={onClose} className="flex-1 rounded-full bg-[#3FD0C9] py-3 text-sm font-bold text-black shadow-lg">Done</button>
            </motion.footer>
          )}
        </motion.div>
      </motion.div>
    </MotionConfig>
  )
}