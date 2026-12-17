import { listProductMaterialMappings } from '@/lib/actions/material-mappings'
import { CategoryMappingManager } from '@/components/CategoryMappingManager'
import type { ProductMaterialMapping } from '@/lib/actions/material-mappings'
import Link from 'next/link'

function isMissingMappingTable(error: unknown): error is Error {
  return error instanceof Error && (
    error.message.includes("Could not find the table 'public.product_material_mappings'") ||
    error.message.includes('PGRST205')
  )
}

export default async function CategoryMappingPage() {
  let mappings: ProductMaterialMapping[]

  try {
    mappings = await listProductMaterialMappings()
  } catch (error) {
    if (!isMissingMappingTable(error)) throw error

    return (
      <main className="min-h-screen bg-[#0D1117] px-5 py-16 text-[#C9D1D9]">
        <section className="mx-auto max-w-2xl rounded-xl border border-[#30363D] bg-[#161B22] p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#F5A623]">Supabase setup needed</p>
          <h1 className="mt-3 text-2xl font-semibold text-white">Product mappings table not found</h1>
          <p className="mt-3 text-sm leading-6 text-[#8B949E]">
            Run <code className="text-[#C1F85C]">scripts/category-cbm-mappings.sql</code> in your Supabase
            project&apos;s SQL Editor. It creates the table, access policies, and imports the current mappings.
          </p>
          <p className="mt-4 text-sm leading-6 text-[#8B949E]">
            If you already ran the script, refresh the Supabase API schema cache by running:
          </p>
          <pre className="mt-3 overflow-x-auto rounded-md border border-[#30363D] bg-[#0D1117] p-3 text-sm text-[#C1F85C]">
            {"NOTIFY pgrst, 'reload schema';"}
          </pre>
          <Link href="/" className="mt-6 inline-flex text-sm font-semibold text-[#C1F85C] hover:underline">
            Return to dashboard
          </Link>
        </section>
      </main>
    )
  }

  return <CategoryMappingManager initialMappings={mappings} />
}
