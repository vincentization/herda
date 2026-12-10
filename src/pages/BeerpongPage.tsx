// BEERPONG — tournaments independent of trips (Extras → Beerpong).
// During an open tournament anyone logs single results; ending it crowns the leader.
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import { SubpageLayout } from '../components/layouts'
import { Chip, ChipRow } from '../components/ui'
import HomeView from './beerpong/HomeView'
import TournamentView from './beerpong/TournamentView'
import EnterMatchView from './beerpong/EnterMatchView'
import PlayersView from './beerpong/PlayersView'
import { BASE } from './beerpong/utils'
import './beerpong/beerpong.css'

const TABS = [
  { path: BASE, label: 'Turniere' },
  { path: `${BASE}/spieler`, label: 'Spieler' },
]

export default function BeerpongPage() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const path = pathname.replace(/\/$/, '')
  const enter = path.match(new RegExp(`^${BASE}/turnier/([^/]+)/(eintragen|spiel/[^/]+)$`))
  const isTournament = path.startsWith(`${BASE}/turnier/`)
  const isTab = TABS.some((t) => t.path === path)

  return (
    <SubpageLayout
      back={enter ? `${BASE}/turnier/${enter[1]}` : isTournament ? BASE : '/extras'}
      backLabel={enter ? 'Turnier' : isTournament ? 'Beerpong-Ergebnisse' : 'Extras'}
      title={enter ? (enter[2] === 'eintragen' ? 'Ergebnis eintragen' : 'Ergebnis bearbeiten') : 'Beerpong-Ergebnisse'}
      sub={isTab ? 'Turniere, Ergebnisse, Rangliste.' : undefined}
    >
      {isTab && (
        <ChipRow style={{ padding: '14px 16px 0' }}>
          {TABS.map((t) => (
            <Chip key={t.path} tone={t.path === path ? 'accent' : 'default'} onClick={() => navigate(t.path)} style={{ flex: 'none', padding: '8px 12px' }}>
              {t.label}
            </Chip>
          ))}
        </ChipRow>
      )}
      <Routes>
        <Route index element={<HomeView />} />
        <Route path="turnier/:tournamentId" element={<TournamentView />} />
        <Route path="turnier/:tournamentId/eintragen" element={<EnterMatchView />} />
        <Route path="turnier/:tournamentId/spiel/:matchId" element={<EnterMatchView />} />
        <Route path="spieler" element={<PlayersView />} />
        <Route path="*" element={<Navigate to={BASE} replace />} />
      </Routes>
    </SubpageLayout>
  )
}
