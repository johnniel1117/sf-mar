'use client'

import { useState, useCallback, useRef } from 'react'
import * as XLSX from 'xlsx'
import {
  Home, CheckCircle2, Search, Printer, AlertCircle,
  X, ChevronRight, FileSpreadsheet, Download,
  Hash, Loader2,
} from 'lucide-react'
import Link from 'next/link'
import JsBarcode from 'jsbarcode'
import { useMaterialMappings } from '@/hooks/useMaterialMappings'


const C = {
  bg:           '#11161D',
  surface:      '#171D26',
  surfaceHover: '#222A36',
  border:       '#2A323F',
  borderHover:  '#5E6C7D',
  divider:      '#222A36',

  amber:        '#C1F85C',
  warning:      '#D29922',
  danger:       '#F85149',
  white:        '#FFFFFF',

  textPrimary:  '#DCE3EA',
  textSilver:   '#B0BAC5',
  textSub:      '#8B96A3',
  textMuted:    '#6E7A88',
  textGhost:    '#495360',

  inputBg:      '#11161D',
  inputBorder:  '#2A323F',
  inputText:    '#DCE3EA',
  inputFocus:   '#ffff',

  stripeEven:   '#171D26',
  stripeOdd:    '#11161D',
}
// ── Types ─────────────────────────────────────────────────────────────────────

interface SerialRow {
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
  scanTime:      string
}

interface DNGroup {
  dnNo:         string
  shipToName:   string
  shipToAddress:string
  rows:         SerialRow[]
  savedQuantity?: number
}

const CUSTOM_QTY_MATERIAL = 'TD0042653'

function isBracketMaterial(row: SerialRow): boolean {
  const values = Object.values(row).map(value =>
    String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  )
  return values.some(value => value.startsWith(CUSTOM_QTY_MATERIAL))
    || values.some(value => value.includes('BRACKET') || value.includes('BRKT'))
}

// Shape returned when tracing/looking up a previously saved upload.
// Adjust the optional fields to match whatever your GET endpoint actually returns.
interface TraceRecord {
  fileName?:      string
  dnNo?:          string
  traNo?:         string
  totalQuantity?: number
  totalCbm?:      number
  createdAt?:     string
  data?:          unknown[]
  serialData?:    SerialRow[]
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function normalizeDN(val: unknown): string {
  if (val == null) return ''
  const s = typeof val === 'number' ? String(Math.round(val)) : String(val)
  return s.trim().replace(/\s+/g, '')
}

function parseDNList(raw: string): string[] {
  return raw
    .split(/[\n,;\s]+/)
    .map(s => s.trim().replace(/\s+/g, ''))
    .filter(Boolean)
}

function normalizeLookupDN(value: string): string {
  const trimmed = value.trim()
  return /^\d+$/.test(trimmed) ? trimmed.replace(/^0+(?=\d)/, '') : trimmed
}

// ── Excel parser ──────────────────────────────────────────────────────────────

function parseSerialExcel(wb: XLSX.WorkBook): SerialRow[] {
  const ws   = wb.Sheets[wb.SheetNames[0]]
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: null })
  const hdr  = (rows[0] as unknown[]) || []

  const idx = (terms: string[]) =>
    (hdr as unknown[]).findIndex(h =>
      h && terms.some(t => String(h).toLowerCase().trim().includes(t.toLowerCase()))
    )

  const col = {
    dnNo:          idx(['dn no', 'dn_no', 'dnno', 'order no', 'orderno']),
    orderItem:     idx(['order item', 'orderitem']),
    factoryCode:   idx(['factory code', 'factorycode']),
    location:      idx(['location', 'gi location']),
    binCode:       idx(['gr location', 'bin code', 'bincode']),
    materialCode:  idx(['material code', 'materialcode']),
    materialDesc:  idx(['material desc', 'material description', 'materialdesc']),
    barcode:       idx(['barcode', 'bar code', 'serial']),
    materialType:  idx(['material type', 'materialtype']),
    productStatus: idx(['product status', 'productstatus']),
    shipTo:        idx(['ship to', 'shipto']),
    shipToName:    idx(['ship to name', 'shiptoname', 'ship name']),
    shipToAddress: idx(['ship to address', 'shiptoaddress']),
    soldTo:        idx(['sold to', 'soldto']),
    soldToName:    idx(['sold to name', 'soldtoname']),
    scanBy:        idx(['scan by', 'scanby', 'create by', 'createby']),
    scanTime:      idx(['scan time', 'scantime', 'create date', 'createdate']),
  }

  const result: SerialRow[] = []
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] as unknown[]
    const matCode = String(r[col.materialCode] ?? '').trim()
    const barcode  = col.barcode >= 0 ? String(r[col.barcode] ?? '').trim() : ''
    if (!matCode && !barcode) continue

    const dnRaw = col.dnNo >= 0 ? normalizeDN(r[col.dnNo]) : ''

    result.push({
      dnNo:          dnRaw,
      orderItem:     col.orderItem     >= 0 ? String(r[col.orderItem]     ?? '') : '',
      factoryCode:   col.factoryCode   >= 0 ? String(r[col.factoryCode]   ?? '') : '',
      location:      col.location      >= 0 ? String(r[col.location]      ?? '') : '',
      binCode:       col.binCode       >= 0 ? String(r[col.binCode]       ?? '') : '',
      materialCode:  matCode,
      materialDesc:  col.materialDesc  >= 0 ? String(r[col.materialDesc]  ?? '') : '',
      barcode,
      materialType:  col.materialType  >= 0 ? String(r[col.materialType]  ?? '') : '',
      productStatus: col.productStatus >= 0 ? String(r[col.productStatus] ?? '') : '',
      shipTo:        col.shipTo        >= 0 ? String(r[col.shipTo]        ?? '') : '',
      shipToName:    col.shipToName    >= 0 ? String(r[col.shipToName]    ?? '') : '',
      shipToAddress: col.shipToAddress >= 0 ? String(r[col.shipToAddress] ?? '') : '',
      soldTo:        col.soldTo        >= 0 ? String(r[col.soldTo]        ?? '') : '',
      soldToName:    col.soldToName    >= 0 ? String(r[col.soldToName]    ?? '') : '',
      scanBy:        col.scanBy        >= 0 ? String(r[col.scanBy]        ?? '') : '',
      scanTime:      col.scanTime      >= 0 ? String(r[col.scanTime]      ?? '') : '',
    })
  }
  return result
}

