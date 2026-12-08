import { Navigate, Route, Routes } from 'react-router'
import { AppShell } from './components/AppShell'
// Start (Agent A)
import LoginPage from './pages/LoginPage'
import MagicLinkPage from './pages/MagicLinkPage'
import PasswordResetPage from './pages/PasswordResetPage'
import JoinPage from './pages/JoinPage'
// Reise
import HomePage from './pages/HomePage'
import RidesPage from './pages/RidesPage'
import StayPage from './pages/StayPage'
import GroceriesPage from './pages/GroceriesPage'
import PackingPage from './pages/PackingPage'
import RosterPage from './pages/RosterPage'
import CrewPage from './pages/CrewPage'
// Extras
import ExtrasPage from './pages/ExtrasPage'
import AdminPage from './pages/AdminPage'
import NewTripPage from './pages/NewTripPage'
// Profil
import ProfilePage from './pages/ProfilePage'
import ProfileEditPage from './pages/ProfileEditPage'
import PastTripsPage from './pages/PastTripsPage'

export default function App() {
  return (
    <Routes>
      <Route path="/anmelden" element={<LoginPage />} />
      <Route path="/anmelden/link" element={<MagicLinkPage />} />
      <Route path="/anmelden/passwort" element={<PasswordResetPage />} />
      <Route path="/j/:code" element={<JoinPage />} />
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="fahrten" element={<RidesPage />} />
        <Route path="einkauf" element={<GroceriesPage />} />
        <Route path="packliste" element={<PackingPage />} />
        <Route path="kuechendienst" element={<RosterPage />} />
        <Route path="unterkunft" element={<StayPage />} />
        <Route path="herde" element={<CrewPage />} />
        <Route path="extras" element={<ExtrasPage />} />
        <Route path="admin" element={<AdminPage />} />
        <Route path="admin/neu" element={<NewTripPage />} />
        <Route path="profil" element={<ProfilePage />} />
        <Route path="profil/bearbeiten" element={<ProfileEditPage />} />
        <Route path="profil/reisen" element={<PastTripsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
