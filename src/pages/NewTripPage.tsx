// "Neue Reise starten" (Admin → /admin/neu). Not in the prototype; built from its form patterns.
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { useMutation } from 'convex/react'
import { ConvexError } from 'convex/values'
import { api } from '../../convex/_generated/api'
import { SubpageLayout } from '../components/layouts'
import { Button, ErrorText, Grid2, Slip, Stack, TextField } from '../components/ui'

function errorText(e: unknown): string {
  return e instanceof ConvexError && typeof e.data === 'string' ? e.data : 'Das hat nicht geklappt. Versuch es nochmal.'
}

/** "Skiwoche" + 2026-12-19 → "skiwoche-26" */
function suggestCode(short: string, startDate: string): string {
  const slug = short
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)
  const year = /^\d{4}-/.test(startDate) ? startDate.slice(2, 4) : ''
  return [slug, year].filter(Boolean).join('-')
}

export default function NewTripPage() {
  const navigate = useNavigate()
  const createTrip = useMutation(api.admin.createTrip)
  const [name, setName] = useState('')
  const [short, setShort] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [customCode, setCustomCode] = useState<string | null>(null)
  const [splidUrl, setSplidUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const joinCode = customCode ?? suggestCode(short, startDate)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || !short.trim() || !startDate || !endDate || !joinCode.trim()) {
      setError('Bitte fülle Name, Kurzname, Start, Ende und Code aus.')
      return
    }
    if (endDate < startDate) {
      setError('Das Ende liegt vor dem Start.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await createTrip({ name, short, startDate, endDate, joinCode, splidUrl: splidUrl.trim() || undefined })
      navigate('/admin', { replace: true })
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <SubpageLayout back="/admin" backLabel="Admin" eyebrow="Orga" title="Neue Reise">
      <Stack>
        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Slip>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <TextField label="Name" value={name} onChange={setName} placeholder="Skiwoche in Lenzerheide" />
              <TextField label="Kurzname" value={short} onChange={setShort} placeholder="Skiwoche" />
              <Grid2 gap={10}>
                <TextField label="Start" type="date" value={startDate} onChange={setStartDate} />
                <TextField label="Ende" type="date" value={endDate} onChange={setEndDate} />
              </Grid2>
              <TextField label="Code für den Reise-Link" value={joinCode} onChange={(v) => setCustomCode(v.toLowerCase())} placeholder="lenzi-26" />
              <TextField label="Splid-Link (optional)" type="url" value={splidUrl} onChange={setSplidUrl} placeholder="https://splid.app/…" />
            </div>
          </Slip>
          <ErrorText>{error}</ErrorText>
          <div>
            <Button type="submit" variant="primary" disabled={busy}>
              Reise erstellen
            </Button>
          </div>
        </form>
      </Stack>
    </SubpageLayout>
  )
}
