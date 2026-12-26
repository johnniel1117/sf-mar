'use client'

import { useState } from 'react'
import { Area, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

export interface TrendPoint { label: string; year: number; month: number; value: number }

interface Props {
  data: TrendPoint[] // twice the range: previous period first, then current
  range: number
  onRange: (r: 3 | 6 | 12) => void
  color: string
  unit: string
  onSelect: (p: TrendPoint) => void
}

const fmt = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 2 })
const short = (v: number) => Intl.NumberFormat('en-US', { notation: 'compact' }).format(v)

function Pills<T extends string | number>({ options, value, onChange }: { options: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-full border border-white/10 bg-black/30 p-1">
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}
          className={`rounded-full px-3 py-1 text-[11px] font-semibold ${v === value ? 'bg-white text-slate-900' : 'text-slate-400 hover:text-white'}`}>
          {text}
        </button>
      ))}
    </div>
  )
}

export function TrendChart({ data, range, onRange, color, unit, onSelect }: Props) {
  const [type, setType] = useState<'area' | 'line' | 'bar'>('area')
  const [compare, setCompare] = useState(true)

  const rows = data.slice(range).map((d, i) => ({ ...d, prev: data[i].value }))
  const total = rows.reduce((s, r) => s + r.value, 0)
  const before = rows.reduce((s, r) => s + r.prev, 0)
  const change = before ? Math.round(((total - before) / before) * 100) : null

  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-3xl border border-white/10 bg-white/[0.03] p-3 sm:p-4 backdrop-blur-xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-3xl font-semibold tabular-nums tracking-tight text-white">
            {fmt(total)} <span className="text-sm font-normal text-slate-400">{unit}</span>
          </p>
          <p className="mt-1 text-[12px] text-slate-400">
            {change === null ? 'No earlier data to compare' : (
              <><b style={{ color: change >= 0 ? '#34d399' : '#f87171' }}>{change > 0 ? '+' : ''}{change}%</b> vs previous {range} months</>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Pills options={[[3, '3M'], [6, '6M'], [12, '1Y']]} value={range} onChange={v => onRange(v as 3 | 6 | 12)} />
          <Pills options={[['area', 'Area'], ['line', 'Line'], ['bar', 'Bar']]} value={type} onChange={setType} />
        </div>
      </div>

      <label className="my-2 flex w-fit cursor-pointer items-center gap-2 text-[12px] text-slate-400">
        <input type="checkbox" checked={compare} onChange={e => setCompare(e.target.checked)} />
        Show previous period (dashed)
      </label>

      <div className="relative min-h-[240px] flex-1">
        <div className="absolute inset-0">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} style={{ cursor: 'pointer' }}
              onClick={s => { const row = rows[Number(s?.activeTooltipIndex ?? NaN)]; if (row) onSelect(row) }}>
              <defs>
                <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.45} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#8B949E', fontSize: 11 }} minTickGap={8} />
              <YAxis width={38} axisLine={false} tickLine={false} tick={{ fill: '#6E7681', fontSize: 11 }} tickFormatter={short} />
              <Tooltip
                cursor={{ stroke: 'rgba(255,255,255,0.2)', fill: 'rgba(255,255,255,0.04)' }}
                content={({ active, payload }) => {
                  const p = payload?.[0]?.payload as (TrendPoint & { prev: number }) | undefined
                  if (!active || !p) return null
                  return (
                    <div className="rounded-xl border border-white/10 bg-slate-950/90 px-3 py-2 text-[12px] shadow-2xl">
                      <p className="text-slate-400">{p.label} {p.year}</p>
                      <p className="text-base font-semibold text-white">{fmt(p.value)} {unit}</p>
                      {compare && <p className="text-slate-400">Previous: {fmt(p.prev)}</p>}
                    </div>
                  )
                }}
              />
              {type === 'bar' && <Bar dataKey="value" fill={color} radius={[6, 6, 0, 0]} maxBarSize={36} />}
              {type === 'area' && <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2.5} fill="url(#trendFill)" />}
              {type === 'line' && <Line type="monotone" dataKey="value" stroke={color} strokeWidth={2.5} dot={{ r: 3, fill: color }} />}
              {compare && <Line type="monotone" dataKey="prev" stroke="#8B949E" strokeDasharray="4 4" dot={false} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}