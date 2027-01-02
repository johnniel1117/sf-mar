'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, Check, Clock,} from 'lucide-react'
import type { TripManifest } from '@/lib/services/tripManifestService'

type Notification = {
  id: number
  manifest_id: string
  created_at: string
  manifest: TripManifest | null
}

type Props = {
  manifests: TripManifest[]
  onOpenManifest: (manifest: TripManifest) => void
}

export function TripManifestNotifications({ manifests, onOpenManifest }: Props) {
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [loadingId, setLoadingId] = useState<number | null>(null)
  const [isMarkingAllRead, setIsMarkingAllRead] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const hasLoadedRef = useRef(false)
  const knownNotificationIdsRef = useRef(new Set<number>())
  const containerRef = useRef<HTMLDivElement>(null)

  const refreshNotifications = useCallback(async () => {
    try {
      const response = await fetch('/api/trip-manifest/notifications', { cache: 'no-store' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Notification request failed')

      setErrorMessage('')
      const nextNotifications = (result.notifications || []) as Notification[]
      const foundNewNotice = nextNotifications.some(item => !knownNotificationIdsRef.current.has(item.id))
      nextNotifications.forEach(item => knownNotificationIdsRef.current.add(item.id))
      setNotifications(nextNotifications)
      if (foundNewNotice) setIsOpen(true)
      hasLoadedRef.current = true
    } catch (error) {
      console.error('Unable to load trip manifest notifications:', error)
      setErrorMessage('Could not load notices. Confirm the Supabase notification SQL and viewer access policies are set up.')
      if (!hasLoadedRef.current) setIsOpen(true)
      hasLoadedRef.current = true
    }
  }, [])

  useEffect(() => {
    void refreshNotifications()
    const intervalId = window.setInterval(() => void refreshNotifications(), 10_000)
    const handleFocus = () => void refreshNotifications()
    window.addEventListener('focus', handleFocus)

    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener('focus', handleFocus)
    }
  }, [refreshNotifications])

  useEffect(() => {
    if (!isOpen) return

    const handleOutsideClick = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setIsOpen(false)
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false)
    }

    document.addEventListener('pointerdown', handleOutsideClick)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('pointerdown', handleOutsideClick)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [isOpen])

  const markAllRead = async () => {
    setIsMarkingAllRead(true)
    setErrorMessage('')

    try {
      const response = await fetch('/api/trip-manifest/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markAll: true }),
      })
      if (!response.ok) throw new Error('Could not mark notifications as read')

      setNotifications([])
      knownNotificationIdsRef.current.clear()
    } catch (error) {
      console.error('Unable to mark all trip manifest notifications as read:', error)
      setErrorMessage('Could not mark notifications as read. Please try again.')
    } finally {
      setIsMarkingAllRead(false)
    }
  }

  const openManifest = async (notification: Notification) => {
    setLoadingId(notification.id)
    setErrorMessage('')

    try {
      const manifest = notification.manifest || manifests.find(item => item.id === notification.manifest_id)
      if (!manifest) throw new Error('Manifest details are unavailable')

      const response = await fetch('/api/trip-manifest/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: notification.id }),
      })
      if (!response.ok) throw new Error('Could not mark notification as read')

      setNotifications(current => current.filter(item => item.id !== notification.id))
      setIsOpen(false)
      onOpenManifest(manifest)
    } catch (error) {
      console.error('Unable to open trip manifest notification:', error)
      setErrorMessage('Could not open this manifest. Please try again.')
    } finally {
      setLoadingId(null)
    }
  }

  return (
    <div ref={containerRef} className="relative z-10">
      <button
        type="button"
        onClick={() => setIsOpen(open => !open)}
        aria-label={`Notifications${notifications.length ? `, ${notifications.length} unread` : ''}`}
        aria-expanded={isOpen}
        className="relative z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border border-transparent bg-transparent transition-colors hover:bg-[#21262D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9d7bf8]"
        style={{ color: '#FFFFFF', backgroundColor: 'transparent' }}
      >
        <Bell className="h-4 w-4" />
        {notifications.length > 0 && (
          <span className="absolute z-10 -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#E8192C] px-1 text-[10px] font-bold text-white">
            {notifications.length > 9 ? '9+' : notifications.length}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          className="fixed left-3 right-3 top-[72px] z-[120] max-h-[calc(100dvh-5.5rem)] overflow-hidden rounded-2xl border shadow-2xl sm:absolute sm:left-auto sm:right-0 sm:top-11 sm:w-[22rem]"
          style={{ backgroundColor: '#161B22', borderColor: '#30363D' }}
          role="dialog"
          aria-label="Trip manifest notifications"
        >
          <div className="border-b px-3 py-3 sm:px-4" style={{ borderColor: '#30363D' }}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-widest" style={{ color: '#C9D1D9' }}>New manifests</p>
                <p className="mt-1 text-[11px] leading-relaxed" style={{ color: '#8B949E' }}>Unread notices stay here until opened</p>
              </div>
            </div>
            {notifications.length > 0 && (
              <div className="mt-2 flex justify-end">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 rounded-full bg-white px-2 py-1 text-[10px] font-bold text-[#0D1117]">
                    {notifications.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => void markAllRead()}
                    disabled={isMarkingAllRead}
                    className="shrink-0 rounded-full bg-white px-2.5 py-1.5 text-[10px] font-bold text-[#0D1117] transition-opacity hover:opacity-80 disabled:opacity-60"
                  >
                    {isMarkingAllRead ? 'Marking…' : 'Mark all read'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {errorMessage ? (
            <p className="px-3 py-5 text-xs sm:px-4" style={{ color: '#F5A623' }}>{errorMessage}</p>
          ) : notifications.length === 0 ? (
            <div className="flex flex-col items-center px-3 py-7 text-center sm:px-4">
              <Check className="mb-2 h-5 w-5" style={{ color: '#C1F85C' }} />
              <p className="text-sm font-semibold" style={{ color: '#C9D1D9' }}>You’re all caught up</p>
              <p className="mt-1 text-xs" style={{ color: '#8B949E' }}>No unread trip manifests.</p>
            </div>
          ) : (
            <ul className="max-h-[calc(100dvh-13rem)] overflow-y-auto overscroll-contain sm:max-h-80">
              {notifications.map(notification => {
                const manifest = notification.manifest || manifests.find(item => item.id === notification.manifest_id)
                return (
                  <li key={notification.id}>
                    <button
                      type="button"
                      onClick={() => void openManifest(notification)}
                      disabled={loadingId === notification.id}
                      className="flex w-full items-start gap-2.5 border-b px-3 py-3 text-left transition-colors hover:bg-[#21262D] disabled:opacity-60 sm:gap-3 sm:px-4"
                      style={{ borderColor: '#21262D' }}
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ background: 'rgba(157,123,248,0.14)', color: '#9d7bf8' }}>
                        {loadingId === notification.id ? <Clock className="h-4 w-4 animate-pulse" /> : <Bell className="h-4 w-4" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold sm:text-[13px]" style={{ color: '#C9D1D9' }}>
                          {manifest?.manifest_number || 'New trip manifest'}
                        </span>
                        <span className="mt-1 block text-[10px] leading-relaxed sm:text-[11px]" style={{ color: '#8B949E' }}>
                          Created {new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(notification.created_at))} · Tap to view and mark read
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
