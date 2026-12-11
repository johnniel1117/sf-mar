'use client'

import React, { useState, useRef, useEffect, useCallback } from 'react'
import {
  Download, Barcode, Plus, X, AlertCircle, Save, FileText,
  CheckCircle2, Trash2, ChevronRight, ChevronLeft, Truck,
  ClipboardList, Eye, Info, Clock, FileSpreadsheet, Home, Menu, TrendingUp,
  BarChart2, ArrowUpRight, Package
} from 'lucide-react'
import { createClient } from '@supabase/supabase-js'
import Link from 'next/link'
import { useTripManifest } from '@/hooks/useTripManifest'
import { TripManifestPDFGenerator } from '@/lib/utils/tripManifestPdfGenerator'
import { TripManifestExcelGenerator } from '@/lib/utils/tripManifestExcelGenerator'
import type { TripManifest, ManifestItem } from '@/lib/services/tripManifestService'
import { ManifestTabs } from '@/components/ManifestTabs'
import { CreateManifestTab } from '@/components/tabs/CreateManifestTab'
import { SavedManifestsTab } from '@/components/tabs/SavedManifestTab'
import { ViewManifestModal } from '@/components/modals/ViewManifestModal'
import { ConfirmationModal } from '@/components/modals/ConfirmationModal'
import { DownloadModal, DownloadType } from '@/components/modals/DownloadManifestModal'
import { OutboundAnalyticsPanel } from '@/components/OutboundAnalytics'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

// Design tokens — unified with SavedManifestsTab's palette (purple accent /
// lime highlight) so the app reads as one system instead of two. "Editing"
// gets its own warm warning color since it's a status, not a brand action.
const C = {
  bg:           '#0D1117',
  surface:      '#161B22',
  surfaceHover: '#21262D',
  border:       '#30363D',
  borderHover:  '#8B949E',
  divider:      '#21262D',

  accent:       '#9d7bf8',
  accentHover:  '#b39eff',
  accentGlow:   'rgba(157,123,248,0.16)',

  lime:         '#C1F85C',
  limeGlow:     'rgba(133, 240, 123, 0.04)',

  warning:      '#F5A623',
  warningGlow:  'rgba(245,166,35,0.14)',

  danger:       '#E8192C',

  textPrimary:  '#C9D1D9',
  textSilver:   '#B1BAC4',
  textSub:      '#8B949E',
  textMuted:    '#6E7681',
  textGhost:    '#484F58',

  inputBg:      '#0D1117',
  inputBorder:  '#30363D',
  inputText:    '#C9D1D9',
  inputFocus:   '#9d7bf8',
}

type Step = 1 | 2 | 3

function getManifestDatePrefix(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `TM-${year}${month}${day}`
}

function buildNextManifestNumber(existingNumbers: string[], datePrefix: string): string {
  const todaySequences = existingNumbers
    .filter(num => num.startsWith(datePrefix + '-'))
    .map(num => {
      const parsed = parseInt(num.slice(datePrefix.length + 1), 10)
      return isNaN(parsed) ? 0 : parsed
    })
  const next = todaySequences.length > 0 ? Math.max(...todaySequences) + 1 : 1
  return `${datePrefix}-${String(next).padStart(3, '0')}`
}

async function fetchNextManifestNumber(): Promise<string> {
  const datePrefix = getManifestDatePrefix(new Date())
  const numbers: string[] = []
  const pageSize = 1000
  let from = 0

  try {
    while (true) {
      const { data, error } = await supabase
        .from('trip_manifests')
        .select('manifest_number')
        .like('manifest_number', `${datePrefix}-%`)
        .range(from, from + pageSize - 1)

      if (error) throw error

      const page = (data || []).map((row: { manifest_number: string }) => row.manifest_number)
      numbers.push(...page)
      if (page.length < pageSize) break
      from += pageSize
    }

    return buildNextManifestNumber(numbers, datePrefix)
  } catch (err) {
    console.error('Error fetching manifest numbers:', err)
    throw err
  }
}