function traceRecordToGroup(record: TraceRecord): DNGroup {
  const rows = Array.isArray(record.serialData) ? record.serialData : []
  const first = rows[0]
  return {
    dnNo:          record.dnNo || record.traNo || record.fileName || '',
    shipToName:    first?.shipToName    || '',
    shipToAddress: first?.shipToAddress || '',
    rows,
  }
}

function groupByDN(rows: SerialRow[]): Record<string, DNGroup> {
  const map: Record<string, DNGroup> = {}
  for (const row of rows) {
    if (!map[row.dnNo]) {
      map[row.dnNo] = {
        dnNo:          row.dnNo,
        shipToName:    row.shipToName,
        shipToAddress: row.shipToAddress,
        rows:          [],
      }
    }
    map[row.dnNo].rows.push(row)
    if (!map[row.dnNo].shipToName && row.shipToName) map[row.dnNo].shipToName = row.shipToName
    if (!map[row.dnNo].shipToAddress && row.shipToAddress) map[row.dnNo].shipToAddress = row.shipToAddress
  }
  return map
}

// ── Saved-record retrieval ─────────────────────────────────────────────────────
//
// Backed by GET /api/save-excel-upload (see route.ts):
//   ?dnNo=XXX               -> single row object
//   ?dnNos=XXX,YYY,ZZZ      -> array of matching rows (unmatched ones are just absent)
//
// Raw Supabase row shape (table `excel_uploads`):
//   { id, file_name, document_number, ship_to_name, total_quantity,
//     total_cbm, material_data, serial_data, shape_names, created_at, updated_at }

const RETRIEVE_ENDPOINT = '/api/save-excel-upload'

function apiRowToDNGroup(row: any): DNGroup {
  // Parse serial_data if it's a JSON string
  let serialData = row?.serial_data
  if (typeof serialData === 'string') {
    try {
      serialData = JSON.parse(serialData)
    } catch {
      serialData = []
    }
  }
  
  const rows: SerialRow[] = Array.isArray(serialData) ? serialData : []
  const first = rows[0]
  
  console.log('apiRowToDNGroup:', { 
    dnNo: row?.document_number,
    rows_found: rows.length,
    shipToName: row?.ship_to_name || first?.shipToName
  })
  
  return {
    dnNo:          row?.document_number || first?.dnNo || '',
    shipToName:    row?.ship_to_name    || first?.shipToName    || '',
    shipToAddress: first?.shipToAddress || '',
    rows,
    savedQuantity: typeof row?.total_quantity === 'number' ? row.total_quantity : undefined,
  }
}

async function fetchSavedDNs(dnNumbers: string[]): Promise<{ matched: DNGroup[]; unmatched: string[] }> {
  // Single DN: use ?dnNo= (returns one object, 404 if not found)
  if (dnNumbers.length === 1) {
    const dn = dnNumbers[0]
    try {
      const res = await fetch(`${RETRIEVE_ENDPOINT}?dnNo=${encodeURIComponent(dn)}`)
      if (res.status === 404) {
        console.warn(`DN not found: ${dn}`)
        return { matched: [], unmatched: [dn] }
      }
      if (!res.ok) {
        const errText = await res.text()
        console.error(`Fetch error for DN ${dn}: ${res.status} - ${errText}`)
        return { matched: [], unmatched: [dn] }
      }
      const row = await res.json()
      console.log(`Retrieved data for DN ${dn}:`, { document_number: row?.document_number, serialDataLen: row?.serial_data?.length })
      const group = apiRowToDNGroup(row)
      return group.rows.length > 0 ? { matched: [group], unmatched: [] } : { matched: [], unmatched: [dn] }
    } catch (err) {
      console.error(`Error fetching DN ${dn}:`, err)
      return { matched: [], unmatched: [dn] }
    }
  }

  // Multiple DNs: use ?dnNos= (single request, returns array of found rows)
  try {
    const res = await fetch(`${RETRIEVE_ENDPOINT}?dnNos=${encodeURIComponent(dnNumbers.join(','))}`)
    if (res.status === 404) {
      console.warn(`No DNs found for: ${dnNumbers.join(', ')}`)
      return { matched: [], unmatched: dnNumbers }
    }
    if (!res.ok) {
      const errText = await res.text()
      console.error(`Fetch error: ${res.status} - ${errText}`)
      return { matched: [], unmatched: dnNumbers }
    }
    const data = await res.json()
    console.log(`Retrieved data for ${dnNumbers.length} DNs:`, Array.isArray(data) ? `${data.length} records` : '1 record')
    const rowsArr: any[] = Array.isArray(data) ? data : [data]
    const groups = rowsArr.map(apiRowToDNGroup).filter(g => g.rows.length > 0)
    const matched: DNGroup[] = []
    const unmatched: string[] = []
    const matchedRecords = new Set<string>()

    for (const dn of dnNumbers) {
      const group = groups.find(g => g.dnNo === dn)
        ?? groups.find(g => normalizeLookupDN(g.dnNo) === normalizeLookupDN(dn))
      if (!group) {
        unmatched.push(dn)
      } else if (!matchedRecords.has(group.dnNo)) {
        matched.push(group)
        matchedRecords.add(group.dnNo)
      }
    }

    return { matched, unmatched }
  } catch (err) {
    console.error(`Error fetching multiple DNs:`, err)
    return { matched: [], unmatched: dnNumbers }
  }
}

// ── PDF — exact same format as handleDownloadIndividualDNPDF ─────────────────

function generateBarcodeSVG(value: string): string {
  const svgElement = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  JsBarcode(svgElement, value, { format: 'CODE128', width: 2, height: 60, displayValue: false })
  return svgElement.outerHTML
}

function formatDateShort(): string {
  return new Date().toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' })
}

