// EXTRAS (design: "Herda App v4 DE" → EXTRAS). WhatsApp Status, Rezepte and Spiele are not part of this app.
import { useNavigate } from 'react-router'
import { TopBar } from '../components/layouts'
import { Chip, Slip, Stack } from '../components/ui'

export default function ExtrasPage() {
  const navigate = useNavigate()
  return (
    <>
      <TopBar />
      <div style={{ padding: '14px 20px 0' }}>
        <div style={{ font: 'var(--type-display-l)' }}>Extras</div>
        <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)', marginTop: 6 }}>Alles, was länger hält als eine Reise.</div>
      </div>
      <Stack>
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
