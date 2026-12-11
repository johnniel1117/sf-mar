'use client'

import React from 'react'
import { FileText, FileSpreadsheet, Download, ArrowUpRight, ClipboardList } from 'lucide-react'

export type DownloadType = 'pdf' | 'pdf-detailed' | 'excel' | 'both'

const C = {
  bg:           '#0D1117',
  surface:      '#161B22',
  surfaceHover: '#21262D',
  border:       '#30363D',
  borderHover:  '#8B949E',
  divider:      '#21262D',
  accent:       '#9d7bf8',
  accentHover:  '#b39eff',
  accentBg:     'rgba(157,123,248,0.08)',
  accentBorder: 'rgba(157,123,248,0.30)',
  lime:         '#C1F85C',
  textPrimary:  '#C9D1D9',
  textSilver:   '#B1BAC4',
  textMuted:    '#6E7681',
  textGhost:    '#484F58',
}

interface DownloadModalProps {
  isOpen: boolean
  downloadType: DownloadType
  onDownloadTypeChange: (type: DownloadType) => void
  onConfirm: () => void
  onClose: () => void
}

export function DownloadModal({
  isOpen,
  downloadType,
  onDownloadTypeChange,
  onConfirm,
  onClose,
}: DownloadModalProps) {
  if (!isOpen) return null

  const options: {
    type:  DownloadType
    label: string
    desc:  string
    index: string
    icon:  React.ElementType
  }[] = [
    {
      type:  'pdf',
      label: 'PDF — Standard',
      desc:  'Summary view: DN No., Ship To, Qty',
      index: '01',
      icon:  FileText,
    },
    {
      type:  'pdf-detailed',
      label: 'PDF — Detailed',
      desc:  'Per-item breakdown: Material Code, Description, Location, Qty',
      index: '02',
      icon:  ClipboardList,
    },
    {
      type:  'excel',
      label: 'Excel Spreadsheet',
      desc:  'Editable data & analysis',
      index: '03',
      icon:  FileSpreadsheet,
    },
    {
      type:  'both',
      label: 'Both Formats',
      desc:  'Standard PDF + Excel downloaded at once',
      index: '04',
      icon:  Download,
    },
  ]

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 backdrop-blur-md"
      style={{ background: 'rgba(13,17,23,0.80)' }}
      onClick={onClose}
    >
      <div
        className="border rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden"
        style={{ background: C.bg, borderColor: C.border }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-7 pt-7 pb-5 border-b"
          style={{ borderColor: C.divider }}
        >
          <p className="text-[10px] uppercase tracking-[0.25em] font-bold mb-1.5" style={{ color: C.lime }}>
            Export
          </p>
          <h3 className="text-xl tracking-tight leading-none" style={{ color: C.textPrimary }}>
            Download Manifest
          </h3>
        </div>

        {/* Options */}
        <div className="px-0" style={{ borderTopColor: C.divider }}>
          {options.map(opt => {
            const active = downloadType === opt.type
            const Icon   = opt.icon
            return (
              <button
                key={opt.type}
                onClick={() => onDownloadTypeChange(opt.type)}
                className="w-full flex items-center gap-5 px-7 py-4 transition-all duration-200 group text-left border-b"
                style={{
                  borderColor: C.divider,
                  background: active ? C.accentBg : 'transparent',
                  paddingLeft: active ? '2rem' : undefined,
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.paddingLeft = '2rem'
                  if (!active) e.currentTarget.style.background = C.surface
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.paddingLeft = active ? '2rem' : undefined
                  if (!active) e.currentTarget.style.background = 'transparent'
                }}
              >
                <span
                  className="text-[11px] font-bold w-5 flex-shrink-0 transition-colors"
                  style={{ color: active ? C.accent : C.textGhost }}
                >
                  {opt.index}
                </span>

                <div
                  className="w-8 h-8 flex-shrink-0 flex items-center justify-center border transition-all duration-200"
                  style={{
                    borderColor: active ? C.accentBorder : C.border,
                    background: active ? C.accentBg : 'transparent',
                  }}
                >
                  <Icon
                    className="w-4 h-4 transition-colors"
                    style={{ color: active ? C.accent : C.textSilver }}
                    strokeWidth={1.5}
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <p
                    className="text-[13px] leading-snug transition-colors"
                    style={{ color: active ? C.textPrimary : C.textSilver }}
                  >
                    {opt.label}
                  </p>
                  <p
                    className="text-[11px] mt-0.5 transition-colors"
                    style={{ color: active ? C.textSilver : C.textMuted }}
                  >
                    {opt.desc}
                  </p>
                </div>

                <ArrowUpRight
                  className="w-4 h-4 flex-shrink-0 transition-all duration-200 translate-x-1 -translate-y-1 group-hover:translate-x-0 group-hover:translate-y-0"
                  style={{ color: active ? C.accent : C.textGhost }}
                />
              </button>
            )
          })}
        </div>

        {/* Footer */}
        <div className="flex gap-3 px-7 py-5 border-t" style={{ borderColor: C.divider }}>
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2.5 border text-[10px] font-bold uppercase tracking-widest transition-all"
            style={{ borderColor: C.border, color: C.textSilver }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = C.borderHover ?? C.accentBorder; e.currentTarget.style.color = C.textPrimary }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = C.border; e.currentTarget.style.color = C.textSilver }}
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="flex-1 px-4 py-2.5 text-[#0D1117] text-[10px] font-bold uppercase tracking-widest hover:opacity-80 transition-all"
            style={{ background: C.lime }}
          >
            Download
          </button>
        </div>
      </div>
    </div>
  )
}