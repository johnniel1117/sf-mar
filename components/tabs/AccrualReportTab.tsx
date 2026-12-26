'use client'

import { useState, useMemo, useEffect, useRef } from 'react'
import {
  Download, Calendar, Search, X, ChevronRight,
  Loader2, Truck, FileText, Users,
} from 'lucide-react'
import { getDispatchedQty, type TripManifest } from '@/lib/services/tripManifestService'
import { createClient } from '@supabase/supabase-js'
import * as XLSX from 'xlsx-js-style'
import { useMaterialMappings } from '@/hooks/useMaterialMappings'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

// ── Design tokens ─────────────────────────────────────────────────────────────
const C = {
  bg:           '#0D1117',
  surface:      'rgba(255,255,255,0.035)',
  surfaceHover: '#21262D',
  border:       'rgba(255,255,255,0.12)',
  divider:      'rgba(255,255,255,0.07)',
  accent:       '#FFFFFF',
  amber:        '#C1F85C',
  warning:      '#F5A623',
  textPrimary:  '#C9D1D9',
  textSilver:   '#B1BAC4',
  textSub:      '#8B949E',
  textMuted:    '#6E7681',
  textGhost:    '#484F58',
  inputBg:      '#0D1117',
  inputBorder:  '#30363D',
  inputText:    '#C9D1D9',
  inputFocus:   '#FFFFFF',
  stripeEven:   'rgba(255,255,255,0.035)',
  stripeOdd:    'transparent',
}

const PANEL_BG =
  'radial-gradient(90% 55% at 0% 0%, rgba(157,123,248,0.16), transparent 70%), radial-gradient(70% 45% at 100% 0%, rgba(96,165,250,0.12), transparent 70%), #0D1117'

// ── Types ─────────────────────────────────────────────────────────────────────

interface SerialEntry {
  dnNo:          string
  orderItem:     string
  factoryCode:   string
  location:      string
  binCode:       string
  materialCode:  string
  materialDesc:  string
  barcode:       string
  materialType:  string
  productStatus: string
  shipTo:        string
  shipToName:    string
  shipToAddress: string
  soldTo:        string
  soldToName:    string
  scanBy:        string
  scanTime:      string | number
}

interface AccrualRow {
  orderNo:       string
  matCode:       string
  matDesc:       string
  category:      string
  cbm:           number | null
  shipToName:    string
  shipToAddress: string
  soldToName:    string
  qty:           number
  dispatchQty:   number
  totalVolume:   number
  drAmount:      number
  trucker:       string
  plateNo:       string
  truckType:     string
  manifestDate:  string
  manifestNo:    string
}

interface TruckerGroup {
  trucker:       string
  plateNo:       string
  truckType:     string
  manifestNo:    string
  rows:          AccrualRow[]
  totalQty:      number
  totalDispatch: number
  totalVol:      number
}

interface DayGroup {
  label:     string
  date:      string
  rows:      AccrualRow[]
  subGroups: TruckerGroup[]
}

// ── Constants ─────────────────────────────────────────────────────────────────

const MONTH_NAMES = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
]
const MONTH_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

// ── Helpers ───────────────────────────────────────────────────────────────────

function getISODate(s: string) { return new Date(s).toISOString().slice(0, 10) }

function formatDayLabel(s: string) {
  const d = new Date(s)
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).format(d)
}

function formatSheetName(s: string) {
  const d = new Date(s)
  return `${MONTH_SHORT[d.getMonth()].toUpperCase()} ${d.getDate()}`
}

function toExcelSerial(s: string) {
  const d = new Date(s)
  const utc = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  return Math.round((utc - Date.UTC(1899, 11, 30)) / 86400000)
}

function sanitizeSheetName(name: string): string {
  // Excel sheet names: max 31 chars, no special chars
  return name.replace(/[\\\/\?\*\[\]:]/g, '').slice(0, 31) || 'Sheet'
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9\-_. ]/g, '').trim() || 'Trucker'
}

function isBracketMaterialCode(code: string): boolean {
  const compact = String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  return compact.startsWith('TD0042653') || compact.includes('BRACKET') || compact.includes('BRKT')
}

function isBracketSerial(serial: SerialEntry): boolean {
  const values = Object.values(serial).map(value =>
    String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  )
  return values.some(value => value.startsWith('TD0042653'))
    || values.some(value => value.includes('BRACKET') || value.includes('BRKT'))
}

function getBracketMaterialTotal(item: { actual_qty_by_material?: Record<string, number> | null }) {
  if (!item.actual_qty_by_material) return 0

  return Object.entries(item.actual_qty_by_material).reduce((sum, [code, qty]) => {
    if (isBracketMaterialCode(code)) {
      return sum + (Number(qty) || 0)
    }
    return sum
  }, 0)
}

// ── Supabase fetch ────────────────────────────────────────────────────────────

const FETCH_BATCH_SIZE = 20

async function fetchBatch(dns: string[]): Promise<{ document_number: string; serial_data: string | null }[]> {
  const { data, error } = await supabase
    .from('excel_uploads')
    .select('document_number, serial_data')
    .in('document_number', dns)

  if (error) {
    console.error('[AccrualReport] batch fetch error:', error.message)
    return []
  }
  return data ?? []
}

