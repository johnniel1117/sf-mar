import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

async function getViewer(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) return null

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, role')
    .eq('id', user.id)
    .single()

  if (profileError || profile?.role?.trim().toLowerCase() !== 'viewer') return null
  return user
}

export async function GET() {
  try {
    const supabase = await createClient()
    const viewer = await getViewer(supabase)
    if (!viewer) return NextResponse.json({ error: 'Viewer access required' }, { status: 403 })

    const { data: rows, error } = await supabase
      .from('trip_manifest_notifications')
      .select('id, manifest_id, created_at')
      .eq('recipient_id', viewer.id)
      .is('read_at', null)
      .order('created_at', { ascending: false })

    if (error) throw error

    const manifestIds = (rows || []).map(row => row.manifest_id)
    const { data: manifests, error: manifestError } = manifestIds.length
      ? await supabase.from('trip_manifests').select('*').in('id', manifestIds)
      : { data: [], error: null }

    if (manifestError) throw manifestError

    const manifestsById = new Map((manifests || []).map(manifest => [manifest.id, manifest]))
    const notifications = (rows || []).map(row => ({
      ...row,
      manifest: manifestsById.get(row.manifest_id) || null,
    }))

    return NextResponse.json({ notifications }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Failed to load trip manifest notifications:', error)
    return NextResponse.json({ error: 'Could not load notifications' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const supabase = await createClient()
    const viewer = await getViewer(supabase)
    if (!viewer) return NextResponse.json({ error: 'Viewer access required' }, { status: 403 })

    const body = await request.json() as { id?: number; markAll?: boolean }

    if (body.markAll === true) {
      const { data, error } = await supabase
        .from('trip_manifest_notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('recipient_id', viewer.id)
        .is('read_at', null)
        .select('id')

      if (error) throw error
      return NextResponse.json({ success: true, updatedCount: data?.length || 0 })
    }

    const notificationId = Number(body.id)
    if (!Number.isSafeInteger(notificationId) || notificationId < 1) {
      return NextResponse.json({ error: 'Invalid notification ID' }, { status: 400 })
    }

    const { data, error } = await supabase
      .from('trip_manifest_notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('id', notificationId)
      .eq('recipient_id', viewer.id)
      .is('read_at', null)
      .select('id')
      .maybeSingle()

    if (error) throw error
    if (!data) return NextResponse.json({ error: 'Notification not found or already read' }, { status: 404 })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Failed to mark trip manifest notification as read:', error)
    return NextResponse.json({ error: 'Could not mark notification as read' }, { status: 500 })
  }
}
