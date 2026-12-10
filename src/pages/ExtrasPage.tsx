// EXTRAS (design: "Herda App v4 DE" → EXTRAS): Freunde, Rezepte, Sharepic, Beerpong-Ergebnisse, Admin. (Galerie is a trip module.)
import { useNavigate } from 'react-router'
import { TopBar } from '../components/layouts'
import { Chip, Slip, Stack } from '../components/ui'
import { useSession } from '../lib/session'

const EXTRAS: Array<{ path: string; title: string; sub: string; chip?: string; needsTrip?: boolean }> = [
  { path: '/extras/freunde', title: 'Freunde', sub: 'Alle, mit denen du verreist bist – und gruscheln', chip: 'Neu' },
  { path: '/extras/rezepte', title: 'Herdenrezepte', sub: 'Gruppenrezepte, direkt in die Einkaufsliste' },
  { path: '/extras/sharepic', title: 'Sharepic', sub: 'Urlaubsfoto mit Ort, Zeitraum & Spruch', chip: 'Neu' },
  { path: '/extras/beerpong', title: 'Beerpong-Ergebnisse', sub: 'Turniere, Ergebnisse, Rangliste' },
]

export default function ExtrasPage() {
  const navigate = useNavigate()
  const { trip } = useSession()
  return (
    <>
      <TopBar />
      <div style={{ padding: '14px 20px 0' }}>
        <div style={{ font: 'var(--type-display-l)' }}>Extras</div>
        <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)', marginTop: 6 }}>Alles, was länger hält als eine Reise.</div>
      </div>
      <Stack>
        {EXTRAS.filter((e) => !e.needsTrip || trip).map((e) => (
          <Slip key={e.path} onClick={() => navigate(e.path)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <div className="hd-slip__title">{e.title}</div>
              <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)', marginTop: 4 }}>{e.sub}</div>
            </div>
            {e.chip && <Chip tone="tint">{e.chip}</Chip>}
          </Slip>
        ))}
        <Slip onClick={() => navigate('/admin')} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div className="hd-slip__title">Admin</div>
            <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)', marginTop: 4 }}>Module, Einladungen, Orga-Team</div>
          </div>
          <Chip tone="tint">Orga</Chip>
        </Slip>
      </Stack>
    </>
  )
}
