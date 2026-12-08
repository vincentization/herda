import { useQuery } from 'convex/react'
import { api } from '../convex/_generated/api'

function daysUntil(isoDate: string) {
  const ms = new Date(isoDate).getTime() - new Date().setHours(0, 0, 0, 0)
  return Math.ceil(ms / 86_400_000)
}

export default function App() {
  const trip = useQuery(api.trips.next)

  return (
    <main className="app">
      <h1>Herda</h1>
      {trip === undefined && <p className="muted">Lädt …</p>}
      {trip === null && <p className="muted">Noch kein Urlaub geplant.</p>}
      {trip && (
        <section className="card">
          <h2>{trip.name}</h2>
          <p>{trip.destination}</p>
          <p className="countdown">
            {daysUntil(trip.startDate) > 0
              ? `Noch ${daysUntil(trip.startDate)} Tage`
              : 'Wir sind im Urlaub!'}
          </p>
        </section>
      )}
    </main>
  )
}
