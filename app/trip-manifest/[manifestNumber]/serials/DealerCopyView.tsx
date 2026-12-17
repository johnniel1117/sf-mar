'use client'

import { getCategoryFromBinCode, MATCODE_CBM_MAP } from '@/lib/category-mapping'

import type { SerialEntry } from '@/lib/utils/tripManifestPdfGenerator'
import BarcodeSVG from './BarcodeSVG' 
import PrintButton from './PrintButton'


export interface DNGroup {
  dnNo:          string
  shipToName:    string
  shipToAddress: string
  rows:          SerialEntry[]
  totalQuantity?: number
}

type MaterialMappingLookup = Record<string, { category: string; cbm: number | null }>

const getCBMFromMatcode = (
  code: string,
  mappings: MaterialMappingLookup,
  mappingsLoaded: boolean,
): number | null => {
  if (!code) return null
  const normalizedCode = code.toUpperCase()
  if (Object.prototype.hasOwnProperty.call(mappings, normalizedCode)) {
    return mappings[normalizedCode].cbm
  }
  if (mappingsLoaded) return null
  return MATCODE_CBM_MAP[code] ?? MATCODE_CBM_MAP[normalizedCode] ?? null
}

function formatDateShort(): string {
  return new Date().toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' })
}

function isBracketSerial(serial: SerialEntry): boolean {
  const values = Object.values(serial).map(value =>
    String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  )
  return values.some(value => value.startsWith('TD0042653'))
    || values.some(value => value.includes('BRACKET') || value.includes('BRKT'))
}

