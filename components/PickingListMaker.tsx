'use client'

import { useState, useCallback, useRef } from 'react'
import * as XLSX from 'xlsx'
import {
  Home, CheckCircle2,
  Search, Printer, AlertCircle,
  X, ChevronRight, FileSpreadsheet, MapPin, Hash, ClipboardList,
} from 'lucide-react'
import Link from 'next/link'
import type { MaterialInfo } from '@/lib/category-mapping'
import { useMaterialMappings } from '@/hooks/useMaterialMappings'

// ── Design tokens ─────────────────────────────────────────────────────────────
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

interface DNRefItem {
  materialCode: string
  materialDesc: string
  location:     string
  division:     string
  quantity:     number
  customerModel:string
  area:         string
  shipToName:   string
  dealer:       string
}

interface DNRefEntry {
  dnNo:       string
  rawDN:      string
  shipToName: string
  dealer:     string
  area:       string
  items:      DNRefItem[]
}

type DNRefMap = Record<string, DNRefEntry>
type MaterialInfoLookup = (matcode: string) => MaterialInfo

// ── Helpers ───────────────────────────────────────────────────────────────────

function normalizeDN(val: unknown): string {
  if (val == null) return ''
  const s = typeof val === 'number' ? String(Math.round(val)) : String(val)
  return s.trim().replace(/^0+/, '')
}

function padDN(val: unknown): string {
  return normalizeDN(val).padStart(10, '0')
}

function parseDNList(raw: string): string[] {
  return raw.split(/[\n,;]+/).map(s => s.trim().replace(/\s+/g, '')).filter(Boolean)
}

// ── DN Reference Excel parser ─────────────────────────────────────────────────

function parseDNInfo(wb: XLSX.WorkBook): DNRefMap {
  const ws   = wb.Sheets[wb.SheetNames[0]]
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: null })
  const hdr  = (rows[0] as unknown[]) || []
  const idx  = (name: string) =>
    (hdr as unknown[]).findIndex(h => h && String(h).toLowerCase().includes(name.toLowerCase()))

  const col = {
    dn:            idx('DN No'),
    matCode:       idx('Material Code'),
    matDesc:       idx('Material Desc'),
    orderQty:      idx('Order Qty'),
    location:      idx('Location'),
    division:      idx('Division'),
    shipToName:    idx('Ship To Name'),
    customerModel: idx('Customer Model'),
    dealer:        idx('Sold-to'),
    area:          idx('AREA'),
  }

  const map: DNRefMap = {}
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] as unknown[]
    if (!r[col.dn]) continue
    const dn = normalizeDN(r[col.dn])
    if (!map[dn]) {
      map[dn] = {
        dnNo:       padDN(r[col.dn]),
        rawDN:      dn,
        shipToName: col.shipToName >= 0 ? String(r[col.shipToName] ?? '') : '',
        dealer:     col.dealer     >= 0 ? String(r[col.dealer]     ?? '') : '',
        area:       col.area       >= 0 ? String(r[col.area]       ?? '').trim() : '',
        items:      [],
      }
    }
    map[dn].items.push({
      materialCode:  String(r[col.matCode]       ?? ''),
      materialDesc:  String(r[col.matDesc]        ?? ''),
      location:      String(r[col.location]       ?? ''),
      division:      String(r[col.division]       ?? ''),
      quantity:      Number(r[col.orderQty])      || 0,
      customerModel: col.customerModel >= 0 ? String(r[col.customerModel] ?? '').trim() : '',
      area:          col.area          >= 0 ? String(r[col.area]          ?? '').trim() : '',
      shipToName:    col.shipToName    >= 0 ? String(r[col.shipToName]    ?? '') : '',
      dealer:        col.dealer        >= 0 ? String(r[col.dealer]        ?? '') : '',
    })
  }
  return map
}

// ── Shared print styles ───────────────────────────────────────────────────────