function isManifestNumberConflict(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  const candidate = error as { code?: unknown; message?: unknown }
  return candidate.code === '23505'
    && typeof candidate.message === 'string'
    && candidate.message.includes('trip_manifests_manifest_number_key')
}

const EMPTY_MANIFEST = (): TripManifest => ({
  manifest_number: '',
  manifest_date: new Date().toISOString().split('T')[0],
  driver_name: '',
  plate_no: '',
  trucker: '',
  truck_type: '',
  time_start: '',
  time_end: '',
  status: 'draft',
  items: [],
})

// ── Small shared nav pieces ─────────────────────────────────────────────────

function NavIconButton({
  onClick, title, href, children,
}: { onClick?: () => void; title?: string; href?: string; children: React.ReactNode }) {
  const className =
    "p-2 rounded-full transition-colors flex-shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#9d7bf8]"
  const handlers = {
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
      e.currentTarget.style.backgroundColor = C.surfaceHover
      const svg = e.currentTarget.querySelector('svg') as SVGElement | null
      if (svg) svg.style.color = 'white'
    },
    onMouseLeave: (e: React.MouseEvent<HTMLElement>) => {
      e.currentTarget.style.backgroundColor = 'transparent'
      const svg = e.currentTarget.querySelector('svg') as SVGElement | null
      if (svg) svg.style.color = C.textSub
    },
  }
  if (href) {
    return (
      <Link href={href} className={className} style={{ color: C.textSub }} title={title} {...handlers}>
        {children}
      </Link>
    )
  }
  return (
    <button onClick={onClick} className={className} style={{ color: C.textSub }} title={title} {...handlers}>
      {children}
    </button>
  )
}

function NavChip({
  icon, label, value, tone = 'default',
}: { icon: React.ReactNode; label: string; value: string; tone?: 'default' | 'accent' }) {
  const tint = tone === 'accent' ? C.accent : C.textSub
  return (
    <div
      className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full flex-shrink-0"
      style={{
        border: `1px solid ${tone === 'accent' ? `${tint}40` : C.border}`,
        background: tone === 'accent' ? C.accentGlow : 'transparent',
      }}
    >
      <span style={{ color: tint }}>{icon}</span>
      <span className="text-[10px] uppercase tracking-[0.15em] font-bold" style={{ color: tint }}>{label}</span>
      <span className="text-[11px] tabular-nums font-semibold" style={{ color: C.textPrimary }}>{value}</span>
    </div>
  )
}

