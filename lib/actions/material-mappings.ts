'use server'

import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/lib/actions/auth'
import { createClient } from '@/lib/supabase/server'

export interface ProductMaterialMapping {
  material_code: string
  model: string
  category: string
  cbm: number | null
}

export interface MaterialMappingInput {
  material_code: string
  model: string
  category: string
  cbm: number | null
}

function validateMapping(input: MaterialMappingInput): MaterialMappingInput {
  const material_code = input.material_code.trim().toUpperCase()
  const model = input.model.trim()
  const category = input.category.trim()

  if (!material_code) throw new Error('Material number is required.')
  if (!model) throw new Error('Material model is required.')
  if (!category) throw new Error('Category is required.')
  if (input.cbm !== null && (!Number.isFinite(input.cbm) || input.cbm < 0)) {
    throw new Error('CBM must be a non-negative number or blank.')
  }

  return { material_code, model, category, cbm: input.cbm }
}

function revalidateMappingPages() {
  revalidatePath('/')
  revalidatePath('/category-mapping')
  revalidatePath('/excel-uploader')
  revalidatePath('/picking-list')
  revalidatePath('/trip-manifest')
  revalidatePath('/damage-report')
}

export async function listProductMaterialMappings(): Promise<ProductMaterialMapping[]> {
  await requireAdmin()
  const supabase = await createClient()
  const pageSize = 1000
  const mappings: ProductMaterialMapping[] = []
  let from = 0

  while (true) {
    const { data, error } = await supabase
      .from('product_material_mappings')
      .select('material_code, model, category, cbm')
      .order('material_code')
      .range(from, from + pageSize - 1)

    if (error) throw new Error(`Could not load product mappings: ${error.message}`)

    const page = (data ?? []).map((row) => ({
      ...row,
      cbm: row.cbm === null ? null : Number(row.cbm),
    })) as ProductMaterialMapping[]
    mappings.push(...page)
    if (page.length < pageSize) return mappings
    from += pageSize
  }
}

export async function createProductMaterialMapping(input: MaterialMappingInput) {
  await requireAdmin()
  const mapping = validateMapping(input)
  const supabase = await createClient()
  const { error } = await supabase.from('product_material_mappings').insert(mapping)

  if (error) throw new Error(`Could not add product mapping: ${error.message}`)
  revalidateMappingPages()
}

export async function updateProductMaterialMapping(
  originalCode: string,
  input: MaterialMappingInput,
) {
  await requireAdmin()
  const mapping = validateMapping(input)
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('product_material_mappings')
    .update({
      model: mapping.model,
      category: mapping.category,
      cbm: mapping.cbm,
      updated_at: new Date().toISOString(),
    })
    .eq('material_code', originalCode.trim().toUpperCase())
    .select('material_code')
    .maybeSingle()

  if (error) throw new Error(`Could not save product mapping: ${error.message}`)
  if (!data) throw new Error('The product mapping no longer exists. Refresh and try again.')
  revalidateMappingPages()
}

export async function deleteProductMaterialMapping(materialCode: string) {
  await requireAdmin()
  const normalizedCode = materialCode.trim().toUpperCase()
  if (!normalizedCode) throw new Error('Material number is required.')

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('product_material_mappings')
    .delete()
    .eq('material_code', normalizedCode)
    .select('material_code')
    .maybeSingle()

  if (error) throw new Error(`Could not delete product mapping: ${error.message}`)
  if (!data) throw new Error('The product mapping no longer exists. Refresh and try again.')
  revalidateMappingPages()
}
