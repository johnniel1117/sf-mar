'use client'

import { type FormEvent, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Check, ChevronLeft, ChevronRight, Edit, Home, Plus, Search, Save, Tags, Trash2, X,
} from 'lucide-react'
import {
  createProductMaterialMapping,
  deleteProductMaterialMapping,
  updateProductMaterialMapping,
  type MaterialMappingInput,
  type ProductMaterialMapping,
} from '@/lib/actions/material-mappings'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

const PAGE_SIZE = 30

const C = {
  bg: '#0D1117',
  surface: '#161B22',
  border: '#30363D',
  divider: '#21262D',
  accent: '#9d7bf8',
  amber: '#C1F85C',
  textPrimary: '#C9D1D9',
  textSilver: '#B1BAC4',
  textSub: '#8B949E',
  textMuted: '#6E7681',
  inputFocus: '#1F6FEB',
}

interface CategoryMappingManagerProps {
  initialMappings: ProductMaterialMapping[]
}

function parseCbm(value: string): number | null {
  if (!value.trim()) return null
  const cbm = Number(value)
  if (!Number.isFinite(cbm) || cbm < 0) throw new Error('CBM must be a non-negative number or blank.')
  return cbm
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.'
}

export function CategoryMappingManager({ initialMappings }: CategoryMappingManagerProps) {
  const [mappings, setMappings] = useState(initialMappings)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [editingCode, setEditingCode] = useState<string | null>(null)
  const [draft, setDraft] = useState<ProductMaterialMapping | null>(null)
  const [adding, setAdding] = useState(false)
  const [newMapping, setNewMapping] = useState<MaterialMappingInput>({
    material_code: '',
    model: '',
    category: '',
    cbm: null,
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pendingDelete, setPendingDelete] = useState<ProductMaterialMapping | null>(null)

  const filteredMappings = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return mappings
    return mappings.filter(({ material_code, model, category }) =>
      `${material_code} ${model} ${category}`.toLowerCase().includes(term),
    )
  }, [mappings, search])

  const pageCount = Math.max(1, Math.ceil(filteredMappings.length / PAGE_SIZE))
  const visibleMappings = filteredMappings.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)

  function showError(value: unknown) {
    setNotice('')
    setError(errorMessage(value))
  }

  async function saveEdit() {
    if (!draft || !editingCode) return
    setBusy(true)
    setError('')
    setNotice('')

    try {
      const input: MaterialMappingInput = {
        material_code: editingCode,
        model: draft.model,
        category: draft.category,
        cbm: draft.cbm,
      }
      await updateProductMaterialMapping(editingCode, input)
      setMappings((current) => current.map((item) =>
        item.material_code === editingCode ? { ...item, ...input } : item,
      ))
      setEditingCode(null)
      setDraft(null)
      setNotice(`Saved ${editingCode}.`)
    } catch (saveError) {
      showError(saveError)
    } finally {
      setBusy(false)
    }
  }

  async function addMapping(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')

    try {
      const input = {
        ...newMapping,
        material_code: newMapping.material_code.trim().toUpperCase(),
        cbm: newMapping.cbm,
      }
      await createProductMaterialMapping(input)
      setMappings((current) => [...current, input].sort((a, b) => a.material_code.localeCompare(b.material_code)))
      setNewMapping({ material_code: '', model: '', category: '', cbm: null })
      setAdding(false)
      setPage(0)
      setNotice(`Added ${input.material_code}.`)
    } catch (addError) {
      showError(addError)
    } finally {
      setBusy(false)
    }
  }

  async function removeMapping(mapping: ProductMaterialMapping) {
    setBusy(true)
    setError('')
    setNotice('')

    try {
      await deleteProductMaterialMapping(mapping.material_code)
      setMappings((current) => current.filter((item) => item.material_code !== mapping.material_code))
      setNotice(`Deleted ${mapping.material_code}.`)
      setPendingDelete(null)
    } catch (deleteError) {
      showError(deleteError)
    } finally {
      setBusy(false)
    }
  }

  function startEdit(mapping: ProductMaterialMapping) {
    setEditingCode(mapping.material_code)
    setDraft({ ...mapping })
    setError('')
    setNotice('')
  }

  function updateDraft<K extends keyof ProductMaterialMapping>(
    key: K,
    value: ProductMaterialMapping[K],
  ) {
    setDraft((current) => current ? { ...current, [key]: value } : current)
  }

  const inputClass =
    'w-full h-9 rounded-[10px] border bg-transparent px-3 text-[13px] text-white outline-none transition-colors focus:border-[#1F6FEB]'
  const buttonClass =
    'inline-flex items-center justify-center gap-1.5 border px-3 py-2 text-[10px] font-bold uppercase tracking-widest transition-all disabled:cursor-not-allowed disabled:opacity-30'

  return (
    <main className="flex h-screen flex-col overflow-hidden bg-[#0D1117] text-[#C9D1D9]">
      <nav
        className="relative z-[60] flex h-16 flex-shrink-0 items-center gap-3 px-4 sm:px-6 sm:gap-4"
        style={{ background: C.bg, borderBottom: `1px solid ${C.divider}` }}
      >
        <Link
          href="/"
          className="flex-shrink-0 rounded-full p-2 transition-colors hover:bg-[#21262D]"
          style={{ color: C.textSub }}
          title="Home"
        >
          <Home className="h-4 w-4" />
        </Link>
        <div className="hidden h-4 w-px flex-shrink-0 sm:block" style={{ backgroundColor: C.divider }} />
        <div className="flex flex-shrink-0 items-center gap-3">
          <img src="/sf-light.png" alt="SF Express" className="h-5 w-auto" />
          <div className="hidden h-4 w-px sm:block" style={{ backgroundColor: C.divider }} />
          <p className="hidden text-xs font-semibold sm:block" style={{ color: C.textSub }}>
            Category Mapping
          </p>
        </div>
        <div className="flex-1" />
      </nav>

      <div className="min-h-0 flex-1 p-4 sm:p-6">
        <section
          className="flex h-full w-full flex-col overflow-hidden rounded-2xl border"
          style={{ background: C.bg, borderColor: C.divider }}
        >
        <div className="z-30 flex-shrink-0" style={{ background: C.bg }}>
          <div className="flex flex-col items-start justify-between gap-5 border-b px-5 pb-4 pt-5 sm:flex-row sm:items-center sm:px-8 sm:pt-6" style={{ borderColor: C.divider }}>
            <div className="min-w-0">
              <div className="mb-2 flex items-center gap-2.5">
                {/* <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-50" style={{ background: C.accent }} />
                  <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: C.accent }} />
                </span>
                <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-white">Product Data</p> */}
              </div>
              <h1 className="text-[clamp(1.6rem,4vw,2.6rem)] font-bold leading-[0.93] tracking-tight" style={{ color: C.amber, fontFamily: 'var(--font-bricolage)' }}>
                {mappings.length} mapping{mappings.length !== 1 ? 's' : ''}
              </h1>
              <p className="mt-2 text-[12px]" style={{ color: C.textSilver }}>
                Category &amp; CBM · SF Express Cebu Warehouse
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setAdding((current) => !current)
                setError('')
                setNotice('')
              }}
              className={`${buttonClass} w-full border-transparent text-black hover:opacity-80 sm:w-auto`}
              style={{ background: C.amber }}
            >
              {adding ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {adding ? 'Cancel' : 'Add Mapping'}
            </button>
          </div>

          <div className="flex min-w-0 items-center gap-3 border-b px-5 py-2 sm:px-8" style={{ borderColor: C.divider }}>
            <label className="relative flex h-9 min-w-0 flex-1 items-center overflow-hidden rounded-[10px] border transition-colors" style={{ background: C.bg, borderColor: C.border }}>
              <Search className="absolute left-3 h-3.5 w-3.5" style={{ color: C.textSilver }} />
              <input
                type="text"
                value={search}
                placeholder="Search material number, model, or category..."
                onChange={(event) => {
                  setSearch(event.target.value)
                  setPage(0)
                }}
                className="h-full w-full bg-transparent pl-9 pr-9 text-[13px] text-white outline-none placeholder:text-[#6E7681]"
                style={{ caretColor: C.inputFocus }}
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearch('')
                    setPage(0)
                  }}
                  className="absolute right-2 flex h-6 w-6 items-center justify-center rounded-full transition-colors hover:bg-[#21262D]"
                  style={{ color: C.textMuted }}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </label>
            <p className="hidden flex-shrink-0 text-[11px] font-bold uppercase tracking-widest sm:block" style={{ color: C.textMuted }}>
              {filteredMappings.length.toLocaleString()} records
            </p>
          </div>
        </div>

        {error && (
          <p role="alert" className="mx-5 mt-3 flex-shrink-0 border px-4 py-3 text-[12px]" style={{ borderColor: 'rgba(248,81,73,0.4)', background: 'rgba(248,81,73,0.1)', color: '#FF7B72' }}>
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="mx-5 mt-3 flex-shrink-0 border px-4 py-3 text-[12px]" style={{ borderColor: 'rgba(63,185,80,0.4)', background: 'rgba(63,185,80,0.1)', color: '#56D364' }}>
            {notice}
          </p>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto">
          {adding && (
            <form onSubmit={addMapping} className="mx-5 my-4 grid gap-3 border p-4 sm:mx-8 sm:grid-cols-2 lg:grid-cols-[1fr_1.3fr_1fr_110px_auto]" style={{ background: C.surface, borderColor: C.divider }}>
              <input
                className={inputClass}
                style={{ borderColor: C.border, color: C.textPrimary }}
                value={newMapping.material_code}
                placeholder="Material number"
                required
                onChange={(event) => setNewMapping((current) => ({ ...current, material_code: event.target.value }))}
              />
              <input
                className={inputClass}
                style={{ borderColor: C.border, color: C.textPrimary }}
                value={newMapping.model}
                placeholder="Material model"
                required
                onChange={(event) => setNewMapping((current) => ({ ...current, model: event.target.value }))}
              />
              <input
                className={inputClass}
                style={{ borderColor: C.border, color: C.textPrimary }}
                value={newMapping.category}
                placeholder="Category"
                required
                onChange={(event) => setNewMapping((current) => ({ ...current, category: event.target.value }))}
              />
              <input
                className={inputClass}
                style={{ borderColor: C.border, color: C.textPrimary }}
                type="number"
                min="0"
                step="0.001"
                value={newMapping.cbm ?? ''}
                placeholder="CBM"
                onChange={(event) => {
                  try {
                    setNewMapping((current) => ({ ...current, cbm: parseCbm(event.target.value) }))
                    setError('')
                  } catch (parseError) {
                    showError(parseError)
                  }
                }}
              />
              <button type="submit" disabled={busy} className={`${buttonClass} border-transparent text-black hover:opacity-80`} style={{ background: C.amber }}>
                <Save className="h-3.5 w-3.5" />
                {busy ? 'Saving...' : 'Save New'}
              </button>
            </form>
          )}

          <div className="overflow-x-auto">
            <div className="min-w-[980px]">
              {filteredMappings.length > 0 && (
                <div className="grid grid-cols-[40px_minmax(170px,1.15fr)_minmax(180px,1.35fr)_minmax(140px,1fr)_100px_150px] items-center gap-3 border-b px-5 py-3 text-[10px] font-bold uppercase tracking-widest sm:px-8" style={{ background: C.bg, borderColor: C.divider, color: C.textSilver }}>
                  <span>No.</span>
                  <span>Material number</span>
                  <span>Model</span>
                  <span>Category</span>
                  <span className="text-right">CBM</span>
                  <span className="text-right">Actions</span>
                </div>
              )}

              {visibleMappings.map((mapping, index) => {
                const isEditing = editingCode === mapping.material_code && draft !== null
                return (
                  <div
                    key={mapping.material_code}
                    className={`group border-b transition-colors duration-150 ${isEditing ? 'bg-[#21262D]' : 'hover:bg-[#21262D]'}`}
                    style={{ borderColor: C.divider }}
                  >
                    <div className="grid grid-cols-[40px_minmax(170px,1.15fr)_minmax(180px,1.35fr)_minmax(140px,1fr)_100px_150px] items-center gap-3 px-5 py-4 sm:px-8">
                      <span className="text-[11px] font-bold tabular-nums" style={{ color: C.textMuted }}>
                        {String(page * PAGE_SIZE + index + 1).padStart(2, '0')}
                      </span>
                      <span className="truncate font-mono text-[12px] font-bold" style={{ color: C.textPrimary }}>
                        {mapping.material_code}
                      </span>
                      <span className="min-w-0">
                        {isEditing ? (
                          <input
                            className={inputClass}
                            style={{ borderColor: C.border, color: C.textPrimary }}
                            value={draft.model}
                            onChange={(event) => updateDraft('model', event.target.value)}
                          />
                        ) : (
                          <span className="block truncate text-[13px] font-semibold" style={{ color: C.textPrimary }}>{mapping.model}</span>
                        )}
                      </span>
                      <span className="min-w-0">
                        {isEditing ? (
                          <input
                            className={inputClass}
                            style={{ borderColor: C.border, color: C.textPrimary }}
                            value={draft.category}
                            onChange={(event) => updateDraft('category', event.target.value)}
                          />
                        ) : (
                          <span className="block truncate text-[12px]" style={{ color: C.textSilver }}>{mapping.category}</span>
                        )}
                      </span>
                      <span className="text-right text-[12px] font-bold tabular-nums" style={{ color: C.textPrimary }}>
                        {isEditing ? (
                          <input
                            className={`${inputClass} text-right`}
                            style={{ borderColor: C.border, color: C.textPrimary }}
                            type="number"
                            min="0"
                            step="0.001"
                            value={draft.cbm ?? ''}
                            placeholder="—"
                            onChange={(event) => {
                              try {
                                updateDraft('cbm', parseCbm(event.target.value))
                                setError('')
                              } catch (parseError) {
                                showError(parseError)
                              }
                            }}
                          />
                        ) : mapping.cbm === null ? '—' : mapping.cbm.toFixed(3)}
                      </span>
                      <span className="flex justify-end gap-2">
                        {isEditing ? (
                          <>
                           <button
                              type="button"
                              disabled={busy}
                              onClick={() => { setEditingCode(null); setDraft(null) }}
                              className={`${buttonClass} hover:text-white`}
                              style={{ background: '#FFFFFF', borderColor: '#FFFFFF', color: '#0D1117' }}
                            >
                              Cancel
                            </button>

                            <button
                              type="button"
                              disabled={busy}
                              onClick={saveEdit}
                              className={`${buttonClass} border-transparent text-black hover:opacity-80`}
                              style={{ background: C.amber }}
                            >
                              <Check className="h-3.5 w-3.5" />
                              Save
                            </button>
                           
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={busy || editingCode !== null}
                              onClick={() => startEdit(mapping)}
                              className={`${buttonClass} hover:opacity-80`}
                              style={{ background: '#FFFFFF', borderColor: '#FFFFFF', color: '#0D1117' }}
                            >
                              <Edit className="h-3.5 w-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${mapping.material_code}`}
                              disabled={busy || editingCode !== null}
                              onClick={() => setPendingDelete(mapping)}
                              className={`${buttonClass} px-2 hover:opacity-80`}
                              style={{ background: '#F85149', borderColor: '#F85149', color: '#FFFFFF' }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                )
              })}

              {visibleMappings.length === 0 && (
                <div className="flex flex-col items-center justify-center gap-4 px-8 py-20 text-center">
                  <Tags className="h-8 w-8" style={{ color: C.textMuted }} />
                  <div>
                    <p className="text-base font-bold" style={{ color: C.textSilver }}>
                      {mappings.length === 0 ? 'No product mappings yet' : 'No results found'}
                    </p>
                    <p className="mt-1 max-w-xs text-[12px]" style={{ color: C.textMuted }}>
                      {mappings.length === 0 ? 'Add a mapping to get started.' : 'Try adjusting your search.'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <footer className="flex flex-shrink-0 items-center justify-between gap-3 border-t px-5 py-4 sm:px-8" style={{ borderColor: C.divider }}>
          <p className="text-[11px] font-bold uppercase tracking-widest tabular-nums" style={{ color: C.textMuted }}>
            <span style={{ color: 'white' }}>{page + 1}</span> / {pageCount}
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(0, current - 1))}
              disabled={page === 0}
              className={`${buttonClass} disabled:cursor-not-allowed`}
              style={{ borderColor: C.border, color: C.textSilver }}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            {Array.from({ length: pageCount }, (_, index) => index)
              .filter((pageNumber) => Math.abs(pageNumber - page) <= 1)
              .map((pageNumber) => (
                <button
                  key={pageNumber}
                  type="button"
                  onClick={() => setPage(pageNumber)}
                  className={`${buttonClass} h-8 w-8 px-0 ${page === pageNumber ? 'text-white' : 'hover:border-[#8B949E] hover:text-white'}`}
                  style={{
                    background: page === pageNumber ? C.accent : 'transparent',
                    borderColor: page === pageNumber ? C.accent : C.border,
                    color: page === pageNumber ? 'white' : C.textSilver,
                  }}
                >
                  {pageNumber + 1}
                </button>
              ))}
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
              disabled={page >= pageCount - 1}
              className={`${buttonClass} disabled:cursor-not-allowed`}
              style={{ borderColor: C.border, color: C.textSilver }}
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </footer>
        </section>
      </div>

      <AlertDialog open={pendingDelete !== null} onOpenChange={(open) => {
        if (!open && !busy) setPendingDelete(null)
      }}>
        <AlertDialogContent
          className="border-[#30363D] bg-[#161B22] text-[#C9D1D9]"
          style={{ borderColor: C.border }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle className="text-white">Delete mapping</AlertDialogTitle>
            <AlertDialogDescription className="text-[#8B949E]">
              Delete the mapping for <span className="font-mono font-bold text-[#C9D1D9]">{pendingDelete?.material_code}</span>? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={busy}
              className="border-[#30363D] bg-transparent text-[#C9D1D9] hover:bg-[#21262D] hover:text-white"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={busy || !pendingDelete}
              onClick={(event) => {
                event.preventDefault()
                if (pendingDelete) void removeMapping(pendingDelete)
              }}
              className="border border-[#F85149] bg-[#F85149] text-white hover:bg-[#DA3633]"
            >
              {busy ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  )
}