function buildDNPageHtml(
  group: DNGroup,
  customQuantity: number | undefined,
  getCategory: (code: string) => string,
  getCBMFromMatcode: (code: string) => number | null,
): string {
  const rows = group.rows.filter(r => r.materialCode && r.barcode)
  const totalQuantity = customQuantity ?? rows.length

  const rowsHtml = rows.map((r, idx) => `
    <tr>
      <td style="text-align:center">${idx + 1}</td>
      <td style="text-align:center">${getCategory(r.materialCode).toUpperCase()}</td>
      <td style="text-align:center">${r.materialDesc || r.materialCode}</td>
      <td style="text-align:center;font-weight:bold">${r.barcode}</td>
      <td style="text-align:center">${getCBMFromMatcode(r.materialCode) != null ? getCBMFromMatcode(r.materialCode) : '—'}</td>
      <td></td>
    </tr>`).join('')

  return `
    <div class="header-section">
      <div>
        <img src="/sf.png" alt="SF Express Logo" style="height:60px;width:auto"/>
        <div style="font-size:9px;line-height:1.4;margin-top:5px"><strong>SF Express Warehouse</strong><br/>TINGUB, MANDAUE, CEBU</div>
      </div>
      <div style="text-align:right">
        <div class="dealer-copy">DEALER'S COPY</div>
        <div style="margin-top:8px">${generateBarcodeSVG(group.dnNo)}</div>
      </div>
    </div>
    <div class="document-header">
      <div class="doc-number">ORDER NO : ${group.dnNo}</div>
    </div>
    <div class="info-row"><div class="info-label">Client</div><div>HAIER PHILIPPINES INC.</div></div>
    <div class="info-row"><div class="info-label">Date</div><div>${formatDateShort()}</div></div>
    <div class="info-row"><div class="info-label">Customer</div><div>${group.shipToName || 'N/A'}</div></div>
    <div class="info-row"><div class="info-label">Address</div><div>${group.shipToAddress || ''}</div></div>
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:35px">NO.</th>
          <th style="width:110px">CATEGORY</th>
          <th style="width:240px">MATERIAL DESCRIPTION</th>
          <th style="width:180px">SERIAL NUMBER</th>
          <th style="width:60px">CBM</th>
          <th style="width:80px">REMARKS</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="footer-info" style="display:flex;gap:24px;">
      <div><strong>TOTAL QTY: ${totalQuantity}</strong></div>
      <div><strong>TOTAL CBM: ${rows.reduce((s, r) => { const c = getCBMFromMatcode(r.materialCode); return c != null ? s + c : s }, 0).toFixed(2)}</strong></div>
    </div>`
}

const PDF_STYLES = `
  @page{size:portrait;margin:10mm}
  *{margin:0;padding:0;box-sizing:border-box}
  body{font-family:Arial,sans-serif;color:#000;background:#fff;padding:15px;font-size:11px}
  .header-section{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:15px;padding-bottom:10px;border-bottom:2px solid #000}
  .dealer-copy{font-size:18px;font-weight:bold;letter-spacing:1px;color:#FF2C2C}
  .document-header{text-align:center;margin:15px 0}
  .doc-number{font-size:20px;font-weight:bold}
  .info-row{display:flex;gap:8px;margin-bottom:4px;font-size:10px}
  .info-label{font-weight:bold;width:80px}
  .data-table{width:100%;border-collapse:collapse;margin:15px 0;border:2px }
  .data-table th{border:1px solid #000;padding:8px 6px;font-weight:bold;font-size:10px;text-align:center;}
  .data-table td{border:1px solid #000;padding:6px;font-size:10px}
  .footer-info{margin:10px 0;font-size:11px}
  .separator{text-align:center;margin:15px 0;font-size:10px}
  @media print{body{margin:0;padding:10px;-webkit-print-color-adjust:exact;print-color-adjust:exact}@page{size:portrait;margin:10mm}}
`

function printSerialLists(
  groups: DNGroup[],
  customQuantities: Record<string, number>,
  getCategory: (code: string) => string,
  getCBMFromMatcode: (code: string) => number | null,
): void {
  const win = window.open('', '', 'width=1200,height=800')
  if (!win) return
  const pages = groups.map((g, i) => {
    const isLast = i === groups.length - 1
    return `<div style="${isLast ? '' : 'page-break-after:always'}">${buildDNPageHtml(g, customQuantities[g.dnNo], getCategory, getCBMFromMatcode)}</div>`
  }).join('\n')
  win.document.write(`<!DOCTYPE html><html><head><title>Serial Lists</title><style>${PDF_STYLES}</style></head><body>${pages}</body></html>`)
  win.document.close()
  setTimeout(() => win.print(), 400)
}

// ── Excel export ──────────────────────────────────────────────────────────────

function exportExcel(groups: DNGroup[]): void {
  const allRows = groups.flatMap(g =>
    g.rows.filter(r => r.barcode || r.materialCode).map(r => ({
      'DN No':            r.dnNo,
      'Location':         r.location,
      'Bin Code':         r.binCode,
      'Material Code':    r.materialCode,
      'Material Desc':    r.materialDesc,
      'Barcode':          r.barcode,
      'Ship To Name':     r.shipToName,
      'Ship To Address':  r.shipToAddress,
    }))
  )
  const ws = XLSX.utils.json_to_sheet(allRows)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Serial List')
  XLSX.writeFile(wb, 'Filtered_Serial_List.xlsx')
}

// ── Drop Zone ─────────────────────────────────────────────────────────────────

interface DropZoneProps {
  onFile: (file: File) => void
  loaded: boolean
  fileName: string | null
}

function DropZone({ onFile, loaded, fileName }: DropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault(); setDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) onFile(file)
  }, [onFile])

  return (
    <div
      role="button"
      tabIndex={0}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          inputRef.current?.click()
        }
      }}
      onDragOver={e => { e.preventDefault(); setDragging(true) }}
      onDragLeave={e => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false)
      }}
      onDrop={handleDrop}
      onClick={() => inputRef.current?.click()}
      className="relative cursor-pointer overflow-hidden rounded-xl outline-none transition-all duration-300 focus-visible:ring-2 focus-visible:ring-[#9d7bf8]/60"
      style={{
        border: `1px dashed ${loaded ? C.amber : dragging ? C.inputFocus : C.border}`,
        background: dragging
          ? 'linear-gradient(135deg, rgba(157,123,248,0.12), rgba(96,165,250,0.08))'
          : loaded
            ? 'linear-gradient(135deg, rgba(193,248,92,0.07), rgba(255,255,255,0.025))'
            : 'rgba(255,255,255,0.025)',
        padding: '18px',
        boxShadow: dragging ? '0 0 0 4px rgba(157,123,248,0.08), inset 0 0 32px rgba(157,123,248,0.05)' : 'none',
      }}
    >
      <input ref={inputRef} type="file" accept=".xlsx,.xls" style={{ display: 'none' }}
        onChange={e => { if (e.target.files?.[0]) onFile(e.target.files[0]) }} />

      <div className="flex items-center gap-4 sm:gap-5">
        <div
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 sm:h-14 sm:w-14"
          style={{
            background: loaded ? 'rgba(193,248,92,0.12)' : dragging ? 'rgba(157,123,248,0.14)' : 'rgba(255,255,255,0.045)',
            border: `1px solid ${loaded ? 'rgba(193,248,92,0.28)' : dragging ? 'rgba(157,123,248,0.35)' : C.border}`,
            transform: dragging ? 'scale(1.05)' : 'scale(1)',
          }}
        >
          {loaded
            ? <CheckCircle2 className="h-5 w-5 sm:h-6 sm:w-6" style={{ color: C.amber }} />
            : <FileSpreadsheet className="h-5 w-5 sm:h-6 sm:w-6" style={{ color: dragging ? '#9d7bf8' : C.textSub }} />}
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold leading-snug" style={{ color: loaded ? C.textPrimary : C.white }}>
            {dragging ? 'Drop serial workbook here' : loaded ? fileName : 'Upload serial workbook'}
          </p>
          <p className="mt-1 text-[11px] leading-relaxed" style={{ color: C.textMuted }}>
            {loaded ? 'Workbook loaded · Click or drop to replace' : 'Drag and drop an Excel file, or browse from your device'}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span
              className="rounded-full px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.16em]"
              style={{
                background: loaded ? 'rgba(193,248,92,0.12)' : 'rgba(255,255,255,0.055)',
                border: `1px solid ${loaded ? 'rgba(193,248,92,0.24)' : C.border}`,
                color: loaded ? C.amber : C.textSilver,
              }}
            >
              {loaded ? 'Ready' : 'Browse file'}
            </span>
            <span className="text-[9px] font-mono uppercase" style={{ color: C.textGhost }}>.xlsx · .xls</span>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Main Component ────────────────────────────────────────────────────────────

