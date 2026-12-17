'use client'

import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  getCBMFromMatcode as getStaticCBMFromMatcode,
  getCategoryFromBinCode as getStaticCategoryFromBinCode,
  getMaterialInfoFromMatcode as getStaticMaterialInfoFromMatcode,
} from '@/lib/category-mapping'
import type { MaterialInfo } from '@/lib/category-mapping'

interface MappingRow {
  material_code: string
  model: string
  category: string
  cbm: number | string | null
}

interface MappingLookup {
  categories: Record<string, string>
  materialInfo: Record<string, MaterialInfo>
  cbm: Record<string, number | null>
}

const EMPTY_LOOKUP: MappingLookup = { categories: {}, materialInfo: {}, cbm: {} }

export function useMaterialMappings() {
  const [lookup, setLookup] = useState<MappingLookup>(EMPTY_LOOKUP)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let active = true

    async function loadMappings() {
      const supabase = createClient()
      const rows: MappingRow[] = []
      const pageSize = 1000
      let from = 0

      while (true) {
        const { data, error } = await supabase
          .from('product_material_mappings')
          .select('material_code, model, category, cbm')
          .order('material_code')
          .range(from, from + pageSize - 1)

        if (error) {
          console.error('Could not load product mappings from Supabase:', error.message)
          return
        }

        const page = (data ?? []) as MappingRow[]
        rows.push(...page)
        if (page.length < pageSize) break
        from += pageSize
      }

      if (!active) return
      const next: MappingLookup = { categories: {}, materialInfo: {}, cbm: {} }
      for (const row of rows) {
        const code = row.material_code.toUpperCase()
        next.categories[code] = row.category
        next.materialInfo[code] = { model: row.model, category: row.category }
        next.cbm[code] = row.cbm === null ? null : Number(row.cbm)
      }
      setLookup(next)
      setLoaded(true)
    }

    void loadMappings()
    return () => { active = false }
  }, [])

  const getMaterialInfo = useCallback((matcode: string): MaterialInfo => {
    const code = String(matcode || '').toUpperCase().trim()
    const mapped = lookup.materialInfo[code]
      ?? Object.entries(lookup.materialInfo)
        .filter(([key]) => key.length >= 8 && code.startsWith(key))
        .sort(([a], [b]) => b.length - a.length)[0]?.[1]
    if (mapped) return mapped
    if (!loaded) return getStaticMaterialInfoFromMatcode(matcode)
    return { model: code || 'Unknown', category: getStaticCategoryFromBinCode(code, true) }
  }, [loaded, lookup])

  const getCategory = useCallback((barcode: string): string => {
    const code = String(barcode || '').toUpperCase().trim()
    if (Object.prototype.hasOwnProperty.call(lookup.categories, code)) return lookup.categories[code]
    const prefixMatch = Object.entries(lookup.categories)
      .filter(([key]) => key.length >= 8 && code.startsWith(key))
      .sort(([a], [b]) => b.length - a.length)[0]
    if (prefixMatch) return prefixMatch[1]
    return getStaticCategoryFromBinCode(barcode, loaded)
  }, [loaded, lookup])

  const getCBM = useCallback((matcode: string): number | null => {
    const code = String(matcode || '').toUpperCase().trim()
    if (Object.prototype.hasOwnProperty.call(lookup.cbm, code)) return lookup.cbm[code]
    const prefixMatch = Object.entries(lookup.cbm)
      .filter(([key]) => key.length >= 8 && code.startsWith(key))
      .sort(([a], [b]) => b.length - a.length)[0]
    if (prefixMatch) return prefixMatch[1]
    if (loaded) return null
    return getStaticCBMFromMatcode(matcode)
  }, [loaded, lookup])

  return { getCategory, getCBM, getMaterialInfo }
}