export default function DealerCopyView({
  manifestNumber,
  groups,
  materialMappings = {},
  materialMappingsLoaded = false,
}: {
  manifestNumber: string
  groups: DNGroup[]
  materialMappings?: MaterialMappingLookup
  materialMappingsLoaded?: boolean
}) {
  return (
    <div style={{ backgroundColor: '#0D1117', minHeight: '100vh' }}>
      <style>{`
        .serial-table-wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; }
        .serial-table { min-width: 700px; }
        .manifest-detail-value { min-width: 0; overflow-wrap: anywhere; }
        @media print {
          .no-print { display: none !important; }
          .dn-page { page-break-after: always; }
          .dn-page:last-child { page-break-after: auto; }
          body { background: #fff !important; }
          .serial-table-wrap { overflow: visible; }
        }
        @media (max-width: 640px) {
          .dealer-header { flex-direction: column; gap: 14px; }
          .dealer-header > :last-child { width: 100%; text-align: left; }
          .dealer-header > :last-child > .barcode-wrap { justify-content: flex-start; }
          .order-number { font-size: 1rem; line-height: 1.35; overflow-wrap: anywhere; }
          .manifest-detail-row { font-size: 9px; }
          .manifest-detail-label { width: 64px !important; flex-shrink: 0; }
        }
      `}</style>

      {/* Screen-only header */}
      <div className="no-print flex items-center justify-between max-w-[820px] mx-auto px-4 py-6">
        <div>
          <p className="text-[10px] uppercase tracking-[0.25em] font-bold mb-1" style={{ color: '#E8192C' }}>
            Serial List
          </p>
          <h1 className="text-xl font-bold" style={{ color: '#C9D1D9' }}>{manifestNumber}</h1>
          <p className="text-[12px] mt-1" style={{ color: '#8B949E' }}>
            {groups.length} document{groups.length !== 1 ? 's' : ''}
          </p>
        </div>
        <PrintButton />
      </div>

      {groups.length === 0 && (
        <p className="no-print text-center py-16" style={{ color: '#6E7681' }}>
          No serial data found for this manifest.
        </p>
      )}

      {/* Printable Dealer's Copy pages — one per DN */}
      <div className="max-w-[820px] mx-auto space-y-6 px-2 sm:px-4 pb-10">
        {groups.map(group => {
          const rows = group.rows.filter(r => r.materialCode && r.barcode)
          const hasBracket = rows.some(isBracketSerial)
          const totalQuantity = hasBracket && group.totalQuantity != null
            ? group.totalQuantity
            : rows.length
          const totalCbm = rows.reduce((s, r) => {
            const c = getCBMFromMatcode(r.materialCode, materialMappings, materialMappingsLoaded)
            return c != null ? s + c : s
          }, 0)

          return (
            <div
              key={group.dnNo}
              className="dn-page bg-white text-black p-3 sm:p-6 rounded-sm"
              style={{ fontFamily: 'Arial, sans-serif', fontSize: 11 }}
            >
              {/* Header */}
              <div className="dealer-header flex justify-between items-start pb-2.5 mb-4" style={{ borderBottom: '2px solid #000' }}>
                <div>
                  <img src="/sf.png" alt="SF Express Logo" style={{ height: 60, width: 'auto' }} />
                  <div className="text-[9px] leading-tight mt-1.5">
                    <strong>SF Express Warehouse</strong><br />TINGUB, MANDAUE, CEBU
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-bold tracking-wide" style={{ color: '#FF2C2C' }}>DEALER&apos;S COPY</div>
                  <div className="barcode-wrap mt-2 flex justify-end">
                    <BarcodeSVG value={group.dnNo} height={60} width={2} />
                  </div>
                </div>
              </div>

              <div className="text-center my-4">
                <div className="order-number text-xl font-bold">ORDER NO : {group.dnNo}</div>
              </div>

              <div className="manifest-detail-row flex gap-2 mb-1 text-[10px]"><div className="manifest-detail-label font-bold" style={{ width: 80 }}>Client</div><div className="manifest-detail-value">HAIER PHILIPPINES INC.</div></div>
              <div className="manifest-detail-row flex gap-2 mb-1 text-[10px]"><div className="manifest-detail-label font-bold" style={{ width: 80 }}>Date</div><div className="manifest-detail-value">{formatDateShort()}</div></div>
              <div className="manifest-detail-row flex gap-2 mb-1 text-[10px]"><div className="manifest-detail-label font-bold" style={{ width: 80 }}>Customer</div><div className="manifest-detail-value">{group.shipToName || 'N/A'}</div></div>
              <div className="manifest-detail-row flex gap-2 mb-1 text-[10px]"><div className="manifest-detail-label font-bold" style={{ width: 80 }}>Address</div><div className="manifest-detail-value">{group.shipToAddress || ''}</div></div>

              <div className="serial-table-wrap my-4">
              <table className="serial-table w-full border-collapse" style={{ fontSize: 10 }}>
                <thead>
                  <tr>
                    <th className="p-1.5 text-center font-bold" style={{ border: '1px solid #000', width: 35 }}>NO.</th>
                    <th className="p-1.5 text-center font-bold" style={{ border: '1px solid #000', width: 110 }}>CATEGORY</th>
                    <th className="p-1.5 text-center font-bold" style={{ border: '1px solid #000', width: 240 }}>MATERIAL DESCRIPTION</th>
                    <th className="p-1.5 text-center font-bold" style={{ border: '1px solid #000', width: 180 }}>SERIAL NUMBER</th>
                    <th className="p-1.5 text-center font-bold" style={{ border: '1px solid #000', width: 60 }}>CBM</th>
                    <th className="p-1.5 text-center font-bold" style={{ border: '1px solid #000', width: 80 }}>REMARKS</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, idx) => {
                    const cbm = getCBMFromMatcode(r.materialCode, materialMappings, materialMappingsLoaded)
                    const mapping = materialMappings[r.materialCode.toUpperCase()]
                    return (
                      <tr key={idx}>
                        <td className="p-1.5 text-center" style={{ border: '1px solid #000' }}>{idx + 1}</td>
                        <td className="p-1.5 text-center" style={{ border: '1px solid #000' }}>{(mapping?.category ?? getCategoryFromBinCode(r.barcode, materialMappingsLoaded)).toUpperCase()}</td>
                        <td className="p-1.5 text-center" style={{ border: '1px solid #000' }}>{r.materialDesc || r.materialCode}</td>
                        <td className="p-1.5 text-center font-bold" style={{ border: '1px solid #000' }}>{r.barcode}</td>
                        <td className="p-1.5 text-center" style={{ border: '1px solid #000' }}>{cbm != null ? cbm : '—'}</td>
                        <td className="p-1.5" style={{ border: '1px solid #000' }}></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              </div>

              <div className="flex gap-6 mt-2.5 text-[11px]">
                <div className="font-bold">TOTAL QTY: {totalQuantity}</div>
                <div className="font-bold">TOTAL CBM: {totalCbm.toFixed(2)}</div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}