export function SerialListPrinter({ embedded = false }: { embedded?: boolean } = {}) {
  const { getCategory, getCBM: getCBMFromMatcode } = useMaterialMappings()
  const [allRows,      setAllRows]      = useState<SerialRow[]>([])
  const [dnMap,        setDnMap]        = useState<Record<string, DNGroup>>({})
  const [fileName,     setFileName]     = useState<string | null>(null)
  const [dnInput,      setDnInput]      = useState('')
  const [matchedDNs,   setMatchedDNs]   = useState<DNGroup[]>([])
  const [unmatchedDNs, setUnmatchedDNs] = useState<string[]>([])
  const [customQuantities, setCustomQuantities] = useState<Record<string, number>>({})
  const [bracketGroupsPending, setBracketGroupsPending] = useState<DNGroup[]>([])
  const [showBracketConfirmation, setShowBracketConfirmation] = useState(false)
  const [processed,    setProcessed]    = useState(false)
  const [expandedDN,   setExpandedDN]   = useState<string | null>(null)
  const [search,       setSearch]       = useState('')
  const [isHeaderCompact, setIsHeaderCompact] = useState(false)

  // Retrieve-from-saved-records state
  const [retrieveInput,  setRetrieveInput]  = useState('')
  const [isRetrieving,   setIsRetrieving]   = useState(false)

  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error'; show: boolean }>({
    message: '', type: 'success', show: false,
  })

  // Trace/lookup: retrieve a DN that was already uploaded & saved earlier, no re-upload needed
  const [traceDn,      setTraceDn]      = useState('')
  const [traceResult,  setTraceResult]  = useState<TraceRecord | null>(null)
  const [traceLoading, setTraceLoading] = useState(false)
  const [traceError,   setTraceError]   = useState<string | null>(null)

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type, show: true })
    setTimeout(() => setToast(p => ({ ...p, show: false })), 3500)
  }

  const handleFile = async (file: File) => {
    try {
      const ab = await file.arrayBuffer()
      const wb = XLSX.read(ab)
      const rows = parseSerialExcel(wb)
      const grouped = groupByDN(rows)
      setAllRows(rows)
      setDnMap(grouped)
      setFileName(file.name)
      setProcessed(false)
      showToast(`Loaded ${rows.length} rows · ${Object.keys(grouped).length} DNs`, 'success')
    } catch {
      showToast('Error reading file. Check format.', 'error')
    }
  }

  const saveToSupabase = async (groups: DNGroup[]) => {
    for (const group of groups) {
      try {
        const rows = group.rows.filter(r => r.materialCode && r.barcode)
        const customQuantity = customQuantities[group.dnNo]
        const totalQuantity = customQuantity ?? rows.length

        // Build materialData summary per DN (grouped by materialCode)
        const matMap = new Map<string, { materialCode: string; materialDescription: string; qty: number; cbm: number | null }>()
        for (const r of rows) {
          const key = r.materialCode
          if (matMap.has(key)) matMap.get(key)!.qty += 1
          else matMap.set(key, { materialCode: r.materialCode, materialDescription: r.materialDesc, qty: 1, cbm: getCBMFromMatcode(r.materialCode) })
        }

        if (customQuantity != null) {
          const customMaterialCode = rows.find(isBracketMaterial)?.materialCode
          const customMaterial = customMaterialCode ? matMap.get(customMaterialCode) : undefined
          if (customMaterial) customMaterial.qty = customQuantity
        }

        const isDN = group.dnNo.startsWith('DN') || group.dnNo.includes('-DN-')
        const totalCbm = rows.reduce((s, r) => { const c = getCBMFromMatcode(r.materialCode); return c != null ? s + c : s }, 0)
        const payload = {
          fileName:      group.dnNo,
          dnNo:          isDN ? group.dnNo : undefined,
          traNo:         !isDN ? group.dnNo : undefined,
          totalQuantity,
          totalCbm:      +totalCbm.toFixed(2),
          data:          Array.from(matMap.values()),
          serialData:    rows,
        }

        const response = await fetch('/api/save-excel-upload', {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify(payload),
        })

        if (!response.ok) {
          const error = await response.json()
          showToast(`Failed to save ${group.dnNo}: ${error.error}`, 'error')
        } else {
          showToast(`Saved ${group.dnNo} (Qty: ${totalQuantity} · CBM: ${totalCbm.toFixed(2)})`, 'success')
        }
      } catch (err) {
        showToast(`Error saving ${group.dnNo}: ${err instanceof Error ? err.message : 'Unknown'}`, 'error')
      }
    }
  }

  const handleTrace = async () => {
    const dn = traceDn.trim()
    if (!dn) return
    setTraceLoading(true)
    setTraceError(null)
    setTraceResult(null)
    try {
      // NOTE: adjust the URL/param name to match your actual lookup endpoint
      const res = await fetch(`/api/save-excel-upload?dnNo=${encodeURIComponent(dn)}`)
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || `No saved record found for "${dn}"`)
      }
      const data: TraceRecord = await res.json()
      setTraceResult(data)
    } catch (err) {
      setTraceError(err instanceof Error ? err.message : 'Failed to retrieve record')
    } finally {
      setTraceLoading(false)
    }
  }

  const handleMatch = () => {
    const requested = parseDNList(dnInput)
    if (!requested.length) { showToast('Enter at least one DN number', 'error'); return }

    const matched: DNGroup[] = []
    const unmatched: string[] = []

    for (const dn of requested) {
      // Try direct match first, then try stripping leading zeros both ways
      const group = dnMap[dn]
        ?? dnMap[dn.replace(/^0+/, '')]
        ?? Object.values(dnMap).find(g => g.dnNo.replace(/^0+/, '') === dn.replace(/^0+/, ''))
      if (group) matched.push(group)
      else unmatched.push(dn)
    }

    setMatchedDNs(matched)
    setUnmatchedDNs(unmatched)
    setCustomQuantities(Object.fromEntries(
      matched
        .filter(group => group.rows.some(isBracketMaterial))
        .map(group => [group.dnNo, group.rows.filter(row => row.barcode || row.materialCode).length])
    ))
    const bracketGroups = matched.filter(group => group.rows.some(isBracketMaterial))
    const regularGroups = matched.filter(group => !group.rows.some(isBracketMaterial))
    setBracketGroupsPending(bracketGroups)
    setShowBracketConfirmation(bracketGroups.length > 0)
    setProcessed(true)
    showToast(`${matched.length} matched · ${unmatched.length} not found`, matched.length ? 'success' : 'error')
    if (regularGroups.length > 0) saveToSupabase(regularGroups)
  }

  // Retrieve previously saved DN(s) straight from the backend — no Excel upload needed.
  const handleRetrieveSaved = async () => {
    const requested = parseDNList(retrieveInput)
    if (!requested.length) { showToast('Enter at least one DN number to retrieve', 'error'); return }

    setIsRetrieving(true)
    try {
      const { matched, unmatched } = await fetchSavedDNs(requested)
      setMatchedDNs(matched)
      setUnmatchedDNs(unmatched)
      setCustomQuantities(Object.fromEntries(
        matched
          .filter(group => group.rows.some(isBracketMaterial))
          .map(group => [
            group.dnNo,
            group.savedQuantity ?? group.rows.filter(row => row.barcode || row.materialCode).length,
          ])
      ))
      setProcessed(true)
      showToast(`${matched.length} retrieved · ${unmatched.length} not found`, matched.length ? 'success' : 'error')
    } catch {
      showToast('Error retrieving saved records', 'error')
    } finally {
      setIsRetrieving(false)
    }
  }

  const canMatch = !!fileName && !!dnInput.trim()
  const canRetrieve = !!retrieveInput.trim() && !isRetrieving

  const filtered = matchedDNs.filter(g =>
    !search ||
    g.dnNo.toLowerCase().includes(search.toLowerCase()) ||
    g.shipToName.toLowerCase().includes(search.toLowerCase())
  )

  const totalQty = matchedDNs.reduce((s, g) => s + (customQuantities[g.dnNo] ?? g.rows.filter(r => r.barcode || r.materialCode).length), 0)

  const availableDNs = Object.keys(dnMap)

  return (
    <div className={embedded ? "h-full min-h-0 overflow-hidden" : "h-screen flex flex-col overflow-hidden"} style={{ backgroundColor: C.bg }}>

      {/* ── Nav ── */}
      {!embedded && (
        <nav className="relative flex-shrink-0 h-16 z-[60] flex items-center px-4 sm:px-6 gap-3 sm:gap-4"
          style={{ background: C.bg, borderBottom: `1px solid ${C.divider}` }}>
          <Link href="/" className="p-2 rounded-full transition-colors flex-shrink-0 hover:bg-[#21262D]" style={{ color: C.textSub }} title="Home">
            <Home className="w-4 h-4" />
          </Link>
          <div className="w-px h-4 flex-shrink-0 hidden sm:block" style={{ backgroundColor: C.divider }} />
          <div className="flex items-center gap-3 flex-shrink-0">
            <img src="/sf-light.png" alt="SF Express" className="h-5 w-auto" />
            <div className="w-px h-4 hidden sm:block" style={{ backgroundColor: C.divider }} />
            <p className="text-xs font-semibold hidden sm:block" style={{ color: C.textSub }}>
              Serial List Printer
            </p>
          </div>
          <div className="flex-1" />
        </nav>
      )}

      <div className={embedded ? "h-full min-h-0" : "flex-1 min-h-0 p-4 sm:p-6"}>
        <div className="border rounded-2xl overflow-hidden flex flex-col h-full" style={{
          background: 'radial-gradient(90% 55% at 0% 0%, rgba(157,123,248,0.16), transparent 70%), radial-gradient(70% 45% at 100% 0%, rgba(96,165,250,0.12), transparent 70%), ' + C.bg,
          borderColor: C.divider,
        }}>
          <div
            className="flex-1 min-h-0 overflow-y-auto"
            onScroll={event => {
              const container = event.currentTarget
              if (container.scrollHeight <= container.clientHeight + 1) {
                setIsHeaderCompact(false)
                return
              }
              setIsHeaderCompact(compact => compact ? container.scrollTop > 1 : container.scrollTop > 80)
            }}
          >

            {/* Header */}
            <div
              className={`sticky top-0 z-40 transition-[padding] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                isHeaderCompact ? 'px-4 sm:px-6 py-2' : 'px-5 sm:px-8 py-4'
              }`}
              style={{
                background: 'transparent',
                borderBottom: `1px solid ${C.divider}`,
              }}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h2 className={`font-bold tracking-tight transition-[font-size,line-height] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                    isHeaderCompact ? 'text-lg sm:text-xl' : 'text-2xl sm:text-3xl'
                  }`} style={{ color: C.amber, fontFamily: 'var(--font-bricolage)' }}>
                    Generate Serial Lists
                  </h2>
                  {processed && (
                    <p className={`text-xs mt-1 transition-opacity duration-150 ${isHeaderCompact ? 'opacity-0' : 'opacity-100'}`} style={{ color: C.textMuted }}>
                      {matchedDNs.length} matched · {totalQty} total qty{unmatchedDNs.length > 0 ? ` · ${unmatchedDNs.length} not found` : ''}
                    </p>
                  )}
                </div>
                <div className="flex gap-2 flex-shrink-0 w-full sm:w-auto">
                  {processed && matchedDNs.length > 0 && (
                    <>
                      <button
                        onClick={() => exportExcel(matchedDNs)}
                        className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 font-bold uppercase tracking-widest transition-colors hover:bg-gray-100 ${
                          isHeaderCompact ? 'px-3 py-1.5 text-[9px]' : 'px-4 py-2 text-[11px]'
                        }`}
                        style={{ border: `1px solid ${C.white}`, background: C.white, color: C.bg }}
                      >
                        <Download className="w-3.5 h-3.5" />
                        Excel
                      </button>
                      <button
                        onClick={() => printSerialLists(matchedDNs, customQuantities, getCategory, getCBMFromMatcode)}
                        className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 font-bold uppercase tracking-widest transition-opacity hover:opacity-80 ${
                          isHeaderCompact ? 'px-3 py-1.5 text-[9px]' : 'px-4 py-2 text-[11px]'
                        }`}
                        style={{ background: C.amber, color: C.bg }}
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Print All
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="p-5 sm:p-8 space-y-6">

              {/* Retrieve Saved Records */}
              <div>
                <p className="text-sm font-semibold" style={{ color: C.textPrimary }}>
                  Retrieve saved records
                </p>
                <div className="flex flex-col sm:flex-row gap-2 mt-3">
                  <div className="relative flex-1">
                    <Hash className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: C.textGhost }} />
                    <input
                      value={retrieveInput}
                      onChange={e => setRetrieveInput(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter' && canRetrieve) handleRetrieveSaved() }}
                      placeholder="One DN, or multiple separated by space, comma, newline, or semicolon"
                      className="w-full h-10 pl-10 pr-8 text-[13px] outline-none transition-all font-mono"
                      style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.textPrimary }}
                      onFocus={e => (e.currentTarget.style.borderColor = C.inputFocus)}
                      onBlur={e  => (e.currentTarget.style.borderColor = C.border)}
                    />
                    {retrieveInput && (
                      <button onClick={() => setRetrieveInput('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 transition-colors" style={{ color: C.textGhost }}
                        onMouseEnter={e => (e.currentTarget.style.color = C.textPrimary)}
                        onMouseLeave={e => (e.currentTarget.style.color = C.textGhost)}>
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <button
                    onClick={handleRetrieveSaved}
                    disabled={!canRetrieve}
                    className="inline-flex items-center justify-center gap-2 px-5 h-10 font-semibold text-sm transition-opacity flex-shrink-0 hover:opacity-80 disabled:opacity-30 disabled:cursor-not-allowed"
                    style={{ background: C.amber, color: C.bg }}
                  >
                    {isRetrieving
                      ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      : <Search className="w-3.5 h-3.5" />}
                    {isRetrieving ? 'Searching…' : 'Retrieve'}
                  </button>
                </div>
              </div>

              {/* Step 1: Upload */}
              <div className="space-y-3 border-t pt-5" style={{ borderColor: C.divider }}>
                <p className="text-sm font-semibold" style={{ color: C.textPrimary }}>Upload Excel file</p>
                <DropZone onFile={handleFile} loaded={!!fileName} fileName={fileName} />
                {fileName && (
                  <div className="text-xs" style={{ color: C.textMuted }}>
                    {availableDNs.length} DNs · {allRows.length} rows
                  </div>
                )}
              </div>

              {/* Step 2: DN Input */}
              <div className="space-y-3" style={{ borderTop: `1px solid ${C.border}`, paddingTop: '24px' }}>
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold" style={{ color: C.textPrimary }}>Enter DN numbers</p>
                  <span className="text-[10px]" style={{ color: C.textGhost }}>
                    Separate by newline, comma, or semicolon
                  </span>
                </div>
                <div className="relative">
                  <Hash className="absolute left-3.5 top-3.5 w-4 h-4" style={{ color: C.textGhost }} />
                  <textarea
                    value={dnInput}
                    onChange={e => setDnInput(e.target.value)}
                    placeholder={"Enter DN numbers, one per line:\n\n0004500001\n0004500002\n0004500003"}
                    rows={6}
                    className="w-full pl-10 pr-4 py-3 text-[13px] outline-none resize-none transition-all font-mono"
                    style={{
                      background:   C.surface,
                      border:       `1px solid ${C.border}`,
                      color:        C.textPrimary,
                      lineHeight:   '1.7',
                    }}
                    onFocus={e => (e.currentTarget.style.borderColor = C.inputFocus)}
                    onBlur={e  => (e.currentTarget.style.borderColor = C.border)}
                  />
                  {dnInput && (
                    <button onClick={() => { setDnInput(''); setProcessed(false) }}
                      className="absolute right-3 top-3 p-1 transition-colors" style={{ color: C.textGhost }}
                      onMouseEnter={e => (e.currentTarget.style.color = C.textPrimary)}
                      onMouseLeave={e => (e.currentTarget.style.color = C.textGhost)}>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {dnInput.trim() && (
                  <div className="text-xs" style={{ color: C.textMuted }}>
                    {parseDNList(dnInput).length} DN numbers entered
                  </div>
                )}
              </div>

              {/* Match button */}
              <div className="flex justify-end pt-4"
                style={{ borderTop: `1px solid ${C.border}` }}>
                <button onClick={handleMatch} disabled={!canMatch}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 font-semibold text-sm transition-opacity flex-shrink-0 hover:opacity-80 disabled:opacity-30 disabled:cursor-not-allowed"
                  style={{ background: C.amber, color: C.bg }}>
                  <Search className="w-3.5 h-3.5" />
                  Match DNs
                </button>
              </div>
              {/* Results */}
              {processed && (
                <div
                  className="space-y-4"
                  style={{ borderTop: `1px solid ${C.border}`, paddingTop: '24px' }}
                >
                    <div className="sticky top-0 z-30" style={{ background: C.bg }}>
                      <div className="flex items-center py-2">
                        <div className="relative flex-1">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none" style={{ color: C.textSilver }} />
                          <input value={search} onChange={e => setSearch(e.target.value)}
                            placeholder="Search DN, Ship To…"
                            className="w-full h-9 pl-9 pr-8 bg-transparent text-[13px] focus:outline-none transition-colors"
                            style={{ border: `1px solid ${C.border}`, color: C.inputText }}
                            onFocus={e => (e.currentTarget.style.borderColor = C.inputFocus)}
                            onBlur={e  => (e.currentTarget.style.borderColor = C.border)} />
                          {search && (
                            <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 transition-colors" style={{ color: C.textSilver }}>
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      {filtered.length > 0 && (
                        <div className="flex items-center gap-3 sm:gap-5 px-4 py-3 text-[10px] font-bold uppercase tracking-widest"
                          style={{ borderBottom: `1px solid ${C.divider}`, color: C.textSilver }}>
                          <span className="flex-1">Ship To</span>
                          <span className="hidden sm:block w-36 flex-shrink-0">DN No.</span>
                          <span className="w-12 text-center flex-shrink-0">Rows</span>
                          <span className="w-16 flex-shrink-0" />
                        </div>
                      )}
                    </div>

                  {/* DN rows */}
                  <div>
                    {filtered.length === 0 && (
                      <div className="flex flex-col items-center justify-center py-20 gap-4">
                        <Search className="w-8 h-8" style={{ color: C.textMuted }} />
                        <div className="text-center">
                          <p className="text-base font-semibold" style={{ color: C.textSilver }}>No results found</p>
                          <p className="text-[12px] mt-1" style={{ color: C.textGhost }}>Try adjusting your search</p>
                        </div>
                      </div>
                    )}

                    {filtered.map(group => {
                      const rows = group.rows.filter(r => r.barcode || r.materialCode)
                      const isExpanded = expandedDN === group.dnNo

                      return (
                        <div key={group.dnNo} className="group border-b transition-colors duration-150"
                          style={{ borderColor: C.divider, background: isExpanded ? C.surfaceHover : 'transparent' }}
                          onMouseEnter={e => { if (!isExpanded) e.currentTarget.style.background = C.surfaceHover }}
                          onMouseLeave={e => { if (!isExpanded) e.currentTarget.style.background = 'transparent' }}>

                          {/* Row */}
                          <div className="flex items-center gap-3 sm:gap-5 px-4 py-5 cursor-pointer select-none"
                            onClick={() => setExpandedDN(isExpanded ? null : group.dnNo)}>
                            <div className="flex-1 min-w-0">
                              <p className="text-[15px] font-semibold truncate leading-snug transition-colors" style={{ color: C.textPrimary }}>
                                {group.shipToName || '—'}
                              </p>
                              <p className="text-[12px] mt-0.5 sm:hidden" style={{ color: C.textSilver }}>{group.dnNo}</p>
                            </div>
                            <span className="hidden sm:block text-[11px] font-bold tabular-nums w-36 flex-shrink-0 font-mono" style={{ color: C.textSilver }}>{group.dnNo}</span>
                            <span className="w-12 text-center text-2xl font-bold transition-colors tabular-nums flex-shrink-0" style={{ color: C.textPrimary }}>{rows.length}</span>
                            {rows.some(isBracketMaterial) && (
                              <label className="flex items-center gap-2 flex-shrink-0" title="Bracket detected: enter the actual quantity represented by the serial number">
                                <span className="text-[9px] uppercase tracking-widest font-bold" style={{ color: C.amber }}>Bracket detected</span>
                                <span className="text-[9px] uppercase tracking-widest" style={{ color: C.textMuted }}>Qty</span>
                                <input
                                  type="number"
                                  min={0}
                                  value={customQuantities[group.dnNo] ?? group.savedQuantity ?? rows.length}
                                  onChange={e => setCustomQuantities(previous => ({
                                    ...previous,
                                    [group.dnNo]: Math.max(0, Number(e.target.value) || 0),
                                  }))}
                                  onClick={e => e.stopPropagation()}
                                  className="w-16 px-1.5 py-1 text-xs text-right tabular-nums outline-none"
                                  style={{ background: C.bg, border: `1px solid ${C.amber}`, color: C.amber }}
                                  aria-label={`Total quantity for ${group.dnNo}`}
                                />
                              </label>
                            )}
                            <div className="flex items-center gap-2 w-16 flex-shrink-0 justify-end">
                              <button
                                onClick={e => { e.stopPropagation(); printSerialLists([group], customQuantities, getCategory, getCBMFromMatcode) }}
                                className="p-1.5 transition-colors"
                                style={{ color: C.textGhost, border: `1px solid ${C.border}` }}
                                onMouseEnter={e => { e.currentTarget.style.borderColor = C.amber; e.currentTarget.style.color = C.amber }}
                                onMouseLeave={e => { e.currentTarget.style.borderColor = C.border; e.currentTarget.style.color = C.textGhost }}
                                title="Print this DN">
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              <ChevronRight className={`w-4 h-4 flex-shrink-0 transition-transform duration-200 ${isExpanded ? 'rotate-90' : ''}`}
                                style={{ color: isExpanded ? C.amber : C.textGhost }} />
                            </div>
                          </div>

                          {/* Expanded */}
                          {isExpanded && (
                            <div className="px-4 pb-6 sm:px-8" style={{ borderTop: `1px solid ${C.divider}` }}>
                              {group.shipToAddress && (
                                <p className="text-[11px] mt-4 mb-3" style={{ color: C.textMuted }}>{group.shipToAddress}</p>
                              )}
                              <div className="mt-4 mb-5 overflow-hidden" style={{ border: `1px solid ${C.divider}` }}>
                                <div className="grid px-3 py-3" style={{ gridTemplateColumns: '40px 1fr 1fr 140px 80px', background: '#1C2128', borderBottom: `1px solid ${C.divider}` }}>
                                  {['#', 'Material Code', 'Description', 'Barcode / Serial', 'Location'].map(h => (
                                    <span key={h} className="text-[10px] uppercase tracking-widest font-bold" style={{ color: C.textSilver }}>{h}</span>
                                  ))}
                                </div>
                                {rows.map((r, i) => (
                                  <div key={i} className="grid px-3 py-3 transition-colors"
                                    style={{ gridTemplateColumns: '40px 1fr 1fr 140px 80px', background: i % 2 === 0 ? C.stripeEven : C.stripeOdd, borderBottom: i < rows.length - 1 ? `1px solid ${C.divider}` : 'none' }}
                                    onMouseEnter={e => { e.currentTarget.style.background = C.surfaceHover }}
                                    onMouseLeave={e => { e.currentTarget.style.background = i % 2 === 0 ? C.stripeEven : C.stripeOdd }}>
                                    <span className="text-[11px]" style={{ color: C.textGhost }}>{i + 1}</span>
                                    <span className="text-[11px] font-mono" style={{ color: C.textMuted }}>{r.materialCode}</span>
                                    <span className="text-[13px] truncate" style={{ color: C.textPrimary }}>{r.materialDesc || '—'}</span>
                                    <span className="text-[11px] font-mono font-bold" style={{ color: C.amber }}>{r.barcode || '—'}</span>
                                    <span className="text-[11px]" style={{ color: C.textSub }}>{r.location || r.binCode || '—'}</span>
                                  </div>
                                ))}
                              </div>
                              <div className="flex items-center gap-3 pt-2">
                                <button onClick={() => printSerialLists([group], customQuantities, getCategory, getCBMFromMatcode)}
                                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold transition-opacity hover:opacity-80"
                                  style={{ background: C.amber, color: C.bg }}>
                                  <Printer className="w-3.5 h-3.5" /> Print This DN
                                </button>
                                <button onClick={() => exportExcel([group])}
                                  className="inline-flex items-center gap-1.5 px-4 py-2 border text-xs font-semibold transition-colors hover:bg-gray-100"
                                  style={{ border: `1px solid ${C.white}`, background: C.white, color: C.bg }}>
                                  <Download className="w-3.5 h-3.5" /> Export Excel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>

                  {/* Summary footer */}
                  {filtered.length > 1 && (
                    <div className="flex items-center gap-5 py-4 px-4" style={{ borderTop: `1px solid ${C.border}`, background: C.surface }}>
                      <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: C.textGhost }}>Grand Total</span>
                      <span className="text-[10px]" style={{ color: C.textGhost }}>·</span>
                      <span className="text-[11px] font-bold tabular-nums" style={{ color: C.textPrimary }}>
                        {filtered.reduce((s, g) => s + g.rows.filter(r => r.barcode || r.materialCode).length, 0)} rows
                      </span>
                      <span className="text-[10px]" style={{ color: C.textGhost }}>·</span>
                      <span className="text-[11px] tabular-nums" style={{ color: C.textSub }}>
                        {filtered.length} DN{filtered.length !== 1 ? 's' : ''}
                      </span>
                    </div>
                  )}

                  {/* Unmatched */}
                  {unmatchedDNs.length > 0 && (
                    <div className="p-4 sm:p-5" style={{ background: `${C.warning}08`, border: `1px solid ${C.warning}26` }}>
                      <div className="flex items-center gap-2 mb-3">
                        <AlertCircle className="w-4 h-4 flex-shrink-0" style={{ color: C.amber }} />
                        <p className="text-[11px] font-bold uppercase tracking-widest" style={{ color: C.amber }}>
                          Not Found ({unmatchedDNs.length})
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {unmatchedDNs.map(dn => (
                          <span key={dn} className="px-3 py-1 text-[12px] font-mono"
                            style={{ background: `${C.warning}0f`, border: `1px solid ${C.warning}26`, color: C.textSub }}>
                            {dn}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {showBracketConfirmation && bracketGroupsPending.length > 0 && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)' }}
          role="dialog" aria-modal="true" aria-labelledby="bracket-confirmation-title">
          <div className="w-full max-w-lg overflow-hidden"
            style={{ background: C.surface, border: `1px solid ${C.border}`, boxShadow: '0 24px 70px rgba(0,0,0,0.65)' }}>
            <div className="px-6 py-5 sm:px-7" style={{ borderBottom: `1px solid ${C.divider}` }}>
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center" style={{ background: `${C.amber}14`, border: `1px solid ${C.amber}45` }}>
                  <AlertCircle className="w-4 h-4" style={{ color: C.amber }} />
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.22em] font-bold" style={{ color: C.textMuted }}>Quantity review</p>
                  <h2 id="bracket-confirmation-title" className="mt-1 text-base font-bold" style={{ color: C.textPrimary }}>
                    Bracket orders need a final quantity
                  </h2>
                  <p className="text-xs mt-2 leading-relaxed" style={{ color: C.textSub }}>
                    The serial list shows the bracket record, but the quantity below is the actual number of units to upload.
                  </p>
                </div>
              </div>
            </div>

            <div className="px-6 py-5 sm:px-7">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] uppercase tracking-[0.2em] font-bold" style={{ color: C.textMuted }}>Orders to upload</span>
                <span className="text-xs font-bold tabular-nums" style={{ color: C.amber }}>{bracketGroupsPending.length}</span>
              </div>
              <div className="space-y-2">
                {bracketGroupsPending.map(group => (
                  <div key={group.dnNo} className="flex items-center justify-between gap-4 px-3 py-3" style={{ background: C.bg, border: `1px solid ${C.border}` }}>
                    <div className="min-w-0">
                      <p className="text-xs font-mono font-bold truncate" style={{ color: C.textPrimary }}>{group.dnNo}</p>
                      <p className="text-[10px] mt-1" style={{ color: C.textMuted }}>{group.rows.filter(row => row.barcode || row.materialCode).length} serial rows detected</p>
                    </div>
                    <label className="flex items-center gap-2 flex-shrink-0">
                      <span className="text-[10px] uppercase tracking-widest font-bold" style={{ color: C.textSub }}>Final qty</span>
                      <input
                        type="number"
                        min={0}
                        value={customQuantities[group.dnNo] ?? group.savedQuantity ?? group.rows.length}
                        onChange={e => setCustomQuantities(previous => ({
                          ...previous,
                          [group.dnNo]: Math.max(0, Number(e.target.value) || 0),
                        }))}
                        className="w-20 h-9 px-2 text-sm text-right font-bold tabular-nums outline-none"
                        style={{ background: C.surface, border: `1px solid ${C.amber}`, color: C.amber }}
                        aria-label={`Final quantity for ${group.dnNo}`}
                      />
                    </label>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-3 px-6 py-4 sm:px-7" style={{ background: C.bg, borderTop: `1px solid ${C.divider}` }}>
              <button onClick={() => setShowBracketConfirmation(false)}
                className="px-4 py-2 text-sm font-semibold transition-colors hover:bg-gray-100"
                style={{ border: `1px solid ${C.white}`, background: C.white, color: C.bg }}>
                Cancel
              </button>
              <button onClick={() => {
                saveToSupabase(bracketGroupsPending)
                setBracketGroupsPending([])
                setShowBracketConfirmation(false)
              }}
                className="px-4 py-2 text-sm font-semibold transition-opacity hover:opacity-80"
                style={{ background: C.amber, color: C.bg }}>
                Confirm & Upload
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Toast ── */}
      {toast.show && (
        <div className="fixed bottom-6 right-6 px-5 py-3.5 shadow-2xl flex items-center gap-3 z-[100] border"
          style={{ backgroundColor: C.bg, borderColor: toast.type === 'success' ? C.textSub : C.danger }}>
          <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: toast.type === 'success' ? C.textSub : C.danger }} />
          <span className="text-[11px] font-bold uppercase tracking-widest" style={{ color: C.textPrimary }}>{toast.message}</span>
          <button onClick={() => setToast(p => ({ ...p, show: false }))} className="ml-1 p-0.5 transition-colors" style={{ color: C.textSub }}>
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  )
}