const PDF_STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=DM+Sans:wght@400;500;600&display=swap');
  @page { size: A4 portrait; margin: 15mm; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'DM Sans', Arial, sans-serif; font-size: 11px; line-height: 1.4; color: #000; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body { height: 100%; }
  .container { width: 100%; min-height: 267mm; display: flex; flex-direction: column; }
  .header-section { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 16px; margin-bottom: 10px; padding-bottom: 10px; }
  .logo-section { text-align: center; display: inline-block; line-height: 1; }
  .logo-section img { height: 20px; width: auto; filter: brightness(0) saturate(100%); display: block; }
  .doc-title-block { text-align: center; }
  .doc-title { font-size: 13px; font-weight: 600; letter-spacing: 0.18em; text-transform: uppercase; color: #000; }
  .doc-subtitle { font-size: 10px; color: #292929; margin-top: 4px; letter-spacing: 0.05em; font-family: 'DM Mono', monospace; }
  .print-time { font-family: 'DM Mono', monospace; font-size: 10px; color: #292929; text-align: right; line-height: 1.8; }
  .dn-info-row { display: grid; grid-template-columns: 1fr 1fr; gap: 0; margin-bottom: 10px; border: 1px solid #000; }
  .dn-cell { padding: 14px 18px; }
  .dn-cell + .dn-cell { border-left: 1px solid #000; }
  .dn-label { font-size: 9px; letter-spacing: 0.18em; text-transform: uppercase; color: #292929; margin-bottom: 5px; font-weight: 600; }
  .dn-value { font-family: 'DM Mono', monospace; font-size: 18px; font-weight: 500; letter-spacing: -0.5px; }
  .dealer-value { font-size: 13px; }
  .tag-row { display: flex; gap: 8px; margin-top: 8px; }
  .tag { font-size: 9px; font-weight: 600; letter-spacing: 0.15em; text-transform: uppercase; border: 1px solid #000; padding: 3px 8px; display: inline-block; }
  .data-table { width: 100%; border-collapse: collapse; margin-bottom: 4px; }
  .data-table th { padding: 10px 12px; font-size: 9px; font-weight: 600; letter-spacing: 0.15em; text-transform: uppercase; text-align: left; color: #292929; }
  .data-table th.col-location, .data-table th.col-category, .data-table th.col-qty { text-align: center; }
  .data-table td { padding: 14px 12px; font-size: 12px; border-bottom: 0.5px solid #ddd; vertical-align: middle; }
  .data-table tbody tr:last-child td { border-bottom: none; }
  .col-matcode { width: 130px; font-family: 'DM Mono', monospace; font-size: 11px; color: #444; }
  .col-desc { width: 130px; font-family: 'DM Mono', monospace; font-size: 11px; color: #444; }
  .col-location { width: 70px; text-align: center !important; font-family: 'DM Mono', monospace; font-size: 11px; }
  .col-category { width: 120px; text-align: center !important; font-family: 'DM Mono', monospace; font-size: 11px; }
  .col-qty { width: 60px; text-align: center !important; font-family: 'DM Mono', monospace; font-size: 14px; font-weight: 500; }
  .spacer { flex: 1; min-height: 0; }
  .total-row { display: flex; justify-content: flex-end; align-items: baseline; gap: 12px; padding: 12px 12px 32px; }
  .total-label { font-size: 9px; letter-spacing: 0.15em; text-transform: uppercase; color: #292929; font-weight: 600; }
  .total-value { font-family: 'DM Mono', monospace; font-size: 22px; font-weight: 500; }
  .signature-section { display: grid; grid-template-columns: 1fr 1fr 1fr; border: 1px solid #000; margin-bottom: 16px; }
  .signature-box { padding: 14px 16px 10px; font-size: 11px; }
  .signature-box + .signature-box { border-left: 1px solid #000; }
  .signature-space { height: 48px; }
  .signature-line { border-top: 1px solid #000; margin-bottom: 8px; }
  .signature-label { font-size: 9px; font-weight: 600; letter-spacing: 0.15em; text-transform: uppercase; color: #555; }
  .page-footer { display: flex; justify-content: space-between; align-items: center; }
  .doc-stamp { font-size: 9px; letter-spacing: 0.1em; text-transform: uppercase; color: #707070; font-weight: 500; }
  @media print { html, body { height: auto !important; margin: 0 !important; } div:last-child { page-break-after: avoid !important; } }
`

// ── Summary sheet styles ──────────────────────────────────────────────────────

const SUMMARY_STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=DM+Sans:wght@400;500;600&display=swap');
  @page { size: A4 portrait; margin: 12mm 15mm; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'DM Sans', Arial, sans-serif; font-size: 10px; line-height: 1.4; color: #000; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }

  .summary-header { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 16px; margin-bottom: 14px; padding-bottom: 12px; border-bottom: 2px solid #000; }
  .logo-section img { height: 18px; width: auto; filter: brightness(0) saturate(100%); display: block; }
  .doc-title-block { text-align: center; }
  .doc-title { font-size: 13px; font-weight: 600; letter-spacing: 0.18em; text-transform: uppercase; }
  .doc-subtitle { font-size: 9px; color: #444; margin-top: 3px; letter-spacing: 0.08em; font-family: 'DM Mono', monospace; }
  .print-meta { font-family: 'DM Mono', monospace; font-size: 9px; color: #444; text-align: right; line-height: 1.9; }

  .summary-meta { display: flex; gap: 24px; margin-bottom: 14px; padding: 10px 14px; border: 1px solid #000; background: #f8f8f8; }
  .meta-item { display: flex; flex-direction: column; gap: 2px; }
  .meta-label { font-size: 8px; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase; color: #555; }
  .meta-value { font-family: 'DM Mono', monospace; font-size: 14px; font-weight: 500; }
  .meta-value.small { font-size: 11px; }
  .meta-divider { width: 1px; background: #ccc; align-self: stretch; margin: 0 4px; }

  .summary-table { width: 100%; border-collapse: collapse; font-size: 10px; }
  .summary-table thead tr { background: #000; color: #fff; }
  .summary-table th { padding: 7px 10px; font-size: 8px; font-weight: 700, letter-spacing: 0.18em; text-transform: uppercase; text-align: left; white-space: nowrap; }
  .summary-table th.center { text-align: center; }
  .summary-table th.right { text-align: right; }

  /* DN group header */
  .dn-group-row td { padding: 6px 10px; background: #f0f0f0; border-top: 1.5px solid #000; border-bottom: 0.5px solid #aaa; font-weight: 700; font-size: 10px; }
  .dn-group-row td .dn-no { font-family: 'DM Mono', monospace; font-size: 11px; }
  .dn-group-row td .ship-to { color: #333; margin-left: 10px; font-size: 10px; }
  .dn-group-row td .area-tag { font-size: 7.5px; font-weight: 700; letter-spacing: 0.15em; text-transform: uppercase; border: 1px solid #000; padding: 1px 6px; margin-left: 8px; display: inline-block; }

  /* Item rows */
  .item-row td { padding: 6px 10px; border-bottom: 0.5px solid #e0e0e0; vertical-align: middle; }
  .item-row:last-of-type td { border-bottom: none; }
  .item-row.even td { background: #fafafa; }
  .item-row.odd td { background: #fff; }
  .item-row td.matcode { font-family: 'DM Mono', monospace; font-size: 9px; color: #555; width: 110px; }
  .item-row td.desc { font-size: 10px; }
  .item-row td.location { text-align: center; font-family: 'DM Mono', monospace; font-size: 9px; width: 60px; }
  .item-row td.category { text-align: center; font-size: 9px; width: 90px; }
  .item-row td.qty { text-align: right; font-family: 'DM Mono', monospace; font-size: 12px; font-weight: 600; width: 50px; }

  /* DN subtotal */
  .dn-subtotal-row td { padding: 5px 10px; background: #e8e8e8; border-top: 0.5px solid #aaa; border-bottom: 1.5px solid #000; }
  .dn-subtotal-row td.label { font-size: 8px; font-weight: 700; letter-spacing: 0.15em; text-transform: uppercase; color: #555; }
  .dn-subtotal-row td.value { text-align: right; font-family: 'DM Mono', monospace; font-size: 13px; font-weight: 700; padding-right: 14px; }

  /* Grand total */
  .grand-total-row td { padding: 8px 10px; background: #000; color: #fff; border-top: 2px solid #000; }
  .grand-total-row td.label { font-size: 9px; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase; }
  .grand-total-row td.value { text-align: right; font-family: 'DM Mono', monospace; font-size: 16px; font-weight: 700; padding-right: 14px; }

  .summary-footer { margin-top: 20px; display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 0; border: 1px solid #000; }
  .sig-box { padding: 12px 14px 8px; }
  .sig-box + .sig-box { border-left: 1px solid #000; }
  .sig-space { height: 40px; }
  .sig-line { border-top: 1px solid #000; margin-bottom: 6px; }
  .sig-label { font-size: 8px; font-weight: 700; letter-spacing: 0.15em; text-transform: uppercase; color: #555; }

  .page-footer { margin-top: 14px; display: flex; justify-content: space-between; font-size: 8px; letter-spacing: 0.1em; text-transform: uppercase; color: #888; }

  @media print { html, body { height: auto !important; margin: 0 !important; } }
`

// ── Summary sheet HTML builder ────────────────────────────────────────────────

function buildSummaryHtml(
  entries: DNRefEntry[],
  printTime: string,
  area: string,
  getMaterialInfo: MaterialInfoLookup,
): string {
  const grandTotal = entries.reduce((s, e) => s + e.items.reduce((ss, i) => ss + i.quantity, 0), 0)
  const totalDNs   = entries.length
  const totalLines = entries.reduce((s, e) => s + e.items.length, 0)
  const areaLabel  = area || 'ALL'

  const dnRowsHtml = entries.map(entry => {
    const dnQty = entry.items.reduce((s, i) => s + i.quantity, 0)
    const entryArea = area || entry.area || ''

    const itemRowsHtml = entry.items.map((item, idx) => {
      const category = getMaterialInfo(item.materialCode).category
      return `
        <tr class="item-row ${idx % 2 === 0 ? 'even' : 'odd'}">
          <td class="matcode">${item.materialCode}</td>
          <td class="desc">${item.customerModel || item.materialDesc || '—'}</td>
          <td class="location">${item.location || 'PC8A'}</td>
          <td class="category">${category}</td>
          <td class="qty">${item.quantity}</td>
        </tr>`
    }).join('')

    return `
      <tr class="dn-group-row">
        <td colspan="5">
          <span class="dn-no">${entry.dnNo}</span>
          <span class="ship-to">${entry.shipToName || entry.dealer || '—'}</span>
          ${entryArea ? `<span class="area-tag">${entryArea}</span>` : ''}
        </td>
      </tr>
      ${itemRowsHtml}
      <tr class="dn-subtotal-row">
        <td class="label" colspan="4">DN Subtotal</td>
        <td class="value">${dnQty}</td>
      </tr>`
  }).join('')

  return `
  <div class="summary-header">
    <div class="logo-section"><img src="/haier3.png" alt="Haier" /></div>
    <div class="doc-title-block">
      <div class="doc-title">Pull-Out Summary Sheet</div>
      <div class="doc-subtitle">SF EXPRESS CEBU WAREHOUSE</div>
    </div>
    <div class="print-meta">Print Time<br>${printTime}</div>
  </div>

  <div class="summary-meta">
    <div class="meta-item">
      <span class="meta-label">Area / Batch</span>
      <span class="meta-value small">${areaLabel}</span>
    </div>
    <div class="meta-divider"></div>
    <div class="meta-item">
      <span class="meta-label">Total DNs</span>
      <span class="meta-value">${totalDNs}</span>
    </div>
    <div class="meta-divider"></div>
    <div class="meta-item">
      <span class="meta-label">Line Items</span>
      <span class="meta-value">${totalLines}</span>
    </div>
    <div class="meta-divider"></div>
    <div class="meta-item">
      <span class="meta-label">Grand Total Qty</span>
      <span class="meta-value">${grandTotal}</span>
    </div>
  </div>

  <table class="summary-table">
    <thead>
      <tr>
        <th>Material Code</th>
        <th>Description</th>
        <th class="center">Location</th>
        <th class="center">Category</th>
        <th class="right" style="padding-right:14px">Qty</th>
      </tr>
    </thead>
    <tbody>
      ${dnRowsHtml}
      <tr class="grand-total-row">
        <td class="label" colspan="4">Grand Total</td>
        <td class="value">${grandTotal}</td>
      </tr>
    </tbody>
  </table>

  <div class="summary-footer">
    <div class="sig-box"><div class="sig-space"></div><div class="sig-line"></div><div class="sig-label">Checked By</div></div>
    <div class="sig-box"><div class="sig-space"></div><div class="sig-line"></div><div class="sig-label">Picked By</div></div>
    <div class="sig-box"><div class="sig-space"></div><div class="sig-line"></div><div class="sig-label">Verified By</div></div>
  </div>

  <div class="page-footer">
    <span>Prepared by: Johnniel Mar</span>
    <span>${printTime}</span>
  </div>`
}

function printSummarySheet(
  entries: DNRefEntry[],
  printTime: string,
  area: string,
  getMaterialInfo: MaterialInfoLookup,
): void {
  const win = window.open('', '', 'width=1000,height=800')
  if (!win) return
  win.document.write(`<!DOCTYPE html><html><head><title>Pull-Out Summary</title><style>${SUMMARY_STYLES}</style></head><body>${buildSummaryHtml(entries, printTime, area, getMaterialInfo)}</body></html>`)
  win.document.close()
  setTimeout(() => win.print(), 400)
}

// ── Individual picking list builders ─────────────────────────────────────────

function buildPageHtml(
  entry: DNRefEntry,
  printTime: string,
  area: string,
  getMaterialInfo: MaterialInfoLookup,
): string {
  const items    = entry.items
  const totalQty = items.reduce((s, i) => s + i.quantity, 0)
  const areaLabel = area || entry.area || 'N/A'

  const rowsHtml = items.map(item => {
    const category = getMaterialInfo(item.materialCode).category
    return `
    <tr>
      <td class="col-matcode">${item.materialCode}</td>
      <td>${item.customerModel || item.materialDesc || '—'}</td>
      <td class="col-location">${item.location || 'PC8A'}</td>
      <td class="col-category" style="text-align:center">${category}</td>
      <td class="col-qty">${item.quantity}</td>
    </tr>`
  }).join('')

  return `
  <div class="container">
    <div class="header-section">
      <div class="logo-section"><img src="/haier3.png" alt="Haier" /></div>
      <div class="doc-title-block">
        <div class="doc-title">Picking List</div>
        <div class="doc-subtitle">SF EXPRESS CEBU WAREHOUSE</div>
      </div>
      <div class="print-time">Print Time<br>${printTime}</div>
    </div>
    <div class="dn-info-row">
      <div class="dn-cell">
        <div class="dn-label">DN Number</div>
        <div class="dn-value">${entry.dnNo}</div>
      </div>
      <div class="dn-cell">
        <div class="dn-label">Dealer / Ship To</div>
        <div class="dn-value dealer-value">${entry.shipToName || entry.dealer || '—'}</div>
        <div class="tag-row"><span class="tag">${areaLabel}</span></div>
      </div>
    </div>
    <table class="data-table">
      <thead>
        <tr>
          <th class="col-matcode">Material Code</th>
          <th class="col-desc">Description</th>
          <th class="col-location">Location</th>
          <th class="col-category">Category</th>
          <th class="col-qty">Qty</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="spacer"></div>
    <div class="total-row">
      <span class="total-label">Total Quantity</span>
      <span class="total-value">${totalQty}</span>
    </div>
    <div class="signature-section">
      <div class="signature-box"><div class="signature-space"></div><div class="signature-line"></div><div class="signature-label">Checked By</div></div>
      <div class="signature-box"><div class="signature-space"></div><div class="signature-line"></div><div class="signature-label">Picked By</div></div>
      <div class="signature-box"><div class="signature-space"></div><div class="signature-line"></div><div class="signature-label">Scanned By</div></div>
    </div>
    <div class="page-footer">
      <span class="doc-stamp">PREPARED BY: JOHNNIEL MAR</span>
    </div>
  </div>`
}

function printPickingList(
  entry: DNRefEntry,
  printTime: string,
  area: string,
  getMaterialInfo: MaterialInfoLookup,
): void {
  const win = window.open('', '', 'width=1000,height=800')
  if (!win) return
  win.document.write(`<!DOCTYPE html><html><head><title>Picking List - ${entry.dnNo}</title><style>${PDF_STYLES}</style></head><body>${buildPageHtml(entry, printTime, area, getMaterialInfo)}</body></html>`)
  win.document.close()
  setTimeout(() => win.print(), 400)
}

function printAllPickingLists(
  entries: DNRefEntry[],
  printTime: string,
  area: string,
  getMaterialInfo: MaterialInfoLookup,
): void {
  const pages = entries.map((entry, i) => {
    const isLast = i === entries.length - 1
    return `<div style="${isLast ? '' : 'page-break-after:always'}">${buildPageHtml(entry, printTime, area, getMaterialInfo)}</div>`
  }).join('\n')
  const win = window.open('', '', 'width=1000,height=800')
  if (!win) return
  win.document.write(`<!DOCTYPE html><html><head><title>All Picking Lists</title><style>${PDF_STYLES}</style></head><body>${pages}</body></html>`)
  win.document.close()
  setTimeout(() => win.print(), 400)
}

// ── Drop Zone ─────────────────────────────────────────────────────────────────

function DropZone({ onFile, loaded, fileName }: { onFile: (f: File) => void; loaded: boolean; fileName: string | null }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault(); setDragging(false)
    const file = e.dataTransfer.files[0]; if (file) onFile(file)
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
            {dragging ? 'Drop workbook here' : loaded ? fileName : 'Upload DN reference workbook'}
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

// ── Area Badge ────────────────────────────────────────────────────────────────

function AreaBadge({ area, size = 'sm' }: { area: string; size?: 'sm' | 'md' }) {
  const hasArea = !!area
  return (
    <span
      className={`inline-flex items-center gap-1 font-bold uppercase tracking-wider ${size === 'md' ? 'px-3 py-1 text-[11px]' : 'px-2 py-0.5 text-[10px]'}`}
      style={{ background: hasArea ? `${C.amber}14` : 'rgba(255,255,255,0.03)', border: `1px solid ${hasArea ? `${C.amber}40` : C.border}`, color: hasArea ? C.amber : C.textGhost, whiteSpace: 'nowrap' }}
    >
      <MapPin className={size === 'md' ? 'w-3 h-3' : 'w-2.5 h-2.5'} />
      {hasArea ? area : 'N/A'}
    </span>
  )
}

// ── Summary Preview Panel ─────────────────────────────────────────────────────

function SummaryPreview({ entries, onClose, onPrint }: {
  entries: DNRefEntry[]
  onClose: () => void
  onPrint: () => void
}) {
  const grandTotal = entries.reduce((s, e) => s + e.items.reduce((ss, i) => ss + i.quantity, 0), 0)
  const totalLines = entries.reduce((s, e) => s + e.items.length, 0)

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}>
      <div className="relative w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl overflow-hidden"
        style={{ background: C.bg, border: `1px solid ${C.border}` }}>

        {/* Modal header */}
        <div className="flex items-center justify-between px-6 py-5 flex-shrink-0"
          style={{ borderBottom: `1px solid ${C.border}` }}>
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 flex items-center justify-center"
              style={{ background: `${C.amber}14`, border: `1px solid ${C.amber}45` }}>
              <ClipboardList className="w-4 h-4" style={{ color: C.amber }} />
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-[0.2em] font-bold" style={{ color: C.textMuted }}>Pull-Out Summary</p>
              <p className="text-base font-bold" style={{ color: C.textPrimary }}>
                {entries.length} DN{entries.length !== 1 ? 's' : ''} · {totalLines} lines · {grandTotal} pcs
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 transition-colors"
            style={{ color: C.textSub }}
            onMouseEnter={e => (e.currentTarget.style.color = C.textPrimary)}
            onMouseLeave={e => (e.currentTarget.style.color = C.textSub)}>
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto min-h-0">
          {entries.map((entry, ei) => {
            const dnQty = entry.items.reduce((s, i) => s + i.quantity, 0)
            return (
              <div key={entry.rawDN}
                style={{ borderBottom: ei < entries.length - 1 ? `1px solid ${C.border}` : 'none' }}>

                {/* DN header */}
                <div className="flex items-center justify-between px-6 py-3"
                  style={{ background: 'rgba(255,255,255,0.02)' }}>
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-[12px] font-bold font-mono flex-shrink-0"
                      style={{ color: C.amber }}>{entry.dnNo}</span>
                    <span className="text-[12px] truncate" style={{ color: C.textSilver }}>
                      {entry.shipToName || entry.dealer || '—'}
                    </span>
                    {entry.area && <AreaBadge area={entry.area} size="sm" />}
                  </div>
                  <span className="text-[13px] font-bold tabular-nums flex-shrink-0 ml-4"
                    style={{ color: C.textPrimary }}>{dnQty} pcs</span>
                </div>

                {/* Items */}
                {entry.items.map((item, idx) => (
                  <div key={idx}
                    className="flex items-center gap-4 px-6 py-2.5"
                    style={{
                      background: idx % 2 === 0 ? C.stripeEven : C.stripeOdd,
                      borderTop: `1px solid ${C.divider}`,
                    }}>
                    <span className="text-[11px] font-mono w-28 flex-shrink-0"
                      style={{ color: C.textMuted }}>{item.materialCode}</span>
                    <span className="text-[12px] flex-1 truncate"
                      style={{ color: C.textSilver }}>{item.customerModel || item.materialDesc || '—'}</span>
                    <span className="text-[11px] w-14 text-center flex-shrink-0 font-mono"
                      style={{ color: C.textSub }}>{item.location || '—'}</span>
                    <span className="text-[13px] font-bold tabular-nums w-10 text-right flex-shrink-0"
                      style={{ color: C.textPrimary }}>{item.quantity}</span>
                  </div>
                ))}

                {/* DN subtotal */}
                <div className="flex items-center justify-end gap-3 px-6 py-2"
                  style={{ background: 'rgba(255,255,255,0.015)', borderTop: `1px solid ${C.divider}` }}>
                  <span className="text-[9px] uppercase tracking-widest font-bold" style={{ color: C.textMuted }}>DN Subtotal</span>
                  <span className="text-[14px] font-bold tabular-nums" style={{ color: C.textPrimary }}>{dnQty}</span>
                </div>
              </div>
            )
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 flex-shrink-0"
          style={{ borderTop: `1px solid ${C.border}`, background: C.surface }}>
          <div className="flex items-center gap-2">
            <span className="text-[10px] uppercase tracking-widest font-bold" style={{ color: C.textMuted }}>Grand Total</span>
            <span className="text-2xl font-bold tabular-nums" style={{ color: C.textPrimary }}>{grandTotal}</span>
            <span className="text-[10px]" style={{ color: C.textMuted }}>pcs</span>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={onClose}
              className="px-4 h-9 text-[11px] font-bold uppercase tracking-widest transition-all"
              style={{ border: `1px solid ${C.border}`, color: C.textSub }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = C.borderHover; e.currentTarget.style.color = C.textPrimary }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = C.border; e.currentTarget.style.color = C.textSub }}>
              Close
            </button>
            <button onClick={onPrint}
              className="flex items-center gap-2 px-5 h-9 text-[11px] font-bold uppercase tracking-widest transition-all"
              style={{ background: C.amber, color: C.bg }}
              onMouseEnter={e => (e.currentTarget.style.opacity = '0.88')}
              onMouseLeave={e => (e.currentTarget.style.opacity = '1')}>
              <Printer className="w-3.5 h-3.5" />
              Print Summary
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Main Component ────────────────────────────────────────────────────────────

export function PickingListMaker({ embedded = false }: { embedded?: boolean } = {}) {
  const { getMaterialInfo } = useMaterialMappings()
  const [dnInfoMap,      setDnInfoMap]      = useState<DNRefMap | null>(null)
  const [dnInfoFile,     setDnInfoFile]     = useState<string | null>(null)
  const [dnInput,        setDnInput]        = useState('')
  const [matchedDNs,     setMatchedDNs]     = useState<DNRefEntry[]>([])
  const [unmatchedDNs,   setUnmatchedDNs]   = useState<string[]>([])
  const [processed,      setProcessed]      = useState(false)
  const [selected,       setSelected]       = useState<Set<string>>(new Set())
  const [search,         setSearch]         = useState('')
  const [expandedDN,     setExpandedDN]     = useState<string | null>(null)
  const [printArea,      setPrintArea]      = useState('')
  const [showSummary,    setShowSummary]    = useState(false)
  const [headerCompact,  setHeaderCompact]  = useState(false)

  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error'; show: boolean }>({
    message: '', type: 'success', show: false,
  })

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type, show: true })
    setTimeout(() => setToast(p => ({ ...p, show: false })), 3000)
  }

  const readXLSX = (file: File): Promise<XLSX.WorkBook> =>
    new Promise(resolve => {
      const reader = new FileReader()
      reader.onload = e => resolve(XLSX.read(e.target!.result, { type: 'array' }))
      reader.readAsArrayBuffer(file)
    })

  const handleDNInfo = async (file: File) => {
    const wb = await readXLSX(file)
    setDnInfoMap(parseDNInfo(wb))
    setDnInfoFile(file.name)
    setProcessed(false)
    showToast('DN reference file loaded', 'success')
  }

  const handleMatch = () => {
  if (!dnInfoMap) return
  const rawList = parseDNList(dnInput)
  if (!rawList.length) { showToast('Enter at least one DN number', 'error'); return }

  // Dedupe while preserving first-seen order
  const seen = new Set<string>()
  const requested: string[] = []
  let duplicateCount = 0
  for (const dn of rawList) {
    const key = dn.replace(/^0+/, '')
    if (seen.has(key)) { duplicateCount++; continue }
    seen.add(key)
    requested.push(dn)
  }

  const matched:   DNRefEntry[] = []
  const unmatched: string[]     = []

  for (const dn of requested) {
    const entry = dnInfoMap[dn]
      ?? dnInfoMap[dn.replace(/^0+/, '')]
      ?? Object.values(dnInfoMap).find(e => e.rawDN.replace(/^0+/, '') === dn.replace(/^0+/, ''))
    if (entry) matched.push(entry)
    else unmatched.push(dn)
  }

  setMatchedDNs(matched)
  setUnmatchedDNs(unmatched)
  setSelected(new Set(matched.map(e => e.rawDN)))
  setProcessed(true)

  const dupSuffix = duplicateCount > 0 ? ` · ${duplicateCount} duplicate${duplicateCount !== 1 ? 's' : ''} removed` : ''
  showToast(`${matched.length} DN${matched.length !== 1 ? 's' : ''} matched · ${unmatched.length} not found${dupSuffix}`, matched.length ? 'success' : 'error')
}

  const toggleSelect = (rawDN: string) => {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(rawDN)) next.delete(rawDN); else next.add(rawDN)
      return next
    })
  }

  const toggleAll = () => {
    if (selected.size === matchedDNs.length) setSelected(new Set())
    else setSelected(new Set(matchedDNs.map(d => d.rawDN)))
  }

  const printTime = new Date().toLocaleString('en-US', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).replace(',', '')

  const canProcess = !!dnInfoMap && !!dnInput.trim()

  const filtered = matchedDNs.filter(dn =>
    !search ||
    dn.dnNo.includes(search) ||
    dn.shipToName.toLowerCase().includes(search.toLowerCase()) ||
    dn.area.toLowerCase().includes(search.toLowerCase())
  )

  const selectedEntries = matchedDNs.filter(dn => selected.has(dn.rawDN))

  const totalSelectedQty = selectedEntries.reduce(
    (sum, dn) => sum + dn.items.reduce((s, i) => s + i.quantity, 0), 0
  )

  const availableDNs = dnInfoMap ? Object.keys(dnInfoMap).length : 0

  return (
    <div className={embedded ? "h-full min-h-0 overflow-hidden" : "h-screen flex flex-col overflow-hidden"} style={{ backgroundColor: C.bg }}>

      {/* Summary modal */}
      {showSummary && selectedEntries.length > 0 && (
        <SummaryPreview
          entries={selectedEntries}
          onClose={() => setShowSummary(false)}
          onPrint={() => {
            printSummarySheet(selectedEntries, printTime, printArea, getMaterialInfo)
            setShowSummary(false)
          }}
        />
      )}

      {/* ── Nav ── */}
      {!embedded && (
        <nav className="relative flex-shrink-0 h-16 z-[60] flex items-center px-4 sm:px-6 gap-3 sm:gap-4"
          style={{ background: C.bg, borderBottom: `1px solid ${C.divider}` }}>
          <Link href="/" className="p-2 rounded-full transition-colors flex-shrink-0 hover:bg-[#21262D]"
            style={{ color: C.textSub }} title="Home">
            <Home className="w-4 h-4 transition-colors" />
          </Link>
          <div className="w-px h-4 flex-shrink-0 hidden sm:block" style={{ backgroundColor: C.divider }} />
          <div className="flex items-center gap-3 flex-shrink-0">
            <img src="/sf-light.png" alt="SF Express" className="h-5 w-auto" />
            <div className="w-px h-4 hidden sm:block" style={{ backgroundColor: C.divider }} />
            <p className="text-xs font-semibold hidden sm:block" style={{ color: C.textSub }}>Picking List</p>
          </div>
        </nav>
      )}

      {/* ── Body ── */}
      <div className={embedded ? "h-full min-h-0" : "flex-1 min-h-0 p-4 sm:p-6"}>
        <div className="h-full min-h-0 overflow-hidden rounded-2xl flex flex-col"
          style={{
            background: 'radial-gradient(90% 55% at 0% 0%, rgba(157,123,248,0.16), transparent 70%), radial-gradient(70% 45% at 100% 0%, rgba(96,165,250,0.12), transparent 70%), ' + C.bg,
            border: `1px solid ${C.divider}`,
          }}>
          <div className="flex-1 min-h-0 overflow-y-auto"
            onScroll={e => setHeaderCompact(e.currentTarget.scrollTop > 40)}>
            {/* Card header */}
            <div className={`sticky top-0 z-30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 transition-all duration-300 ${headerCompact ? 'px-4 sm:px-6 py-3' : 'px-5 sm:px-8 py-4'}`}
              style={{
                background: 'transparent',
                borderBottom: `1px solid ${C.divider}`,
              }}>
              <div className="min-w-0">
                <h2 className={`font-bold tracking-tight transition-all duration-300 ${headerCompact ? 'text-lg sm:text-xl' : 'text-2xl sm:text-3xl'}`}
                  style={{ color: C.amber, fontFamily: 'var(--font-bricolage)' }}>
                  Generate Picking Lists
                </h2>
                {processed && !headerCompact && (
                  <p className="text-[11px] mt-1 truncate transition-opacity duration-150" style={{ color: C.textMuted }}>
                    {matchedDNs.length} matched · {selected.size} selected · {totalSelectedQty.toLocaleString()} total qty
                    {unmatchedDNs.length > 0 ? ` · ${unmatchedDNs.length} not found` : ''}
                  </p>
                )}
              </div>
              {processed && (
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    onClick={() => { if (selectedEntries.length) setShowSummary(true) }}
                    disabled={selected.size === 0}
                    className={`${headerCompact ? 'px-2.5 py-1.5' : 'px-3 py-2'} flex items-center justify-center gap-1.5 border text-[10px] font-bold uppercase tracking-widest transition-all duration-150`}
                    style={{ borderColor: selected.size > 0 ? C.white : C.border, color: selected.size > 0 ? C.bg : C.textMuted, background: selected.size > 0 ? C.white : C.surface, cursor: selected.size > 0 ? 'pointer' : 'not-allowed' }}
                    title="View & print pull-out summary sheet">
                    <ClipboardList className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Summary</span>
                  </button>
                  <button
                    onClick={() => { const toPrint = matchedDNs.filter(dn => selected.has(dn.rawDN)); if (toPrint.length) printAllPickingLists(toPrint, printTime, printArea, getMaterialInfo) }}
                    disabled={selected.size === 0}
                    className={`${headerCompact ? 'px-2.5 py-1.5' : 'px-3 py-2'} flex items-center justify-center gap-1.5 border text-[10px] font-bold uppercase tracking-widest transition-all duration-150`}
                    style={{ borderColor: selected.size > 0 ? C.amber : C.border, color: selected.size > 0 ? C.bg : C.textMuted, background: selected.size > 0 ? C.amber : C.surface, cursor: selected.size > 0 ? 'pointer' : 'not-allowed' }}>
                    <Printer className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Print All ({selected.size})</span>
                    <span className="sm:hidden">Print</span>
                  </button>
                </div>
              )}
            </div>

            {/* Card body */}
            <div className="p-5 sm:p-8 space-y-6">

              {/* DN reference */}
              <div className="space-y-3">
                <p className="text-[10px] uppercase tracking-[0.2em] font-bold" style={{ color: C.textPrimary }}>Upload DN Reference</p>
                <DropZone onFile={handleDNInfo} loaded={!!dnInfoMap} fileName={dnInfoFile} />
                {dnInfoMap && (
                  <div className="flex items-center gap-2 py-1">
                    <FileSpreadsheet className="w-3.5 h-3.5" style={{ color: C.textGhost }} />
                    <span className="text-[11px]" style={{ color: C.textMuted }}>
                      {availableDNs} DNs found in reference file
                    </span>
                  </div>
                )}
              </div>

              {/* DN input */}
              <div className="space-y-3" style={{ borderTop: `1px solid ${C.border}`, paddingTop: '24px' }}>
                <div className="flex items-center justify-between">
                  <p className="text-[10px] uppercase tracking-[0.2em] font-bold" style={{ color: C.textPrimary }}>Enter DN Numbers</p>
                  <span className="text-[10px]" style={{ color: C.textGhost }}>Separate by newline, comma, or semicolon</span>
                </div>
                <div className="relative">
                  <Hash className="absolute left-3.5 top-3.5 w-4 h-4" style={{ color: C.textGhost }} />
                  <textarea
                    value={dnInput}
                    onChange={e => setDnInput(e.target.value)}
                    placeholder={'Enter DN numbers, one per line:\n\n0004500001\n0004500002\n0004500003'}
                    rows={6}
                    className="w-full pl-10 pr-4 py-3 text-[13px] outline-none resize-none transition-all font-mono"
                    style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.textPrimary, lineHeight: '1.7' }}
                    onFocus={e => (e.currentTarget.style.borderColor = C.inputFocus)}
                    onBlur={e  => (e.currentTarget.style.borderColor = C.border)}
                  />
                  {dnInput && (
                    <button onClick={() => { setDnInput(''); setProcessed(false) }} className="absolute right-3 top-3 p-1 transition-colors" style={{ color: C.textGhost }}
                      onMouseEnter={e => (e.currentTarget.style.color = C.textPrimary)}
                      onMouseLeave={e => (e.currentTarget.style.color = C.textGhost)}>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {dnInput.trim() && (
                  <div className="flex items-center gap-2 py-1">
                    <Hash className="w-3.5 h-3.5" style={{ color: C.textGhost }} />
                    <span className="text-[11px]" style={{ color: C.textMuted }}>
                      {new Set(parseDNList(dnInput).map(dn => dn.replace(/^0+/, ''))).size} unique DN numbers entered
                      {parseDNList(dnInput).length !== new Set(parseDNList(dnInput).map(dn => dn.replace(/^0+/, ''))).size && (
                        <span style={{ color: C.amber }}> ({parseDNList(dnInput).length - new Set(parseDNList(dnInput).map(dn => dn.replace(/^0+/, ''))).size} dup)</span>
                      )}
                    </span>
                  </div>
                )}
              </div>

              {/* Match button */}
              <div className="flex justify-end pt-4" style={{ borderTop: `1px solid ${C.border}` }}>
                <button onClick={handleMatch} disabled={!canProcess}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 font-bold text-[11px] uppercase tracking-widest transition-all duration-150 flex-shrink-0"
                  style={{ background: C.amber, color: C.bg, cursor: canProcess ? 'pointer' : 'not-allowed', opacity: canProcess ? 1 : 0.3 }}>
                  <Search className="w-3.5 h-3.5" />
                  Match &amp; Generate
                </button>
              </div>

              {/* Results */}
              {processed && (
                <div className="space-y-4" style={{ borderTop: `1px solid ${C.border}`, paddingTop: '24px' }}>

                  {/* Area Input */}
                  <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center sm:justify-between py-4 border-b"
                    style={{ borderColor: C.divider }}>
                    <p className="text-[10px] uppercase tracking-[0.2em] font-bold" style={{ color: C.textPrimary }}>Area / Batch Name</p>
                    <div className="relative flex-1 sm:flex-none sm:w-64 w-full">
                      <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none" style={{ color: C.textGhost }} />
                      <input
                        value={printArea}
                        onChange={e => setPrintArea(e.target.value)}
                        placeholder="e.g., BATCH 1 CEBU AREA"
                        className="w-full h-10 pl-10 pr-4 text-[13px] outline-none transition-all font-mono"
                        style={{ background: C.inputBg, border: `1px solid ${C.inputBorder}`, color: C.inputText }}
                        onFocus={e => (e.currentTarget.style.borderColor = C.inputFocus)}
                        onBlur={e => (e.currentTarget.style.borderColor = C.inputBorder)}
                      />
                    </div>
                  </div>

                  {/* Search + Select All */}
                  <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                    <div className="relative flex-1">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none" style={{ color: C.textSilver }} />
                      <input value={search} onChange={e => setSearch(e.target.value)}
                        placeholder="Search DN No., Ship To Name, or Area…"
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
                    <button onClick={toggleAll}
                      className="h-9 px-4 text-[11px] font-bold uppercase tracking-widest transition-all whitespace-nowrap"
                      style={{ border: `1px solid ${C.border}`, background: C.white, color: C.bg }}>
                      {selected.size === matchedDNs.length ? 'Deselect All' : 'Select All'}
                    </button>
                  </div>

                  {/* Column headers */}
                  {filtered.length > 0 && (
                    <div className="flex items-center gap-3 sm:gap-5 px-4 py-3 text-[10px] font-bold uppercase tracking-widest flex-shrink-0"
                      style={{ borderBottom: `1px solid ${C.divider}`, color: C.textSilver }}>
                      <span className="w-5 flex-shrink-0" />
                      <span className="flex-1">Ship To</span>
                      <span className="hidden sm:block w-32 flex-shrink-0">DN No.</span>
                      <span className="hidden sm:block w-28 flex-shrink-0">Area</span>
                      <span className="w-10 text-center flex-shrink-0">Lines</span>
                      <span className="w-12 text-right flex-shrink-0">Qty</span>
                      <span className="w-4" />
                    </div>
                  )}

                  {/* DN rows */}
                  <div>
                    {filtered.length === 0 && (
                      <div className="flex flex-col items-center justify-center py-20 text-center px-8 gap-4">
                        <Search className="w-8 h-8" style={{ color: C.textMuted }} />
                        <div>
                          <p className="text-base" style={{ color: C.textSilver }}>No results found</p>
                          <p className="text-[12px] mt-1" style={{ color: C.textGhost }}>Try adjusting your search</p>
                        </div>
                      </div>
                    )}

                    {filtered.map(dn => {
                      const items      = dn.items
                      const totalQty   = items.reduce((s, i) => s + i.quantity, 0)
                      const isSelected = selected.has(dn.rawDN)
                      const isExpanded = expandedDN === dn.rawDN

                      return (
                        <div key={dn.rawDN} className="group border-b transition-colors duration-150"
                          style={{ borderColor: C.divider, background: isExpanded ? C.surfaceHover : 'transparent' }}
                          onMouseEnter={e => { if (!isExpanded) e.currentTarget.style.background = C.surfaceHover }}
                          onMouseLeave={e => { if (!isExpanded) e.currentTarget.style.background = 'transparent' }}>

                          <div className="flex items-center gap-3 sm:gap-5 px-4 py-5 cursor-pointer select-none"
                            onClick={() => setExpandedDN(isExpanded ? null : dn.rawDN)}>
                            <div onClick={e => { e.stopPropagation(); toggleSelect(dn.rawDN) }}
                              className="w-5 h-5 flex items-center justify-center flex-shrink-0 transition-all cursor-pointer text-[12px]"
                              style={{ border: `2px solid ${isSelected ? C.amber : C.border}`, background: isSelected ? C.amber : 'transparent', color: C.bg }}
                              onMouseEnter={e => { if (!isSelected) e.currentTarget.style.borderColor = C.borderHover }}
                              onMouseLeave={e => { if (!isSelected) e.currentTarget.style.borderColor = C.border }}>
                              {isSelected ? '✓' : ''}
                            </div>

                            <div className="flex-1 min-w-0">
                              <p className="text-[15px] font-semibold truncate leading-snug" style={{ color: C.textPrimary }}>
                                {dn.shipToName || dn.dealer || '—'}
                              </p>
                              <div className="flex items-center gap-2 mt-1 sm:hidden">
                                <p className="text-[12px]" style={{ color: C.textSilver }}>{dn.dnNo}</p>
                                <AreaBadge area={dn.area} size="sm" />
                              </div>
                            </div>

                            <span className="hidden sm:block text-[11px] font-bold tabular-nums w-32 flex-shrink-0 font-mono" style={{ color: C.textSilver }}>{dn.dnNo}</span>

                            <div className="hidden sm:flex w-28 flex-shrink-0">
                              <AreaBadge area={dn.area} size="sm" />
                            </div>

                            <span className="w-10 text-center text-2xl font-bold tabular-nums flex-shrink-0" style={{ color: C.textPrimary }}>
                              {items.length}
                            </span>
                            <span className="w-12 text-right text-2xl font-bold tabular-nums leading-none flex-shrink-0" style={{ color: C.textPrimary }}>
                              {totalQty}
                            </span>
                            <ChevronRight className={`w-4 h-4 flex-shrink-0 transition-transform duration-200 ${isExpanded ? 'rotate-90' : ''}`}
                              style={{ color: isExpanded ? C.amber : C.textGhost }} />
                          </div>

                          {isExpanded && (
                            <div className="px-4 pb-6 sm:px-8" style={{ borderTop: `1px solid ${C.divider}` }}>
                              <div className="flex items-center gap-3 mt-5 mb-5">
                                <span className="text-[10px] uppercase tracking-widest font-bold" style={{ color: C.textPrimary }}>Area</span>
                                <AreaBadge area={dn.area} size="md" />
                              </div>
                              <div className="mb-5 overflow-hidden" style={{ border: `1px solid ${C.divider}` }}>
                                <div className="grid grid-cols-4 py-3 px-3" style={{ background: '#1C2128', borderBottom: `1px solid ${C.divider}` }}>
                                  {['Material Code', 'Description', 'Location', 'Qty'].map(h => (
                                    <span key={h} className="text-[10px] uppercase tracking-widest font-bold" style={{ color: C.textSilver }}>{h}</span>
                                  ))}
                                </div>
                                {items.map((item, idx) => (
                                  <div key={idx} className="grid grid-cols-4 py-3.5 px-3 group/row transition-colors duration-100"
                                    style={{ background: idx % 2 === 0 ? C.stripeEven : C.stripeOdd, borderBottom: idx < items.length - 1 ? `1px solid ${C.divider}` : 'none' }}
                                    onMouseEnter={e => { e.currentTarget.style.background = C.surfaceHover }}
                                    onMouseLeave={e => { e.currentTarget.style.background = idx % 2 === 0 ? C.stripeEven : C.stripeOdd }}>
                                    <span className="text-[11px] font-bold" style={{ color: C.textMuted }}>{item.materialCode}</span>
                                    <span className="text-[13px] truncate" style={{ color: C.textPrimary }}>{item.customerModel || item.materialDesc || '—'}</span>
                                    <span className="text-[13px] hidden sm:block" style={{ color: C.textSub }}>{item.location || '—'}</span>
                                    <span className="text-[13px] font-bold tabular-nums text-right sm:text-left" style={{ color: C.textPrimary }}>{item.quantity}</span>
                                  </div>
                                ))}
                              </div>
                              <div className="flex flex-wrap gap-3 items-center pt-2">
                                <button onClick={() => printPickingList(dn, printTime, printArea, getMaterialInfo)}
                                  className="inline-flex items-center gap-1.5 px-4 py-2 border text-[11px] font-bold uppercase tracking-widest transition-all"
                                  style={{ border: `1px solid ${C.amber}`, background: C.amber, color: C.bg }}>
                                  <Printer className="w-3.5 h-3.5" /> Print
                                </button>
                                <button onClick={() => toggleSelect(dn.rawDN)}
                                  className="inline-flex items-center gap-1.5 px-4 py-2 text-[11px] font-bold uppercase tracking-widest transition-all"
                                  style={{ border: `1px solid ${C.border}`, color: C.textSub }}>
                                  {isSelected
                                    ? <><X className="w-3.5 h-3.5" /> Deselect</>
                                    : <><CheckCircle2 className="w-3.5 h-3.5" /> Select</>}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>

                  {/* Unmatched warning */}
                  {unmatchedDNs.length > 0 && (
                    <div className="p-4 sm:p-5" style={{ background: `${C.warning}08`, border: `1px solid ${C.warning}26` }}>
                      <div className="flex items-center gap-2 mb-3">
                        <AlertCircle className="w-4 h-4 flex-shrink-0" style={{ color: C.warning }} />
                        <p className="text-[11px] font-bold uppercase tracking-widest" style={{ color: C.warning }}>
                          Not Found in Reference ({unmatchedDNs.length})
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

      {/* ── Toast ── */}
      {toast.show && (
        <div className="fixed bottom-6 right-6 px-5 py-3.5 shadow-2xl flex items-center gap-3 z-[100] border"
          style={{ backgroundColor: C.bg, borderColor: toast.type === 'success' ? C.textSub : C.danger }}>
          <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: toast.type === 'success' ? C.textSub : C.danger }} />
          <span className="text-[11px] font-bold uppercase tracking-widest" style={{ color: C.textPrimary }}>{toast.message}</span>
          <button onClick={() => setToast(p => ({ ...p, show: false }))} className="ml-1 p-0.5 transition-colors" style={{ color: C.textSub }}
            onMouseEnter={e => { e.currentTarget.style.backgroundColor = C.surfaceHover }}
            onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent' }}>
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  )
}