async function fetchSerialsForDNs(dns: string[]): Promise<Map<string, SerialEntry[]>> {
  const map = new Map<string, SerialEntry[]>()
  if (!dns.length) return map

  const unique   = [...new Set(dns)]
  const stripped = unique.map(d => d.replace(/^0+/, '')).filter(s => s && !unique.includes(s))
  const variants = [...unique, ...stripped]

  const chunks: string[][] = []
  for (let i = 0; i < variants.length; i += FETCH_BATCH_SIZE) {
    chunks.push(variants.slice(i, i + FETCH_BATCH_SIZE))
  }

  const results = await Promise.all(chunks.map(fetchBatch))
  const rows = results.flat()

  for (const row of rows) {
    let serials: SerialEntry[] = []
    try {
      if (row.serial_data) {
        const parsed = JSON.parse(row.serial_data)
        serials = Array.isArray(parsed) ? parsed : []
      }
    } catch { continue }
    if (!serials.length) continue

    map.set(row.document_number, serials)
    const sk = row.document_number.replace(/^0+/, '')
    if (sk !== row.document_number) map.set(sk, serials)
  }
  return map
}

// ── Row builder ───────────────────────────────────────────────────────────────
//
// `qty` is the ORIGINAL quantity on the DN (serial count per material, or
// total_quantity for single-barcode brackets). `dispatchQty` is what was
// actually dispatched: the recorded actual_qty_by_material entry when
// present, falling back to the original quantity.

function buildAccrualRows(
  manifests: TripManifest[],
  serialsMap: Map<string, SerialEntry[]>,
  getCategory: (matcode: string) => string,
  getCBM: (matcode: string) => number | null,
): AccrualRow[] {
  const rows: AccrualRow[] = []

  for (const m of manifests) {
    if (!m.manifest_date) continue
    const manifestNo = m.manifest_number ?? ''

    for (const item of m.items ?? []) {
      const dn      = item.document_number ?? ''
      const serials = serialsMap.get(dn) ?? serialsMap.get(dn.replace(/^0+/, ''))

      if (serials && serials.length > 0) {
        const groupMap = new Map<string, SerialEntry[]>()
        for (const s of serials) {
          const key = `${s.materialCode}||${s.orderItem}`
          if (!groupMap.has(key)) groupMap.set(key, [])
          groupMap.get(key)!.push(s)
        }

        for (const group of groupMap.values()) {
          const first = group[0]
          const isBracketGroup = group.some(isBracketSerial) || isBracketMaterialCode(first.materialCode)

          const bracketMaterialTotal = getBracketMaterialTotal(item)
          const recordedQty = item.actual_qty_by_material?.[first.materialCode]
          const effectiveDispatchQty = getDispatchedQty(item)
          const hasRecordedQty = recordedQty != null && Number.isFinite(recordedQty) && recordedQty > 0
          const isSingleBarcodeBracket = isBracketGroup && group.length === 1

          // Original quantity: what the DN line originally called for (one
          // serial per unit). Never overridden by the recorded dispatch figure.
          const originalQty = group.length

          // Dispatched quantity: the manually recorded actual when present,
          // otherwise assume the original was fully dispatched.
          const materialDispatchQty = hasRecordedQty ? recordedQty : originalQty

          // A bracket's one barcode can represent the whole order. Every other
          // material keeps its own original / dispatched quantity.
          const orderedQty = isSingleBarcodeBracket
            ? (item.total_quantity ?? effectiveDispatchQty ?? bracketMaterialTotal ?? originalQty)
            : originalQty
          const dispatchQty = isSingleBarcodeBracket
            ? (item.actual_qty_dispatch ?? item.total_quantity ?? orderedQty)
            : materialDispatchQty

          const matCode = first.materialCode ?? ''
          const mappedCBM = matCode ? getCBM(matCode) : null
          const totalVolume = mappedCBM === null
            ? (item.total_cbm ?? 0)
            : mappedCBM * dispatchQty

          rows.push({
            orderNo:       dn,
            matCode,
            matDesc:       first.materialDesc  ?? '',
            category:      matCode ? getCategory(matCode) : (first.materialType ?? ''),
            cbm:           mappedCBM,
            shipToName:    first.shipToName    ?? '—',
            shipToAddress: first.shipToAddress ?? '—',
            soldToName:    first.soldToName    ?? '—',
            qty:           orderedQty,
            dispatchQty,
            totalVolume,
            drAmount:      0,
            trucker:       m.trucker           ?? '',
            plateNo:       m.plate_no          ?? '',
            truckType:     m.truck_type        ?? '',
            manifestDate:  m.manifest_date,
            manifestNo,
          })
        }
      } else {
        rows.push({
          orderNo:       dn,
          matCode:       '',
          matDesc:       '',
          category:      '',
          cbm:           null,
          shipToName:    item.ship_to_name  ?? '—',
          shipToAddress: '—',
          soldToName:    '—',
          qty:           item.total_quantity ?? 0,
          dispatchQty:   getDispatchedQty(item),
          totalVolume:   item.total_cbm      ?? 0,
          drAmount:      0,
          trucker:       m.trucker           ?? '',
          plateNo:       m.plate_no          ?? '',
          truckType:     m.truck_type        ?? '',
          manifestDate:  m.manifest_date,
          manifestNo,
        })
      }
    }
  }
  return rows
}

// ── Grouping ──────────────────────────────────────────────────────────────────

function groupByDay(rows: AccrualRow[]): DayGroup[] {
  const dayMap = new Map<string, AccrualRow[]>()
  for (const r of rows) {
    const key = getISODate(r.manifestDate)
    if (!dayMap.has(key)) dayMap.set(key, [])
    dayMap.get(key)!.push(r)
  }

  return Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, dayRows]) => {
      const truckerMap = new Map<string, TruckerGroup>()
      for (const r of dayRows) {
        // Include manifestNo so two separate trips on the same day with the
        // same trucker/plate never collapse into a single subgroup.
        const key = `${r.trucker}||${r.plateNo}||${r.manifestNo}`
        if (!truckerMap.has(key)) {
          truckerMap.set(key, {
            trucker:       r.trucker,
            plateNo:       r.plateNo,
            truckType:     r.truckType,
            manifestNo:    r.manifestNo,
            rows:          [],
            totalQty:      0,
            totalDispatch: 0,
            totalVol:      0,
          })
        }
        const g = truckerMap.get(key)!
        g.rows.push(r)
        g.totalQty      += r.qty
        g.totalDispatch += r.dispatchQty
        g.totalVol      += r.totalVolume
      }
      return { label: formatDayLabel(date), date, rows: dayRows, subGroups: Array.from(truckerMap.values()) }
    })
}

