'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Barcode, ChevronLeft, ChevronRight, ClipboardList, Home, Menu, X } from 'lucide-react'
import { PickingListMaker } from '@/components/PickingListMaker'
import { SerialListPrinter } from '@/components/excel-uploader'

const C = {
  bg: '#0D1117',
  surface: '#161B22',
  divider: '#21262D',
  border: '#30363D',
  accent: '#9d7bf8',
  lime: '#C1F85C',
  textPrimary: '#C9D1D9',
  textSub: '#8B949E',
  textMuted: '#6E7681',
}

type ToolTab = 'picking' | 'serial'

export function WarehouseDocumentTools({ initialTab = 'picking' }: { initialTab?: ToolTab }) {
  const [activeTab, setActiveTab] = useState<ToolTab>(initialTab)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true)

  const tabs = [
    { id: 'picking' as const, label: 'Picking List', index: '01', icon: ClipboardList },
    { id: 'serial' as const, label: 'Serial List', index: '02', icon: Barcode },
  ]

  const selectTab = (tab: ToolTab) => {
    setActiveTab(tab)
    setSidebarOpen(false)
  }

  return (
    <div className="h-screen flex flex-col overflow-hidden" style={{ background: C.bg }}>
      <nav className="relative z-[60] h-[73px] flex flex-shrink-0 items-center px-5 sm:px-6 gap-3"
        style={{ background: C.bg, borderBottom: `1px solid ${C.divider}`, boxShadow: '0 1px 0 rgba(0,0,0,0.35)' }}>
        <button
          type="button"
          onClick={() => setSidebarOpen(open => !open)}
          className="lg:hidden p-2 rounded-full transition-colors hover:bg-[#21262D]"
          style={{ color: C.textSub }}
          aria-label="Open document tools menu"
        >
          {sidebarOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>

        <Link href="/" className="p-2 rounded-full transition-colors flex-shrink-0 hover:bg-[#21262D]"
          style={{ color: C.textSub }} title="Home">
          <Home className="h-4 w-4" />
        </Link>

        <div className="h-4 w-px flex-shrink-0 hidden sm:block" style={{ background: C.divider }} />
        <div className="flex items-center gap-3 flex-shrink-0">
          <img src="/sf-light.png" alt="SF Express" className="h-5 sm:h-6 w-auto" />
          <div className="h-4 w-px hidden sm:block" style={{ background: C.divider }} />
          <div>
            <p className="hidden sm:block text-[10px] uppercase tracking-[0.2em] font-bold" style={{ color: C.textSub }}>Warehouse Documents</p>
            <p className="sm:hidden text-[10px] uppercase tracking-[0.2em] font-bold" style={{ color: C.textSub }}>Documents</p>
          </div>
        </div>
      </nav>

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <div
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
          className={`fixed inset-0 top-[73px] z-40 bg-black/60 backdrop-blur-md lg:hidden transition-opacity ${sidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        />

        <aside
          className={`fixed left-0 top-[73px] z-50 h-[calc(100dvh-73px)] flex-shrink-0 border-r transition-[width,transform] duration-300 w-60 flex flex-col lg:sticky lg:top-[73px] lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} ${sidebarCollapsed ? 'lg:w-[60px]' : 'lg:w-60'}`}
          style={{ background: C.bg, borderRightColor: C.divider }}
        >
          <nav className="flex-1 py-5 overflow-y-auto overflow-x-hidden">
            {tabs.map(({ id, label, index, icon: Icon }) => {
              const isActive = activeTab === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => selectTab(id)}
                  title={sidebarCollapsed ? label : undefined}
                  className={`relative w-full flex items-center transition-all duration-200 group ${sidebarCollapsed ? 'flex-row gap-4 px-6 py-5 lg:flex-col lg:justify-center lg:gap-1.5 lg:px-0 lg:py-4' : 'flex-row gap-4 px-6 py-5'}`}
                  style={{ color: isActive ? C.textPrimary : C.textSub }}
                >
                  {isActive && <span className={`absolute left-0 top-1/2 h-8 w-px -translate-y-1/2 ${sidebarCollapsed ? 'lg:hidden' : ''}`} style={{ background: C.accent }} />}
                  {isActive && sidebarCollapsed && <span className="hidden lg:block absolute top-0 left-1/2 h-px w-6 -translate-x-1/2" style={{ background: C.accent }} />}

                  <span className={`w-5 flex-shrink-0 text-[11px] font-bold ${sidebarCollapsed ? 'lg:hidden' : ''}`}
                    style={{ color: C.textPrimary }}>
                    {index}
                  </span>
                  <Icon className="h-4 w-4 flex-shrink-0" strokeWidth={1.5} style={{ color: isActive ? C.lime : C.textSub }} />
                  {sidebarCollapsed && <span className="hidden lg:block text-[10px] font-bold tracking-widest" style={{ color: C.textPrimary }}>{index}</span>}
                  <span className={`text-[13px] font-semibold ${sidebarCollapsed ? 'lg:hidden' : ''}`} style={{ color: C.textPrimary }}>{label}</span>

                  {sidebarCollapsed && (
                    <div className="hidden lg:block absolute left-14 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none text-[11px] z-50 shadow-2xl"
                      style={{ background: C.surface, border: `1px solid ${C.divider}`, color: C.textPrimary }}>
                      {label}
                    </div>
                  )}
                </button>
              )
            })}
          </nav>

          <div className="flex-shrink-0 border-t p-3" style={{ borderTopColor: C.divider }}>
            <button
              type="button"
              onClick={() => setSidebarCollapsed(value => !value)}
              className="hidden lg:flex w-full items-center justify-center rounded-full p-2.5 transition-colors hover:bg-[#21262D]"
              style={{ color: C.textMuted }}
              title={sidebarCollapsed ? 'Maximize tabs' : 'Minimize tabs'}
              aria-label={sidebarCollapsed ? 'Maximize tabs' : 'Minimize tabs'}
            >
              {sidebarCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
            </button>
          </div>
        </aside>

        <main className="relative min-w-0 flex-1 overflow-hidden min-h-0" style={{ background: C.bg }}>
          <div className="pointer-events-none fixed right-0 top-0 h-[560px] w-[560px] rounded-full blur-[190px]" style={{ background: 'rgba(193,248,92,0.025)' }} />
          <div className="relative z-10 h-full p-4 sm:p-6 lg:p-8">
            <div className={activeTab === 'picking' ? 'h-full' : 'hidden h-full'} aria-hidden={activeTab !== 'picking'}>
              <PickingListMaker embedded />
            </div>
            <div className={activeTab === 'serial' ? 'h-full' : 'hidden h-full'} aria-hidden={activeTab !== 'serial'}>
              <SerialListPrinter embedded />
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
