'use client'

import { useEffect, useRef } from 'react'
import {
  Truck, User, Hash, Clock, Package, MessageSquare,
  Edit, Download, FileText
} from 'lucide-react'
import type { TripManifest } from '@/lib/services/tripManifestService'

const C = {
  bg: '#0D1117',
  surface: '#161B22',
  surfaceHover: '#21262D',
  border: '#30363D',
  divider: '#21262D',
  accent: '#9d7bf8',
  accentHover: '#b39eff',
  accentBg: 'rgba(157,123,248,0.08)',
  accentBorder: 'rgba(157,123,248,0.30)',
  lime: '#C1F85C',
  textPrimary: '#C9D1D9',
  textSilver: '#B1BAC4',
  textSub: '#8B949E',
  textMuted: '#6E7681',
  textGhost: '#484F58',
}

interface ViewManifestModalProps {
  isOpen: boolean
  manifest: TripManifest | null
  onClose: () => void
  onEdit: (manifest: TripManifest) => void
  onDownloadPDF: (manifest: TripManifest) => void
}

const formatTime12hr = (time: string | undefined): string => {
  if (!time) return '—'
  const [hourStr, minuteStr] = time.split(':')
  const hour = parseInt(hourStr, 10)
  const ampm = hour >= 12 ? 'PM' : 'AM'
  const hour12 = hour % 12 === 0 ? 12 : hour % 12
  return `${hour12}:${minuteStr} ${ampm}`
}