// ── Excel sheet builder (shared between both export functions) ────────────────

const COLS = [
  'ORDER NO', 'MAT CODE', 'MAT DESC', 'CATEGORY',
  'SOLD TO NAME', 'SHIP TO NAME', 'SHIP TO ADDRESS',
  'QTY', 'DISPATCH QTY', 'CBM', 'TOTAL CBM', 'DR AMOUNT',
  'TRUCKER', 'PLATE NO.', 'TRUCK TYPE', 'DATE DISPATCHED', 'MANIFEST NO',
]
const COL_WIDTHS = [20, 18, 36, 14, 34, 30, 42, 8, 12, 10, 12, 12, 20, 12, 14, 16, 18]

function buildWorksheetForGroups(groups: TruckerGroup[]): XLSX.WorkSheet {
  const bThin = { top:{style:'thin'}, bottom:{style:'thin'}, left:{style:'thin'}, right:{style:'thin'} }

  const headerStyle = {
    font:      { bold: true, sz: 10, color: { rgb: 'FFFFFF' } },
    fill:      { fgColor: { rgb: '1E3A5F' } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border:    bThin,
  }
  const subtotalStyle = {
    font:      { bold: true, sz: 10, color: { rgb: '1E3A5F' } },
    fill:      { fgColor: { rgb: 'EBF0FA' } },
    alignment: { horizontal: 'center', vertical: 'center' },
  }
  // Pastel yellow for QTY, DISPATCH QTY, CBM and TOTAL CBM totals
  const totalStyle = {
    ...subtotalStyle,
    fill:   { patternType: 'solid', fgColor: { rgb: 'FFF2B2' } },
    border: bThin,
  }

  const ws: XLSX.WorkSheet = {}
  ws['!merges'] = []
  let row = 0

  const setCell = (r: number, c: number, v: any, s: any = {}, t: XLSX.CellObject['t'] = 's') => {
    ws[XLSX.utils.encode_cell({ r, c })] = { v, t, s } as XLSX.CellObject
  }

  // Writes a subtotal row
  const setTotalRow = (qty: number, dispatch: number, cbm: number, totalCbm: number) => {
    const totals: Record<number, number> = { 7: qty, 8: dispatch, 9: cbm, 10: totalCbm }

    COLS.forEach((_, c) => {
      if (c in totals) {
        const style = c >= 9 ? { ...totalStyle, numFmt: '0.000' } : totalStyle
        setCell(row, c, totals[c], style, 'n')
      } else {
        setCell(row, c, '', subtotalStyle)
      }
    })
    row++
  }

  // Header row
  COLS.forEach((h, c) => setCell(row, c, h, headerStyle))
  row++

  for (const sub of groups) {
    sub.rows.forEach((r2, idx) => {
      const fill = { fgColor: { rgb: idx % 2 === 0 ? 'F6F8FA' : 'FFFFFF' } }
      const base = { font:{sz:10}, fill, border:bThin, alignment:{horizontal:'center',vertical:'center',wrapText:true} }
      const bold = { ...base, font:{sz:10,bold:true} }
      const isShort = r2.dispatchQty < r2.qty
      const dispatchStyle = { ...base, font:{ sz:10, bold:true, color:{ rgb: isShort ? 'B45309' : '000000' } } }

      const orderNoVal = r2.orderNo.replace(/^0+/, '')

      setCell(row,  0, orderNoVal,                     bold)
      setCell(row,  1, r2.matCode       || '—',        base)
      setCell(row,  2, r2.matDesc       || '—',        base)
      setCell(row,  3, r2.category      || '—',        base)
      setCell(row,  4, r2.soldToName    || '—',        base)
      setCell(row,  5, r2.shipToName    || '—',        base)
      setCell(row,  6, r2.shipToAddress || '—',        base)
      setCell(row,  7, r2.qty,                         base, 'n')
      setCell(row,  8, r2.dispatchQty,                 dispatchStyle, 'n')
      setCell(row,  9, r2.cbm ?? '',                   base, r2.cbm === null ? 's' : 'n')
      setCell(row, 10, r2.totalVolume,                 base, 'n')
      setCell(row, 11, r2.drAmount,                    base, 'n')
      setCell(row, 12, r2.trucker,                     base)
      setCell(row, 13, r2.plateNo,                     base)
      setCell(row, 14, r2.truckType,                   base)
      setCell(row, 15, toExcelSerial(r2.manifestDate), { ...base, numFmt:'MM/DD/YYYY' }, 'n')
      setCell(row, 16, r2.manifestNo || '—',           base)
      row++
    })

    const subCbm = sub.rows.reduce((s, r) => s + (r.cbm ?? 0), 0)
    setTotalRow(sub.totalQty, sub.totalDispatch, subCbm, sub.totalVol)
  }

  ws['!ref']  = `A1:Q${row}`
  ws['!cols'] = COL_WIDTHS.map(wch => ({ wch }))
  ws['!rows'] = Array.from({ length: row }, () => ({ hpt: 28 }))

  return ws
}

function buildWorksheetForDay(day: DayGroup): XLSX.WorkSheet {
  return buildWorksheetForGroups(day.subGroups)
}

// ── Excel export — full month (all truckers in one file, sheets per day) ──────

function exportAccrualExcel(dayGroups: DayGroup[], monthLabel: string) {
  const wb = XLSX.utils.book_new()
  for (const day of dayGroups) {
    const ws = buildWorksheetForDay(day)
    XLSX.utils.book_append_sheet(wb, ws, formatSheetName(day.date))
  }
  XLSX.writeFile(wb, `Accrual-${monthLabel.replace(' ', '-')}-${new Date().toISOString().slice(0,10)}.xlsx`)
}

// ── Excel export — per trucker (one file per trucker, sheets per day) ─────────

function exportByTrucker(dayGroups: DayGroup[], monthLabel: string) {
  const truckerRowMap = new Map<string, Map<string, AccrualRow[]>>()

  for (const day of dayGroups) {
    for (const sub of day.subGroups) {
      const key = sub.trucker || sub.plateNo || 'Unknown'
      if (!truckerRowMap.has(key)) truckerRowMap.set(key, new Map())
      const dateMap = truckerRowMap.get(key)!
      if (!dateMap.has(day.date)) dateMap.set(day.date, [])
      dateMap.get(day.date)!.push(...sub.rows)
    }
  }

  for (const [truckerName, dateMap] of truckerRowMap.entries()) {
    const wb = XLSX.utils.book_new()

    const sortedDates = Array.from(dateMap.keys()).sort()

    for (const isoDate of sortedDates) {
      const rows = dateMap.get(isoDate)!

      const manifestMap = new Map<string, AccrualRow[]>()
      for (const r of rows) {
        const key = r.manifestNo || '—'
        if (!manifestMap.has(key)) manifestMap.set(key, [])
        manifestMap.get(key)!.push(r)
      }

      const truckerSubGroups: TruckerGroup[] = Array.from(manifestMap.entries()).map(([manifestNo, mRows]) => ({
        trucker:       mRows[0]?.trucker   ?? '',
        plateNo:       mRows[0]?.plateNo   ?? '',
        truckType:     mRows[0]?.truckType ?? '',
        manifestNo,
        rows:          mRows,
        totalQty:      mRows.reduce((s, r) => s + r.qty, 0),
        totalDispatch: mRows.reduce((s, r) => s + r.dispatchQty, 0),
        totalVol:      mRows.reduce((s, r) => s + r.totalVolume, 0),
      }))

      const syntheticDay: DayGroup = {
        label:     formatDayLabel(isoDate),
        date:      isoDate,
        rows,
        subGroups: truckerSubGroups,
      }

      const ws = buildWorksheetForDay(syntheticDay)
      const sheetName = sanitizeSheetName(formatSheetName(isoDate))
      XLSX.utils.book_append_sheet(wb, ws, sheetName)
    }

    const safeFileName = sanitizeFileName(truckerName)
    const dateStr = new Date().toISOString().slice(0, 10)
    XLSX.writeFile(wb, `Accrual-${monthLabel.replace(' ', '-')}-${safeFileName}-${dateStr}.xlsx`)
  }
}

// ── Excel export — one workbook, one sheet per trucker ─────────────────────

function exportAccrualByTruckerOneFile(dayGroups: DayGroup[], monthLabel: string) {
  const truckerRows = new Map<string, AccrualRow[]>()
  for (const day of dayGroups) {
    for (const sub of day.subGroups) {
      const key = sub.trucker || sub.plateNo || 'Unknown'
      if (!truckerRows.has(key)) truckerRows.set(key, [])
      truckerRows.get(key)!.push(...sub.rows)
    }
  }

  const wb = XLSX.utils.book_new()
  const usedSheetNames = new Set<string>()

  const sortedTruckerNames = Array.from(truckerRows.keys()).sort((a, b) => a.localeCompare(b))

  for (const truckerName of sortedTruckerNames) {
    const rows = truckerRows.get(truckerName)!

    const blockMap = new Map<string, AccrualRow[]>()
    for (const r of rows) {
      const key = `${getISODate(r.manifestDate)}||${r.manifestNo || '—'}||${r.plateNo}`
      if (!blockMap.has(key)) blockMap.set(key, [])
      blockMap.get(key)!.push(r)
    }

    const groups: TruckerGroup[] = Array.from(blockMap.entries())
      .sort(([, aRows], [, bRows]) => aRows[0].manifestDate.localeCompare(bRows[0].manifestDate))
      .map(([, gRows]) => ({
        trucker:       gRows[0]?.trucker    ?? '',
        plateNo:       gRows[0]?.plateNo    ?? '',
        truckType:     gRows[0]?.truckType  ?? '',
        manifestNo:    gRows[0]?.manifestNo ?? '',
        rows:          gRows,
        totalQty:      gRows.reduce((s, r) => s + r.qty, 0),
        totalDispatch: gRows.reduce((s, r) => s + r.dispatchQty, 0),
        totalVol:      gRows.reduce((s, r) => s + r.totalVolume, 0),
      }))

    const ws = buildWorksheetForGroups(groups)

    let sheetName = sanitizeSheetName(truckerName)
    let suffix = 2
    while (usedSheetNames.has(sheetName)) {
      const base = sanitizeSheetName(truckerName).slice(0, 28)
      sheetName = `${base} (${suffix++})`
    }
    usedSheetNames.add(sheetName)

    XLSX.utils.book_append_sheet(wb, ws, sheetName)
  }

  const dateStr = new Date().toISOString().slice(0, 10)
  XLSX.writeFile(wb, `Accrual-${monthLabel.replace(' ', '-')}-AllTruckers-${dateStr}.xlsx`)
}

// ── Category pill ─────────────────────────────────────────────────────────────

function CategoryPill({ category }: { category: string }) {
  if (!category) return null
  return (
    <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-sm"
      style={{ background: C.surface, color: C.textSilver, border: `1px solid ${C.border}` }}>
      {category}
    </span>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

export function AccrualReportTab({ manifests, isHeaderCompact }: { manifests: TripManifest[]; isHeaderCompact: boolean }) {
  const { getCategory, getCBM } = useMaterialMappings()
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const n = new Date()
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`
  })
  const [search,       setSearch]       = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [expandedDay,  setExpandedDay]  = useState<string | null>(null)
  const [serialsMap,   setSerialsMap]   = useState<Map<string, SerialEntry[]>>(new Map())
  const [loading,      setLoading]      = useState(false)
  const searchInputRef = useRef<HTMLInputElement>(null)

  // "/" focuses search, matching the shortcut used in Saved Manifests.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement !== searchInputRef.current) {
        e.preventDefault()
        searchInputRef.current?.focus()
      }
      if (e.key === 'Escape' && document.activeElement === searchInputRef.current) {
        setSearch('')
        searchInputRef.current?.blur()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const [selYear, selMonth] = selectedMonth.split('-').map(Number)
  const monthLabel = `${MONTH_NAMES[selMonth - 1]} ${selYear}`

  const availableMonths = useMemo(() => {
    const set = new Set<string>()
    for (const m of manifests) {
      if (!m.manifest_date) continue
      const d = new Date(m.manifest_date)
      set.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
    }
    return Array.from(set).sort().reverse()
  }, [manifests])

  const monthManifests = useMemo(() =>
    manifests.filter(m => {
      if (!m.manifest_date) return false
      const d = new Date(m.manifest_date)
      return d.getFullYear() === selYear && d.getMonth() + 1 === selMonth
    }),
  [manifests, selYear, selMonth])

  const dnsKey = useMemo(() => {
    return [...new Set(
      monthManifests.flatMap(m => (m.items ?? []).map(i => i.document_number ?? '').filter(Boolean))
    )].sort().join(',')
  }, [monthManifests])

  useEffect(() => {
    const dns = dnsKey ? dnsKey.split(',') : []
    if (!dns.length) { setSerialsMap(new Map()); return }

    let cancelled = false
    setLoading(true)
    fetchSerialsForDNs(dns).then(map => {
      if (!cancelled) { setSerialsMap(map); setLoading(false) }
    })
    return () => { cancelled = true }
  }, [dnsKey])

  const allRows = useMemo(
    () => buildAccrualRows(monthManifests, serialsMap, getCategory, getCBM),
    [monthManifests, serialsMap, getCategory, getCBM],
  )

  const dayGroups = useMemo(() => {
    let groups = groupByDay(allRows)
    if (search.trim()) {
      const q = search.toLowerCase()
      groups = groups.filter(g =>
        g.label.toLowerCase().includes(q) ||
        g.rows.some(r =>
          r.orderNo.toLowerCase().includes(q)       ||
          r.matCode.toLowerCase().includes(q)       ||
          r.matDesc.toLowerCase().includes(q)       ||
          r.shipToName.toLowerCase().includes(q)    ||
          r.shipToAddress.toLowerCase().includes(q) ||
          r.soldToName.toLowerCase().includes(q)    ||
          r.trucker.toLowerCase().includes(q)       ||
          r.plateNo.toLowerCase().includes(q)
        )
      )
    }
    return groups
  }, [allRows, search])

  const totalQty      = allRows.reduce((s, r) => s + r.qty, 0)
  const totalDispatch = allRows.reduce((s, r) => s + r.dispatchQty, 0)
  const totalVol       = allRows.reduce((s, r) => s + r.totalVolume, 0)
  const totalDays      = dayGroups.length
  const hasSerials      = allRows.some(r => r.matCode)
  const hasShortfall    = totalDispatch < totalQty

  const gridCols   = hasSerials
    ? '220px 200px 1fr 100px 300px 340px 70px 80px 90px'
    : '220px 1fr 300px 70px 80px 90px'
  const minWidth   = hasSerials ? '1280px' : '760px'
  const colHeaders = hasSerials
    ? ['Order No.', 'Mat Code', 'Description', 'Type', 'Sold To', 'Ship To / Address', 'Qty', 'Dispatch', 'CBM']
    : ['Order No.', 'Ship To', 'Address', 'Qty', 'Dispatch', 'CBM']

  const canExport = dayGroups.length > 0 && !loading

  return (
    <div className="min-h-full flex flex-col" style={{ background: PANEL_BG }}>

      {/* ══ HEADER ══════════════════════════════════════════════════════════════ */}
      <div
        className={`sticky top-0 z-40 ${
          isHeaderCompact
            ? 'grid grid-cols-1 items-center sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]'
            : ''
        }`}
        style={{
          background: isHeaderCompact ? 'rgba(13,17,23,0.9)' : 'transparent',
          backdropFilter: 'blur(16px)',
          borderBottom: isHeaderCompact ? `1px solid ${C.divider}` : 'none',
        }}
      >
        <div
          className={`transition-[padding] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            isHeaderCompact ? 'px-4 sm:px-6 py-2' : 'px-5 sm:px-8 pt-5 sm:pt-6 pb-4'
          }`}
          style={{ borderBottom: isHeaderCompact ? 'none' : `1px solid ${C.divider}` }}
        >
          <div className={`flex transition-[gap] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            isHeaderCompact
              ? 'flex-col sm:flex-row justify-between items-start sm:items-center gap-2 sm:gap-4'
              : 'flex-col sm:flex-row justify-between items-start sm:items-center gap-5'
          }`}>
            <h2 className={`whitespace-nowrap font-bold tracking-tight transition-[font-size,line-height] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              isHeaderCompact ? 'text-base sm:text-lg leading-tight' : 'text-[clamp(1.6rem,4vw,2.6rem)] leading-[0.93]'
            }`} style={{ color: C.amber, fontFamily: 'var(--font-bricolage)' }}>
              {monthLabel}
            </h2>

            <div className={`flex gap-2 flex-shrink-0 w-full sm:w-auto ${isHeaderCompact ? 'hidden' : ''}`}>
              <button
                onClick={() => exportAccrualExcel(dayGroups, monthLabel)}
                disabled={!canExport}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 text-[11px] font-bold uppercase tracking-widest whitespace-nowrap transition-opacity hover:opacity-80 disabled:opacity-30 disabled:cursor-not-allowed"
                style={{ background: C.amber, color: C.bg }}
                title="Export all truckers — one file, sheets per day"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Export All</span>
                <span className="sm:hidden">Export</span>
              </button>
              <button
                onClick={() => exportByTrucker(dayGroups, monthLabel)}
                disabled={!canExport}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 text-[11px] font-bold uppercase tracking-widest whitespace-nowrap transition-colors hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed"
                style={{ background: '#fff', color: C.bg, border: '1px solid #fff' }}
                title="Export per trucker — one file per trucker, sheets per day"
              >
                <Users className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">By Trucker</span>
                <span className="sm:hidden">Trucker</span>
              </button>
              <button
                onClick={() => exportAccrualByTruckerOneFile(dayGroups, monthLabel)}
                disabled={!canExport}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 text-[11px] font-bold uppercase tracking-widest whitespace-nowrap transition-colors hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed"
                style={{ background: '#fff', color: C.bg, border: '1px solid #fff' }}
                title="One file, one sheet per trucker — rows grouped by truck and date dispatched"
              >
                <FileText className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Trucker Sheets</span>
                <span className="sm:hidden">Sheets</span>
              </button>
            </div>
          </div>
        </div>

        <div
          className={`flex min-w-0 gap-2 transition-[padding,width] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            isHeaderCompact
              ? 'px-4 py-2 sm:col-start-2 sm:row-start-1 sm:px-3'
              : 'px-4 sm:px-8 py-2'
          }`}
          style={{
            background: 'transparent',
            borderBottom: isHeaderCompact ? 'none' : `1px solid ${C.divider}`,
          }}
        >
          <div className="relative flex-shrink-0">
            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
              style={{ color: C.textMuted }} />
            <select
              value={selectedMonth}
              onChange={e => { setSelectedMonth(e.target.value); setExpandedDay(null) }}
              className="h-9 pl-10 pr-4 text-[13px] font-medium appearance-none cursor-pointer outline-none rounded-md transition-colors"
              style={{ background: '#161B22', border: `1px solid ${C.border}`, color: C.textSilver }}
              onFocus={e => (e.currentTarget.style.borderColor = C.inputFocus)}
              onBlur={e  => (e.currentTarget.style.borderColor = C.border)}
            >
              {availableMonths.length === 0 && <option value={selectedMonth}>{monthLabel}</option>}
              {availableMonths.map(m => {
                const [y, mo] = m.split('-').map(Number)
                return <option key={m} value={m}>{MONTH_NAMES[mo - 1]} {y}</option>
              })}
            </select>
          </div>

          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none transition-colors"
              style={{ color: searchFocused ? C.accent : C.textMuted }} />
            <input
              ref={searchInputRef}
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search DN, material, trucker…"
              className="w-full h-9 pl-10 pr-9 bg-transparent text-[13px] rounded-md focus:outline-none transition-all"
              style={{ border: `1px solid ${C.border}`, color: C.textSilver }}
              onFocus={e => { setSearchFocused(true); e.currentTarget.style.borderColor = C.inputFocus; e.currentTarget.style.background = C.surface }}
              onBlur={e  => { setSearchFocused(false); e.currentTarget.style.borderColor = C.border;     e.currentTarget.style.background = 'transparent' }}
            />
            {search ? (
              <button onClick={() => { setSearch(''); searchInputRef.current?.focus() }}
                className="absolute right-3 top-1/2 -translate-y-1/2 transition-opacity hover:opacity-100 opacity-60 p-1"
                style={{ color: C.textSub }}>
                <X className="w-4 h-4" />
              </button>
            ) : !searchFocused && (
              <kbd
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold px-1.5 py-0.5 leading-none rounded-sm"
                style={{ color: C.textMuted, border: `1px solid ${C.border}` }}
              >
                /
              </kbd>
            )}
          </div>
        </div>
      </div>

      {/* ══ LIST HEADER ═════════════════════════════════════════════════════════ */}
      {dayGroups.length > 0 && !loading && (
        <div className="grid px-5 sm:px-8 py-3.5 text-[11px] font-bold uppercase tracking-wider flex-shrink-0"
          style={{
            gridTemplateColumns: '1fr 80px 64px 64px 72px 20px',
            borderBottom: `1px solid ${C.border}`,
            background: 'rgba(255,255,255,0.04)',
            color: C.textMuted,
          }}>
          <span>Dispatch Date</span>
          <span className="hidden sm:block text-center">DNs</span>
          <span className="text-right">Qty</span>
          <span className="text-right">Dispatch</span>
          <span className="text-right">CBM</span>
          <span />
        </div>
      )}

      {/* ══ BODY ════════════════════════════════════════════════════════════════ */}
      <div className="flex-1">

        {/* Loading */}
        {loading && (
          <div className="flex items-center justify-center gap-3 py-20">
            <Loader2 className="w-5 h-5 animate-spin" style={{ color: C.textMuted }} />
            <p className="text-sm" style={{ color: C.textSilver }}>Loading report…</p>
          </div>
        )}

        {/* Empty month */}
        {!loading && monthManifests.length === 0 && (
          <div className="flex items-center justify-center py-20 text-center px-8">
            <p className="text-sm font-medium" style={{ color: C.textSilver }}>No dispatch data for {monthLabel}</p>
          </div>
        )}

        {/* No search results */}
        {!loading && monthManifests.length > 0 && dayGroups.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-center px-8">
            <p className="text-sm font-medium" style={{ color: C.textSilver }}>No matching dispatch data</p>
            <button onClick={() => setSearch('')}
              className="px-4 py-2 text-[12px] font-semibold mt-2 transition-all hover:bg-gray-100"
              style={{ background: '#fff', color: C.bg, border: '1px solid #fff' }}
            >
              Clear search
            </button>
          </div>
        )}

        {/* Day rows */}
        {!loading && dayGroups.map(day => {
          const isOpen      = expandedDay === day.date
          const dayQty      = day.rows.reduce((s, r) => s + r.qty, 0)
          const dayDispatch = day.rows.reduce((s, r) => s + r.dispatchQty, 0)
          const dayVol      = day.rows.reduce((s, r) => s + r.totalVolume, 0)
          const uniqueDNs   = [...new Set(day.rows.map(r => r.orderNo))].length

          return (
            <div key={day.date}
              className="border-b transition-colors duration-150"
              style={{
                borderColor: C.divider,
                background: isOpen ? C.surfaceHover : 'transparent',
              }}>

              {/* Summary row */}
              <button
                className="w-full text-left transition-all duration-150"
                style={{ background: isOpen ? C.surfaceHover : 'transparent' }}
                onMouseEnter={e => { if (!isOpen) e.currentTarget.style.background = C.surfaceHover }}
                onMouseLeave={e => { if (!isOpen) e.currentTarget.style.background = 'transparent' }}
                onClick={() => setExpandedDay(isOpen ? null : day.date)}
              >
                <div className="grid px-5 sm:px-6 py-4 items-center"
                  style={{ gridTemplateColumns: '1fr 80px 64px 64px 72px 20px' }}>

                  <div className="min-w-0">
                    <p className="text-[15px] font-bold" style={{ color: C.textPrimary }}>{day.label}</p>
                    <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                      {day.subGroups.map((sg, i) => (
                        <span key={i} className="text-[11px] font-mono" style={{ color: C.textMuted }}>
                          {sg.plateNo || sg.trucker || 'N/A'}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="hidden sm:block text-center">
                    <span className="text-[12px] tabular-nums" style={{ color: C.textSilver }}>
                      {uniqueDNs}
                    </span>
                  </div>

                  <p className="text-right text-[18px] font-bold tabular-nums" style={{ color: C.textPrimary }}>
                    {dayQty.toLocaleString()}
                  </p>

                  <p className="text-right text-[14px] font-bold tabular-nums"
                    style={{ color: dayDispatch < dayQty ? C.warning : C.textSilver }}>
                    {dayDispatch.toLocaleString()}
                  </p>

                  <p className="text-right text-[14px] font-bold tabular-nums"
                    style={{ color: dayVol > 0 ? C.textSilver : C.textGhost }}>
                    {dayVol > 0 ? dayVol.toFixed(2) : '—'}
                  </p>

                  <ChevronRight className={`w-5 h-5 ml-auto transition-transform duration-200 ${isOpen ? 'rotate-90' : ''}`}
                    style={{ color: C.textMuted }} />
                </div>
              </button>

              {/* Expanded detail */}
              {isOpen && (
                <div className="px-5 sm:px-6 pb-6" style={{ borderTop: `1px solid ${C.border}` }}>

                  {day.subGroups.map((sub, si) => (
                    <div key={si} className={si > 0 ? 'mt-6 pt-6 border-t' : 'mt-4'}
                      style={si > 0 ? { borderColor: C.border } : {}}>

                      {/* Truck header */}
                      <div className="flex items-center gap-3 mb-3">
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <Truck className="w-4 h-4 flex-shrink-0" style={{ color: C.textMuted }} />
                          <div className="min-w-0">
                            <span className="text-[13px] font-semibold block" style={{ color: C.textPrimary }}>
                              {sub.trucker || 'Unknown Trucker'}
                            </span>
                            {(sub.plateNo || sub.manifestNo) && (
                              <span className="text-[11px] font-mono" style={{ color: C.textSub }}>
                                {sub.plateNo} {sub.truckType && `· ${sub.truckType}`}
                                {sub.manifestNo && ` · MF# ${sub.manifestNo}`}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="text-xs flex-shrink-0" style={{ color: C.textMuted }}>
                          {sub.rows.length} {sub.rows.length !== 1 ? 'items' : 'item'}
                        </span>
                      </div>

                      {/* Detail table */}
                      <div className="overflow-x-auto" style={{ borderTop: `1px solid ${C.border}`, borderBottom: `1px solid ${C.border}` }}>

                        {/* Table header */}
                        <div className="grid px-4 py-3 text-[10px] font-bold uppercase tracking-wider"
                          style={{
                            gridTemplateColumns: gridCols,
                            minWidth: minWidth,
                            background: 'rgba(255,255,255,0.02)',
                            borderBottom: `1px solid ${C.border}`,
                            color: C.textMuted,
                          }}>
                          {colHeaders.map(h => (
                            <span key={h} style={{ color: C.textMuted }}>{h}</span>
                          ))}
                        </div>

                        {/* Data rows */}
                        {sub.rows.map((r, idx) => (
                          <div key={idx}
                            className="grid px-4 py-2.5 transition-all duration-100"
                            style={{
                              gridTemplateColumns: gridCols,
                              minWidth: minWidth,
                              background: idx % 2 === 0 ? C.stripeEven : C.stripeOdd,
                              borderBottom: idx < sub.rows.length - 1 ? `1px solid ${C.border}` : 'none',
                            }}
                            onMouseEnter={e => { e.currentTarget.style.background = C.surfaceHover }}
                            onMouseLeave={e => { e.currentTarget.style.background = idx % 2 === 0 ? C.stripeEven : C.stripeOdd }}
                          >
                            <span className="text-[12px] font-bold font-mono truncate"
                              style={{ color: C.textSilver }}>{r.orderNo.replace(/^0+/, '')}</span>

                            {hasSerials && <>
                              <span className="text-[12px] font-mono truncate"
                                style={{ color: r.matCode ? C.textSilver : C.textGhost }}>
                                {r.matCode || '—'}
                              </span>
                              <span className="text-[12px] truncate pr-2"
                                style={{ color: r.matDesc ? C.textPrimary : C.textGhost }}>
                                {r.matDesc || '—'}
                              </span>
                              <span><CategoryPill category={r.category} /></span>
                              <span className="text-[12px] truncate" style={{ color: C.textSilver }}>
                                {r.soldToName}
                              </span>
                              <div className="flex flex-col min-w-0">
                                <span className="text-[12px] truncate font-medium" style={{ color: C.textSilver }}>
                                  {r.shipToName}
                                </span>
                                <span className="text-[10px] truncate" style={{ color: C.textMuted }}>
                                  {r.shipToAddress}
                                </span>
                              </div>
                            </>}

                            {!hasSerials && <>
                              <span className="text-[12px] truncate" style={{ color: C.textSilver }}>
                                {r.shipToName}
                              </span>
                              <span className="text-[12px] truncate" style={{ color: C.textMuted }}>
                                {r.shipToAddress}
                              </span>
                            </>}

                            <span className="text-[13px] font-bold tabular-nums"
                              style={{ color: C.textPrimary }}>{r.qty}</span>
                            <span className="text-[12px] font-bold tabular-nums"
                              style={{ color: r.dispatchQty < r.qty ? C.warning : C.textSilver }}>
                              {r.dispatchQty}
                            </span>
                            <span className="text-[12px] tabular-nums font-medium"
                              style={{ color: r.totalVolume > 0 ? C.textSilver : C.textGhost }}>
                              {r.totalVolume > 0 ? r.totalVolume.toFixed(3) : '—'}
                            </span>
                          </div>
                        ))}

                        {/* Subtotal row */}
                        <div className="grid px-4 py-3"
                          style={{
                            gridTemplateColumns: gridCols,
                            minWidth: minWidth,
                            background: 'rgba(255,255,255,0.02)',
                            borderTop: `1px solid ${C.border}`,
                          }}>
                          <span className="text-[11px] font-bold uppercase tracking-wider"
                            style={{ color: C.textMuted }}>Subtotal</span>
                          {hasSerials && <span />}
                          {hasSerials && <span />}
                          {hasSerials && <span />}
                          {hasSerials && <span />}
                          {hasSerials && <span />}
                          {!hasSerials && <span />}
                          {!hasSerials && <span />}
                          <span className="text-[13px] font-bold tabular-nums"
                            style={{ color: C.textPrimary }}>{sub.totalQty.toLocaleString()}</span>
                          <span className="text-[12px] font-bold tabular-nums"
                            style={{ color: sub.totalDispatch < sub.totalQty ? C.warning : C.textSilver }}>
                            {sub.totalDispatch.toLocaleString()}
                          </span>
                          <span className="text-[12px] font-bold tabular-nums"
                            style={{ color: sub.totalVol > 0 ? C.textSilver : C.textGhost }}>
                            {sub.totalVol > 0 ? sub.totalVol.toFixed(3) : '—'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}

                  {/* Day summary */}
                  <div className="flex items-center justify-between mt-5 pt-4 px-2"
                    style={{ borderTop: `1px solid ${C.border}` }}>
                    <span className="text-[12px] font-semibold" style={{ color: C.textMuted }}>
                      {uniqueDNs} document{uniqueDNs !== 1 ? 's' : ''}
                    </span>
                    <div className="flex items-center gap-6">
                      <div className="flex flex-col items-end gap-0.5">
                        <span className="text-[11px] uppercase tracking-wider font-bold" style={{ color: C.textMuted }}>Day Qty</span>
                        <span className="text-[16px] font-bold tabular-nums"
                          style={{ color: C.textPrimary }}>{dayQty.toLocaleString()}</span>
                      </div>
                      <div className="flex flex-col items-end gap-0.5">
                        <span className="text-[11px] uppercase tracking-wider font-bold" style={{ color: dayDispatch < dayQty ? C.warning : C.textMuted }}>Day Dispatch</span>
                        <span className="text-[16px] font-bold tabular-nums"
                          style={{ color: dayDispatch < dayQty ? C.warning : C.textPrimary }}>{dayDispatch.toLocaleString()}</span>
                      </div>
                      {dayVol > 0 && (
                        <div className="flex flex-col items-end gap-0.5">
                          <span className="text-[11px] uppercase tracking-wider font-bold" style={{ color: C.textMuted }}>Day CBM</span>
                          <span className="text-[16px] font-bold tabular-nums"
                            style={{ color: C.textPrimary }}>{dayVol.toFixed(2)}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* ══ FOOTER ══════════════════════════════════════════════════════════════ */}
      {dayGroups.length > 0 && !loading && (
        <div className="flex-shrink-0 px-5 sm:px-8 py-3 flex items-center justify-between gap-3 flex-wrap"
          style={{ borderTop: `1px solid ${C.divider}` }}>
          <p className="text-[12px]" style={{ color: C.textMuted }}>
            {monthLabel} · {totalDays} day{totalDays !== 1 ? 's' : ''}
          </p>
          <p className="text-[12px] tabular-nums" style={{ color: C.textSilver }}>
            {totalQty.toLocaleString()} pcs · <span style={{ color: hasShortfall ? C.warning : C.textSilver }}>{totalDispatch.toLocaleString()} dispatched</span>
            {totalVol > 0 && ` · ${totalVol.toFixed(2)} CBM`}
          </p>
        </div>
      )}
    </div>
  )
}