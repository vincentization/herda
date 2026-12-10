// Rezepte list: search, category chips, recipe slips.
import { useMemo, useState } from 'react'
import { useQuery } from 'convex/react'
import { useNavigate } from 'react-router'
import { api } from '../../../convex/_generated/api'
import { SubpageLayout } from '../../components/layouts'
import { Button, Chip, ChipRow, Input, Loading, Slip, Stack } from '../../components/ui'
import { useSession } from '../../lib/session'
import { useUndoDelete } from '../../lib/undo'
import { RecipeCard } from './shared'
import { CATEGORIES, filterRecipes } from './util'

export default function RecipeListScreen() {
  const { trip } = useSession()
  const navigate = useNavigate()
  const all = useQuery(api.recipes.list)
  const { isHidden } = useUndoDelete()
  const recipes = all?.filter((r) => !isHidden(r.id))
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<string | null>(null)

  const canCreate = trip !== null && !trip.archived
  const categories = useMemo(() => {
    const extra = new Set<string>()
    for (const r of recipes ?? []) if (r.category && !(CATEGORIES as readonly string[]).includes(r.category)) extra.add(r.category)
    return [...CATEGORIES, ...[...extra].sort((a, b) => a.localeCompare(b, 'de'))]
  }, [recipes])
  const shown = useMemo(() => filterRecipes(recipes ?? [], search, category), [recipes, search, category])

  return (
    <SubpageLayout back="/extras" backLabel="Extras" title="Herdenrezepte" sub="Gruppenrezepte aller deiner Reisen. Mit einem Tipp auf der Einkaufsliste.">
      <div style={{ padding: '14px 16px 0', display: 'flex', gap: 8 }}>
        <Input value={search} onChange={setSearch} placeholder="Rezept suchen…" style={{ flex: 1 }} />
        <Button variant="primary" disabled={!canCreate} onClick={() => navigate('/extras/rezepte/neu')}>
          + Neu
        </Button>
      </div>
      {!canCreate && (
        <div className="rc-hint" style={{ padding: '8px 20px 0' }}>
          {trip ? 'Diese Reise ist vorbei. Neue Rezepte erfasst du in einer aktiven Reise.' : 'Neue Rezepte erfasst du, sobald du in einer Reise dabei bist.'}
        </div>
      )}
      <ChipRow style={{ padding: '10px 16px 0' }}>
        <Chip tone={category === null ? 'accent' : 'default'} onClick={() => setCategory(null)} style={{ flex: 'none' }}>
          Alle
        </Chip>
        {categories.map((c) => (
          <Chip key={c} tone={category === c ? 'accent' : 'default'} onClick={() => setCategory(category === c ? null : c)} style={{ flex: 'none' }}>
            {c}
          </Chip>
        ))}
      </ChipRow>
      {recipes === undefined ? (
        <Loading />
      ) : (
        <Stack>
          {recipes.length === 0 ? (
            <Slip callout>
              <div style={{ font: 'var(--type-display-xs)' }}>Noch keine Rezepte</div>
              <div className="rc-hint" style={{ marginTop: 6 }}>
                Das Fondue von letztem Jahr? Das Zmorge-Rezept, das alle wollen? Erfasse es einmal, dann landet es mit einem Tipp auf der
                Einkaufsliste, passend für die ganze Herde.
              </div>
            </Slip>
          ) : shown.length === 0 ? (
            <div className="rc-hint" style={{ padding: '4px 4px' }}>
              Nichts gefunden.
            </div>
          ) : (
            shown.map((r) => <RecipeCard key={r.id} recipe={r} onClick={() => navigate(`/extras/rezepte/${r.id}`)} />)
          )}
        </Stack>
      )}
    </SubpageLayout>
  )
}