const getDuration = (timeStart?: string, timeEnd?: string): string | null => {
  if (!timeStart || !timeEnd) return null
  const [h1, m1] = timeStart.split(':').map(Number)
  const [h2, m2] = timeEnd.split(':').map(Number)
  let minutes = (h2 * 60 + m2) - (h1 * 60 + m1)
  if (minutes < 0) minutes += 24 * 60
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`
}

export function ViewManifestModal({ isOpen, manifest, onClose, onEdit, onDownloadPDF }: ViewManifestModalProps) {
  const overlayRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    if (isOpen) document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [isOpen, onClose])

  useEffect(() => {
    if (isOpen) document.body.style.overflow = 'hidden'
    else document.body.style.overflow = ''
    return () => { document.body.style.overflow = '' }
  }, [isOpen])

  if (!isOpen || !manifest) return null

  const manifestId   = manifest.manifest_number || manifest.id || '—'
  const manifestDate = manifest.manifest_date
    ? new Date(manifest.manifest_date).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
    : '—'
  const totalQty  = manifest.items?.reduce((s, i) => s + (i.total_quantity || 0), 0) ?? 0
  const totalDocs = manifest.items?.length ?? 0
  const duration  = getDuration(manifest.time_start, manifest.time_end)

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-md"
      style={{ background: 'rgba(13,17,23,0.80)' }}
      onClick={(e) => { if (e.target === overlayRef.current) onClose() }}
    >
      <div
        className="relative w-full sm:max-w-2xl sm:rounded-2xl shadow-2xl border flex flex-col max-h-[92vh] sm:max-h-[88vh] overflow-hidden rounded-t-2xl"
        style={{ background: C.bg, borderColor: C.border }}
      >

        {/* ── Header ── */}
        <div className="flex-shrink-0 px-6 sm:px-8 pt-7 pb-6 border-b" style={{ borderColor: C.divider }}>

          {/* Eyebrow + manifest number — landing hero style */}
          <p className="text-[10px] uppercase tracking-[0.25em] font-bold mb-2" style={{ color: C.lime }}>
            Trip Manifest
          </p>
          <h2 className="text-[clamp(1.4rem,4vw,2.2rem)] leading-[0.93] tracking-tight mb-1.5" style={{ color: C.textPrimary }}>
            {manifestId}
          </h2>
          <p className="text-[11px] uppercase tracking-widest" style={{ color: C.textSilver }}>{manifestDate}</p>

          {/* Stats strip — landing hero style */}
          <div className="flex items-center gap-6 sm:gap-8 mt-6">
            <div>
              <p className="text-[10px] uppercase tracking-widest mb-1" style={{ color: C.textSilver }}>Documents</p>
              <p className="text-3xl tabular-nums leading-none" style={{ color: C.textPrimary }}>
                {String(totalDocs).padStart(2, '0')}
              </p>
            </div>
            <div className="w-px h-10" style={{ background: C.divider }} />
            <div>
              <p className="text-[10px] uppercase tracking-widest mb-1" style={{ color: C.textSilver }}>Total Qty</p>
              <p className="text-3xl tabular-nums leading-none" style={{ color: C.textPrimary }}>
                {totalQty >= 1000 ? `${(totalQty / 1000).toFixed(1)}k` : totalQty}
              </p>
            </div>
            {duration && (
              <>
                <div className="w-px h-10" style={{ background: C.divider }} />
                <div>
                  <p className="text-[10px] uppercase tracking-widest mb-1" style={{ color: C.textSilver }}>Duration</p>
                  <p className="text-3xl tabular-nums leading-none" style={{ color: C.lime }}>{duration}</p>
                </div>
              </>
            )}
          </div>

          {/* Action buttons — landing pill style */}
          <div className="flex items-center gap-2.5 mt-6">
            <button
              onClick={() => { onEdit(manifest); onClose() }}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-[11px] font-bold uppercase tracking-widest transition-all"
              style={{ background: '#FFFFFF', color: C.bg }}
              onMouseEnter={e => { e.currentTarget.style.background = '#E5E7EB' }}
              onMouseLeave={e => { e.currentTarget.style.background = '#FFFFFF' }}
            >
              <Edit className="w-3.5 h-3.5" /> Edit
            </button>
            <button
              onClick={() => onDownloadPDF(manifest)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-[11px] font-bold uppercase tracking-widest transition-all"
              style={{ background: C.lime, color: C.bg }}
              onMouseEnter={e => { e.currentTarget.style.background = '#D0FF73' }}
              onMouseLeave={e => { e.currentTarget.style.background = C.lime }}
            >
              <Download className="w-3.5 h-3.5" /> Download
            </button>
          </div>
        </div>

        {/* ── Scrollable body ── */}
        <div className="flex-1 overflow-y-auto min-h-0">

          {/* Trip details — landing services-list style */}
          <div className="px-6 sm:px-8 py-6 border-b" style={{ borderColor: C.divider }}>
            <p className="text-[10px] uppercase tracking-[0.25em] font-bold mb-5" style={{ color: C.textSilver }}>
              Trip Details
            </p>
            <div style={{ borderTop: `1px solid ${C.divider}` }}>
              {[
                { label: 'Driver',      value: manifest.driver_name  || '—', icon: User  },
                { label: 'Plate No.',   value: manifest.plate_no     || '—', icon: Hash  },
                { label: 'Trucker',     value: manifest.trucker      || '—', icon: Truck },
                { label: 'Truck Type',  value: manifest.truck_type   || '—', icon: Truck },
                { label: 'Time Start',  value: formatTime12hr(manifest.time_start), icon: Clock },
                { label: 'Time End',    value: formatTime12hr(manifest.time_end),   icon: Clock },
              ].map(({ label, value, icon: Icon }) => (
                <div
                  key={label}
                  className="flex items-center gap-5 sm:gap-6 py-3.5 group transition-all duration-200 hover:pl-1.5"
                  style={{ borderBottom: `1px solid ${C.divider}` }}
                >
                  <Icon className="w-4 h-4 flex-shrink-0 transition-colors" style={{ color: C.textMuted }} strokeWidth={1.5} />
                  <span className="text-[11px] uppercase tracking-[0.15em] w-20 flex-shrink-0" style={{ color: C.textSilver }}>{label}</span>
                  <span className="text-sm transition-colors" style={{ color: C.textPrimary }}>{value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Remarks section — NEW */}
          {manifest.remarks && (
            <div className="px-6 sm:px-8 py-6 border-b" style={{ borderColor: C.divider }}>
              <div className="flex items-center gap-2 mb-4">
                <MessageSquare className="w-4 h-4" style={{ color: C.accent }} />
                <p className="text-[10px] uppercase tracking-[0.25em] font-bold" style={{ color: C.textSilver }}>
                  NOTE
                </p>
              </div>
              <div className="p-4 rounded-lg border" style={{ background: C.surface, borderColor: C.border }}>
                <p className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color: C.textPrimary }}>
                  {manifest.remarks}
                </p>
              </div>
            </div>
          )}

          {/* Documents list — landing services-list style */}
          <div className="px-6 sm:px-8 py-6">
            <div className="flex items-center justify-between mb-5">
              <p className="text-[10px] uppercase tracking-[0.25em] font-bold" style={{ color: C.textSilver }}>
                Documents
              </p>
              <span className="text-[10px]" style={{ color: C.textSilver }}>
                {totalDocs} doc{totalDocs !== 1 ? 's' : ''}
              </span>
            </div>

            {totalDocs === 0 ? (
              <div className="py-12 text-center border border-dashed rounded-xl" style={{ borderColor: C.border }}>
                <Package className="w-8 h-8 mx-auto mb-3" style={{ color: C.textGhost }} />
                <p className="text-sm uppercase tracking-widest" style={{ color: C.textMuted }}>No documents</p>
              </div>
            ) : (
              <>
                {/* Column headers */}
                <div className="grid grid-cols-[2rem_1fr_auto_auto] gap-3 pb-2.5 text-[10px] uppercase tracking-[0.15em] border-b mb-0" style={{ color: C.textMuted, borderColor: C.divider }}>
                  <span>#</span>
                  <span>Ship To</span>
                  <span className="hidden sm:block">DN/TRA</span>
                  <span className="text-right">Qty</span>
                </div>

                <div style={{ borderBottom: `1px solid ${C.divider}` }}>
                  {manifest.items!.map((item, idx) => (
                    <div key={idx}
                      className="grid grid-cols-[2rem_1fr_auto_auto] gap-3 py-3.5 group transition-all duration-200 hover:pl-1 items-center"
                      style={{ borderBottom: `1px solid ${C.divider}` }}
                    >
                      <span className="text-[11px] font-bold transition-colors" style={{ color: C.textGhost }}>
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm truncate transition-colors" style={{ color: C.textPrimary }}>
                          {item.ship_to_name || '—'}
                        </p>
                        {/* DN visible on mobile under ship-to */}
                        <p className="text-[11px] mt-0.5 sm:hidden" style={{ color: C.textSilver }}>{item.document_number || '—'}</p>
                      </div>
                      <span className="hidden sm:block text-[11px] text-right flex-shrink-0" style={{ color: C.textSilver }}>
                        {item.document_number || '—'}
                      </span>
                      <span className="text-sm tabular-nums text-right flex-shrink-0" style={{ color: C.accent }}>
                        ×{item.total_quantity ?? 0}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Footer total */}
                <div className="flex items-center justify-between mt-4 pt-4 border-t" style={{ borderColor: C.divider }}>
                  <span className="text-[10px] uppercase tracking-[0.2em]" style={{ color: C.textSilver }}>
                    {totalDocs} document{totalDocs !== 1 ? 's' : ''}
                  </span>
                  <span className="text-[10px] tabular-nums" style={{ color: C.textPrimary }}>
                    Total: <span style={{ color: C.lime }}>{totalQty}</span>
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Footer — landing style */}
          <div className="border-t mx-6 sm:mx-8 py-4 flex items-center justify-between mb-2" style={{ borderColor: C.divider }}>
            <p className="text-[11px]" style={{ color: C.textMuted }}>SF Express · Cebu Warehouse</p>
            <p className="text-[11px]" style={{ color: C.textMuted }}>{new Date().getFullYear()}</p>
          </div>
        </div>
      </div>
    </div>
  )
}