export default function TripManifestForm({ role }: { role?: string }) {
  const isViewer = role?.toLowerCase() === 'viewer'

  const [currentStep, setCurrentStep]             = useState<Step>(1)
  const [manifest, setManifest]                   = useState<TripManifest>(EMPTY_MANIFEST())
  const [barcodeInput, setBarcodeInput]           = useState('')
  const [scanningDocument, setScanningDocument]   = useState(false)
  const barcodeInputRef                           = useRef<HTMLInputElement>(null)
  const [activeTab, setActiveTab]                 = useState<'create' | 'saved' | 'analytics'>(isViewer ? 'saved' : 'create')
  const [showViewModal, setShowViewModal]         = useState(false)
  const [viewingManifest, setViewingManifest]     = useState<TripManifest | null>(null)
  const [editingManifestId, setEditingManifestId] = useState<string | null>(null)
  const [isEditMode, setIsEditMode]               = useState(false)
  const [showManualEntryModal, setShowManualEntryModal] = useState(false)
  const [pendingDocument, setPendingDocument]     = useState<{ documentNumber: string; quantity: number; cbm?: number; materialCounts?: Record<string, number> } | null>(null)
  const [sidebarOpen, setSidebarOpen]             = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed]   = useState(true)
  const [navigationHidden, setNavigationHidden]   = useState(false)
  const handleSavedContentNotScrollable = useCallback(() => setNavigationHidden(false), [])
  const scrollPositionsRef = useRef(new WeakMap<
    HTMLElement,
    { scrollTop: number; clientHeight: number; scrollHeight: number; direction: -1 | 0 | 1; distance: number }
  >())

  const handleContentScroll = (event: React.UIEvent<HTMLElement>) => {
    if (sidebarOpen) {
      setNavigationHidden(false)
      return
    }

    const target = event.target
    if (!(target instanceof HTMLElement)) return

    if (target.closest('[data-navigation-scroll-exempt]')) {
      setNavigationHidden(false)
      return
    }

    if (target.scrollHeight <= target.clientHeight + 1) {
      scrollPositionsRef.current.delete(target)
      setNavigationHidden(false)
      return
    }

    const currentScrollTop = target.scrollTop
    let scrollState = scrollPositionsRef.current.get(target)
    if (!scrollState) {
      scrollState = {
        scrollTop: 0,
        clientHeight: target.clientHeight,
        scrollHeight: target.scrollHeight,
        direction: 0,
        distance: 0,
      }
      scrollPositionsRef.current.set(target, scrollState)
    }

    const previousScrollTop = scrollState.scrollTop
    const previousMaxScrollTop = Math.max(0, scrollState.scrollHeight - scrollState.clientHeight)
    const currentMaxScrollTop = Math.max(0, target.scrollHeight - target.clientHeight)
    const isAtBottom =
      currentMaxScrollTop > 1 && currentScrollTop >= currentMaxScrollTop - 1
    const delta = currentScrollTop - previousScrollTop
    scrollState.scrollTop = currentScrollTop
    const geometryChanged =
      scrollState.clientHeight !== target.clientHeight ||
      scrollState.scrollHeight !== target.scrollHeight
    scrollState.clientHeight = target.clientHeight
    scrollState.scrollHeight = target.scrollHeight

    if (geometryChanged) {
      scrollState.direction = 0
      scrollState.distance = 0
      const clampedAtBottom =
        currentMaxScrollTop < previousMaxScrollTop &&
        previousScrollTop >= previousMaxScrollTop - 1 &&
        currentScrollTop >= currentMaxScrollTop - 1
      if (!isAtBottom && (currentScrollTop <= 8 || (delta < 0 && !clampedAtBottom))) {
        setNavigationHidden(false)
      }
      return
    }

    if (delta === 0) return

    if (currentScrollTop <= 8 && !isAtBottom) {
      scrollState.direction = 0
      scrollState.distance = 0
      setNavigationHidden(false)
      return
    }

    const direction: -1 | 1 = delta > 0 ? 1 : -1
    if (direction < 0) {
      if (isAtBottom) {
        scrollState.direction = 0
        scrollState.distance = 0
        return
      }

      scrollState.distance = scrollState.direction === direction
        ? scrollState.distance + Math.abs(delta)
        : Math.abs(delta)
      scrollState.direction = direction
      if (scrollState.distance < 12) return

      scrollState.distance = 0
      setNavigationHidden(false)
      return
    }

    scrollState.distance = scrollState.direction === direction
      ? scrollState.distance + Math.abs(delta)
      : Math.abs(delta)
    scrollState.direction = direction

    if (scrollState.distance < 24) return

    scrollState.distance = 0
    setNavigationHidden(true)
  }

  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info'; show: boolean }>({
    message: '', type: 'info', show: false,
  })

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type, show: true })
    setTimeout(() => setToast({ message: '', type: 'info', show: false }), 3000)
  }

  const [confirmModal, setConfirmModal] = useState<{
    show: boolean; title: string; message: string
    onConfirm: () => void; onCancel: () => void
  }>({ show: false, title: '', message: '', onConfirm: () => {}, onCancel: () => {} })

  const showConfirmation = (title: string, message: string, onConfirm: () => void) => {
    setConfirmModal({
      show: true, title, message, onConfirm,
      onCancel: () => setConfirmModal(prev => ({ ...prev, show: false })),
    })
  }

  const {
    isLoading, savedManifests, loadManifests,
    saveManifest: saveManifestService, deleteManifest, lookupDocument,
  } = useTripManifest()

  const [showDownloadModal, setShowDownloadModal]             = useState(false)
  const [selectedDownloadType, setSelectedDownloadType]       = useState<DownloadType>('pdf-detailed')
  const [pendingManifestForDownload, setPendingManifestForDownload] = useState<TripManifest | null>(null)

  const openDownloadModal = (m: TripManifest) => {
    setPendingManifestForDownload(m)
    setSelectedDownloadType('pdf-detailed')
    setShowDownloadModal(true)
  }

  // ── Download handler ──────────────────────────────────────────────────────
  // IMPORTANT: window.open must be called SYNCHRONOUSLY (before any await)
  // or the browser blocks it as a popup. For the detailed PDF we open the
  // window first, write a loading screen, then fill it after the fetch.

  const handleConfirmDownload = () => {
    if (!pendingManifestForDownload || !selectedDownloadType) return

    setShowDownloadModal(false)

    const manifest = pendingManifestForDownload

    if (selectedDownloadType === 'pdf') {
      TripManifestPDFGenerator.generatePDF(manifest)
        .then(() => showToast('Download started!', 'success'))
        .catch(err => {
          console.error('PDF error:', err)
          showToast('Failed to generate PDF', 'error')
        })
    }

    else if (selectedDownloadType === 'pdf-detailed') {
      // Open window NOW (sync) so the browser doesn't block it
      const printWindow = window.open('', '', 'width=1200,height=800')
      if (!printWindow) {
        showToast('Pop-up blocked — allow pop-ups and try again', 'error')
        return
      }
      // Show loading state immediately
      printWindow.document.write(`
        <!DOCTYPE html><html><head><title>Loading…</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { 
            display: flex;
            align-items: center;
            justify-content: center;
            height: 100vh;
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            background: #fff;
            color: #222;
          }
          .loading-container {
            text-align: center;
            padding: 32px;
          }
          .spinner {
            width: 32px;
            height: 32px;
            border: 3px solid #e5e5e5;
            border-top-color: #222;
            border-radius: 50%;
            animation: spin 0.9s linear infinite;
            margin: 0 auto 16px;
          }
          @keyframes spin { to { transform: rotate(360deg) } }
          .loading-text {
            font-size: 16px;
            font-weight: 600;
            margin-bottom: 8px;
          }
          .loading-subtext {
            font-size: 13px;
            color: #666;
          }
        </style></head>
        <body>
          <div class="loading-container">
            <div class="spinner"></div>
            <div class="loading-text">Generating PDF</div>
            <div class="loading-subtext">Please wait...</div>
          </div>
        </body></html>`)

      // Now do the async work and fill the window when ready
      TripManifestPDFGenerator.generateDetailedPDF(manifest, printWindow)
        .then(() => showToast('Detailed PDF ready!', 'success'))
        .catch(err => {
          console.error('Detailed PDF error:', err)
          printWindow.close()
          showToast('Failed to generate detailed PDF', 'error')
        })
    }

    else if (selectedDownloadType === 'excel') {
      TripManifestExcelGenerator.generateExcel(manifest)
      showToast('Download started!', 'success')
    }

    else if (selectedDownloadType === 'both') {
      TripManifestExcelGenerator.generateExcel(manifest)
      TripManifestPDFGenerator.generatePDF(manifest)
        .then(() => showToast('Downloads started!', 'success'))
        .catch(err => {
          console.error('PDF error:', err)
          showToast('Excel download started, but PDF generation failed', 'error')
        })
    }

    setPendingManifestForDownload(null)
    setSelectedDownloadType('pdf-detailed')
  }

  useEffect(() => {
    loadManifests()
    fetchNextManifestNumber().then(nextNumber => {
      setManifest(prev => ({ ...prev, manifest_number: prev.manifest_number || nextNumber }))
    }).catch(() => {
      showToast('Could not generate the next manifest number. Please try again.', 'error')
    })
  }, [])

  useEffect(() => {
    if (currentStep === 2 && barcodeInputRef.current) barcodeInputRef.current.focus()
  }, [currentStep])

  const searchDocument = async (documentNumber: string): Promise<Array<{ documentNumber: string; shipToName: string; quantity: number; cbm?: number; materialCounts?: Record<string, number> }> | null> => {
    if (!documentNumber || documentNumber.length < 1) return null
    try {
      const response = await fetch(`/api/documents/search?query=${encodeURIComponent(documentNumber)}`)
      if (!response.ok) throw new Error('Search request failed')
      const { results } = await response.json()
      return results?.length ? results : []
    } catch {
      return []
    }
  }

  const addDocumentWithManualShipTo = (shipToName: string) => {
    if (!pendingDocument) return
    const newItem: ManifestItem = {
      item_number: manifest.items.length + 1,
      document_number: pendingDocument.documentNumber,
      ship_to_name: shipToName,
      total_quantity: pendingDocument.quantity,
      actual_qty_dispatch: pendingDocument.quantity,
      actual_qty_by_material: pendingDocument.materialCounts,
      total_cbm: pendingDocument.cbm || 0,
    }
    setManifest({ ...manifest, items: [...manifest.items, newItem] })
    showToast(`Document ${pendingDocument.documentNumber} added`, 'success')
    setPendingDocument(null)
  }

  const handleBarcodeInput = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    const barcode = barcodeInput.trim()
    if (!barcode) return
    setScanningDocument(true)
    try {
      const doc = await lookupDocument(barcode)
      if (doc) {
        const exists = manifest.items.some(item => item.document_number === doc.document_number)
        if (exists) {
          showToast(`Document ${doc.document_number} already added`, 'error')
          setBarcodeInput('')
        } else {
          const normalizedShipTo = (doc.ship_to_name || '').trim().toLowerCase()
          if (normalizedShipTo === 'n/a' || normalizedShipTo === 'na' || normalizedShipTo === '') {
            setPendingDocument({
              documentNumber: doc.document_number,
              quantity: doc.total_quantity || 0,
              cbm: doc.total_cbm || 0,
              materialCounts: doc.material_counts,
            })
            setShowManualEntryModal(true)
            setBarcodeInput('')
          } else {
            setManifest({
              ...manifest,
              items: [...manifest.items, {
                item_number: manifest.items.length + 1,
                document_number: doc.document_number,
                ship_to_name: doc.ship_to_name || 'N/A',
                total_quantity: doc.total_quantity || 0,
                actual_qty_dispatch: doc.total_quantity || 0,
                actual_qty_by_material: doc.material_counts,
                total_cbm: doc.total_cbm || 0,
              }],
            })
            showToast(`Document ${doc.document_number} added (CBM: ${(doc.total_cbm || 0).toFixed(4)})`, 'success')
            setBarcodeInput('')
          }
        }
      } else {
        showToast(`No data found for: ${barcode}`, 'error')
        setBarcodeInput('')
      }
    } catch {
      showToast('Error scanning document', 'error')
      setBarcodeInput('')
    } finally {
      setScanningDocument(false)
      setTimeout(() => barcodeInputRef.current?.focus(), 100)
    }
  }

  const removeItem = (index: number) => {
    const updatedItems = manifest.items.filter((_, i) => i !== index)
    updatedItems.forEach((item, i) => { item.item_number = i + 1 })
    setManifest({ ...manifest, items: updatedItems })
  }

  const resetForm = async () => {
    let nextNumber = ''
    try {
      nextNumber = await fetchNextManifestNumber()
    } catch {
      showToast('Could not generate the next manifest number. Please try again.', 'error')
    }
    setManifest({ ...EMPTY_MANIFEST(), manifest_number: nextNumber })
    setBarcodeInput('')
    setCurrentStep(1)
    setEditingManifestId(null)
    setIsEditMode(false)
    loadManifests()
  }

  const handleEditManifest = async (manifestToEdit: TripManifest) => {
    try {
      setManifest({
        ...manifestToEdit,
        items: manifestToEdit.items || [],
        time_start: manifestToEdit.time_start || '',
        time_end: manifestToEdit.time_end || '',
      })
      setEditingManifestId(manifestToEdit.id || null)
      setIsEditMode(true)
      setCurrentStep(1)
      setNavigationHidden(false)
      setActiveTab('create')
      showToast('Manifest loaded for editing', 'info')
    } catch {
      showToast('Failed to load manifest for editing', 'error')
    }
  }

  const saveManifest = async () => {
    try {
      let manifestToSave = manifest
      if (isEditMode && editingManifestId) {
        const response = await fetch(`/api/trip-manifest/${editingManifestId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(manifest),
        })
        if (!response.ok) throw new Error('Failed to update manifest')
        showToast('Manifest updated!', 'success')
      } else {
        try {
          await saveManifestService(manifestToSave)
        } catch (error) {
          if (!isManifestNumberConflict(error)) throw error

          manifestToSave = {
            ...manifestToSave,
            manifest_number: await fetchNextManifestNumber(),
          }
          await saveManifestService(manifestToSave)
          setManifest(manifestToSave)
        }
        showToast('Manifest saved!', 'success')
      }
      openDownloadModal(manifestToSave)
      await resetForm()
      setNavigationHidden(false)
      setActiveTab('saved')
    } catch (error) {
      console.error('Error saving manifest:', error)
      showToast('Error saving manifest', 'error')
    }
  }

  const canProceedToStep2 = () => !!(manifest.driver_name && manifest.plate_no && manifest.trucker && manifest.time_start)
  const canProceedToStep3 = () => manifest.items.length > 0

  const handleDeleteManifest = async (manifestId: string) => {
    if (!manifestId) { showToast('Invalid manifest ID', 'error'); return }
    showConfirmation(
      'Delete Manifest',
      'Are you sure you want to delete this manifest? This cannot be undone.',
      async () => {
        try {
          await deleteManifest(manifestId)
          showToast('Manifest deleted!', 'success')
          await loadManifests()
          if (!isEditMode) {
            const nextNumber = await fetchNextManifestNumber()
            setManifest(prev => ({ ...prev, manifest_number: nextNumber }))
          }
        } catch {
          showToast('Error deleting manifest.', 'error')
        }
      }
    )
  }

  const grandTotalCBM = manifest.items.reduce((sum, item) => sum + (item.total_cbm || 0), 0)

  const toastIcon = toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" />
    : toast.type === 'error' ? <AlertCircle className="w-4 h-4" />
    : <Info className="w-4 h-4" />
  const toastColor = toast.type === 'success' ? C.lime : toast.type === 'error' ? C.danger : C.accent

  return (
    <div className="h-screen flex flex-col overflow-hidden" style={{ backgroundColor: C.bg }}>

      {/* Local keyframes for the toast's entrance — no animation lib needed */}
      <style>{`
        @keyframes tmToastIn {
          from { opacity: 0; transform: translateY(10px) scale(0.98); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>

      {/* ── Nav ── */}
      <nav
  className={`relative flex-shrink-0 z-[60] flex items-center px-5 sm:px-4 gap-2 sm:gap-4 overflow-hidden transition-[height,opacity,border-color,box-shadow] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
    navigationHidden
      ? 'h-0 opacity-0 pointer-events-none'
      : 'h-[73px] opacity-100'
  }`}
  style={{
    background: C.bg,
    borderBottom: `1px solid ${navigationHidden ? 'transparent' : C.divider}`,
    boxShadow: navigationHidden ? 'none' : '0 1px 0 rgba(0,0,0,0.35)'
  }}
>
  {/* Mobile menu button */}
  <div className="lg:hidden">
    <NavIconButton onClick={() => setSidebarOpen(!sidebarOpen)}>
      <Menu className="w-4 h-4 transition-colors" />
    </NavIconButton>
  </div>

  {/* Home */}
  <NavIconButton href="/" title="Home">
    <Home className="w-4 h-4 transition-colors" />
  </NavIconButton>

        <div className="w-px h-4 flex-shrink-0 hidden sm:block" style={{ backgroundColor: C.divider }} />

        <div className="flex items-center gap-3 flex-shrink-0">
          <img src="/sf-light.png" alt="SF Express" className="h-5 sm:h-6 w-auto" />
          <div className="w-px h-4 hidden sm:block" style={{ backgroundColor: C.divider }} />
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] font-bold hidden sm:block" style={{ color: C.textSub }}>Trip Manifest</p>
            <p className="text-[10px] uppercase tracking-[0.2em] font-bold sm:hidden" style={{ color: C.textSub }}>Manifest</p>
          </div>
        </div>

        <div className="flex-1" />

        <div className="flex items-center gap-2 sm:gap-3">
          {activeTab === 'create' && manifest.items.length > 0 && (
            <NavChip
              icon={<Package className="w-3.5 h-3.5" />}
              label="Total CBM"
              value={grandTotalCBM.toFixed(4)}
              tone="accent"
            />
          )}

          {activeTab === 'create' && manifest.manifest_number && (
            <NavChip
              icon={<FileText className="w-3.5 h-3.5" />}
              label="No."
              value={manifest.manifest_number}
            />
          )}

          {isEditMode && (
            <div
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full flex-shrink-0"
              style={{ border: `1px solid ${C.warning}40`, background: C.warningGlow }}
            >
              <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ backgroundColor: C.warning }} />
              <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: C.warning }}>Editing</span>
            </div>
          )}

          <button
            onClick={() => {
              setNavigationHidden(false)
              setActiveTab('analytics')
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[10px] font-bold uppercase tracking-widest transition-all duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#9d7bf8]"
            style={{
              borderColor: activeTab === 'analytics' ? C.accent : C.border,
              color: activeTab === 'analytics' ? C.accent : C.textSub,
              backgroundColor: activeTab === 'analytics' ? C.accentGlow : 'transparent',
              boxShadow: activeTab === 'analytics' ? `0 0 0 1px ${C.accent}20` : 'none',
            }}
            onMouseEnter={e => { if (activeTab !== 'analytics') { e.currentTarget.style.borderColor = C.borderHover; e.currentTarget.style.color = C.textPrimary } }}
            onMouseLeave={e => { if (activeTab !== 'analytics') { e.currentTarget.style.borderColor = C.border; e.currentTarget.style.color = C.textSub } }}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Analytics</span>
          </button>
        </div>
      </nav>

      {/* ── Body ── */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <ManifestTabs
          activeTab={activeTab}
          onTabChange={tab => {
            if (isViewer && tab === 'create') return
            setNavigationHidden(false)
            setActiveTab(tab as 'create' | 'saved' | 'analytics')
            setSidebarCollapsed(true)
          }}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          isCollapsed={sidebarCollapsed}
          isAutoHidden={navigationHidden}
          onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
        />

        <main
          className="flex-1 overflow-y-auto min-h-0 min-w-0 relative scroll-smooth motion-reduce:scroll-auto"
          style={{ backgroundColor: C.bg }}
          onScrollCapture={handleContentScroll}
        >
          {/* Ambient depth — two soft glows instead of the old colorless blur */}
          <div
            className="pointer-events-none fixed top-0 right-0 w-[560px] h-[560px] rounded-full blur-[190px] z-0"
            style={{ background: C.limeGlow  }}
          />
          <div
            className="pointer-events-none fixed bottom-0 left-0 w-[220px] h-[220px] rounded-full blur-[110px] z-0"
            style={{ background: C.limeGlow }}
          />

          <div className="relative z-10 p-5 sm:p-8 lg:p-10 h-full">

            {activeTab === 'create' && !isViewer && (
              <CreateManifestTab
                currentStep={currentStep}
                setCurrentStep={setCurrentStep}
                manifest={manifest}
                setManifest={setManifest}
                barcodeInput={barcodeInput}
                setBarcodeInput={setBarcodeInput}
                scanningDocument={scanningDocument}
                barcodeInputRef={barcodeInputRef}
                isLoading={isLoading}
                isEditMode={isEditMode}
                handleBarcodeInput={handleBarcodeInput}
                removeItem={removeItem}
                canProceedToStep2={canProceedToStep2}
                canProceedToStep3={canProceedToStep3}
                resetForm={resetForm}
                saveManifest={saveManifest}
                showManualEntryModal={showManualEntryModal}
                setShowManualEntryModal={setShowManualEntryModal}
                pendingDocument={pendingDocument}
                setPendingDocument={setPendingDocument}
                addDocumentWithManualShipTo={addDocumentWithManualShipTo}
                searchDocument={searchDocument}
                showToast={showToast}
                grandTotalCBM={grandTotalCBM}
              />
            )}

            {activeTab === 'saved' && (
              <div className="h-full">
                <SavedManifestsTab
                  savedManifests={savedManifests}
                  handleViewManifest={m => { setViewingManifest(m); setShowViewModal(true) }}
                  handleEditManifest={handleEditManifest}
                  handleDownloadManifest={openDownloadModal}
                  handleDeleteManifest={handleDeleteManifest}
                  isViewer={isViewer}
                  onContentNotScrollable={handleSavedContentNotScrollable}
                />
              </div>
            )}

            {activeTab === 'analytics' && (
              <div className="h-full w-full">
                <div className="h-full w-full overflow-y-auto">
                  {savedManifests.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center px-4 py-16">
                      <div
                        className="w-16 h-16 rounded-full flex items-center justify-center mb-6"
                        style={{ background: C.accentGlow, border: `1px solid ${C.accent}30` }}
                      >
                        <TrendingUp className="w-7 h-7" style={{ color: C.accent }} />
                      </div>
                      <p className="text-[10px] uppercase tracking-[0.25em] mb-3 font-bold" style={{ color: C.accent }}>No data yet</p>
                      <h4 className="text-2xl sm:text-3xl mb-3 tracking-tight font-semibold" style={{ color: C.textPrimary }}>Nothing to analyze</h4>
                      <p className="text-sm max-w-sm mb-8 leading-relaxed" style={{ color: C.textSub }}>
                        Save trip manifests to see trends, top destinations, trucker performance, and more.
                      </p>
                      {!isViewer && (
                        <button
                          onClick={() => {
                            setNavigationHidden(false)
                            setActiveTab('create')
                          }}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border text-[10px] font-bold uppercase tracking-widest transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#9d7bf8]"
                          style={{ borderColor: C.border, color: C.textSub }}
                          onMouseEnter={e => { e.currentTarget.style.borderColor = C.accent; e.currentTarget.style.color = C.textPrimary; e.currentTarget.style.background = C.accentGlow }}
                          onMouseLeave={e => { e.currentTarget.style.borderColor = C.border; e.currentTarget.style.color = C.textSub; e.currentTarget.style.background = 'transparent' }}
                        >
                          Create First Manifest
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <OutboundAnalyticsPanel manifests={savedManifests} />
                  )}
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* ── Modals ── */}
      <ViewManifestModal
        isOpen={showViewModal}
        manifest={viewingManifest}
        onClose={() => { setShowViewModal(false); setViewingManifest(null) }}
        onEdit={handleEditManifest}
        onDownloadPDF={openDownloadModal}
      />

      <ConfirmationModal
        isOpen={confirmModal.show}
        title={confirmModal.title}
        message={confirmModal.message}
        onConfirm={() => { confirmModal.onConfirm(); setConfirmModal(prev => ({ ...prev, show: false })) }}
        onCancel={confirmModal.onCancel}
      />

      <DownloadModal
        isOpen={showDownloadModal}
        downloadType={selectedDownloadType}
        onDownloadTypeChange={type => setSelectedDownloadType(type)}
        onConfirm={handleConfirmDownload}
        onClose={() => {
          setShowDownloadModal(false)
          setPendingManifestForDownload(null)
          setSelectedDownloadType('pdf-detailed')
        }}
      />

      {/* ── Toast ── */}
      {toast.show && (
        <div
          className="fixed bottom-6 right-6 px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 z-[100] border"
          style={{
            backgroundColor: C.surface,
            borderColor: `${toastColor}40`,
            animation: 'tmToastIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <span
            className="flex items-center justify-center w-7 h-7 rounded-full flex-shrink-0"
            style={{ color: toastColor, background: `${toastColor}1A` }}
          >
            {toastIcon}
          </span>
          <span className="text-[11px] font-bold uppercase tracking-widest" style={{ color: C.textPrimary }}>{toast.message}</span>
          <button
            onClick={() => setToast(prev => ({ ...prev, show: false }))}
            className="ml-1 p-0.5 rounded-full transition-colors"
            style={{ color: C.textSub }}
            onMouseEnter={e => { e.currentTarget.style.backgroundColor = C.surfaceHover }}
            onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent' }}
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  )
}