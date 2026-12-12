// Bell top right on the Übersicht (replaces the avatar): opens Neuigkeiten, shows open tasks + unread news.
import { useNavigate } from 'react-router'
import { badgeLabel } from '../lib/notifications'

export function NotificationBell({ count }: { count: number | undefined }) {
  const navigate = useNavigate()
  const n = count ?? 0
  return (
    <button type="button" className="bell-btn" aria-label={n ? `Neuigkeiten, ${n} neu` : 'Neuigkeiten'} onClick={() => navigate('/neuigkeiten')}>
      <BellIcon />
      {n > 0 && <span className="bell-btn__badge" aria-hidden="true">{badgeLabel(n)}</span>}
    </button>
  )
}

export function BellIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
      <path d="M10 20.5a2 2 0 0 0 4 0" />
    </svg>
  )
}
