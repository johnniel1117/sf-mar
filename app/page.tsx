import { getProfile } from '@/lib/actions/auth'
import { LandingClient } from '@/components/LandingPage'
import { supabase } from '@/lib/supabase'
import type { TripManifest } from '@/lib/services/tripManifestService'

async function fetchManifests(): Promise<TripManifest[]> {
  try {
    const pageSize = 1000
    let from = 0
    let allManifests: TripManifest[] = []

    while (true) {
      const { data, error } = await supabase
        .from('trip_manifests')
        .select('*')
        .order('manifest_date', { ascending: false })
        .range(from, from + pageSize - 1)

      if (error) throw error

      const page = (data ?? []) as TripManifest[]
      allManifests = allManifests.concat(page)
      if (page.length < pageSize) break
      from += pageSize
    }

    return allManifests
  } catch (err) {
    console.error('Failed to fetch manifests for analytics:', err)
    return []
  }
}

export default async function page() {
  const [profile, manifests] = await Promise.all([
    getProfile(),
    fetchManifests(),
  ])

  return (
    <LandingClient
      displayName={profile?.full_name || profile?.email || 'User'}
      role={profile?.role}
      viewerId={profile?.id}
      manifests={manifests}
    />
  )
}