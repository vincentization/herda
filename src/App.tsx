import { Navigate, Route, Routes, useLocation } from 'react-router'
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
import BringPage from './pages/BringPage'
import RosterPage from './pages/RosterPage'
import CrewPage from './pages/CrewPage'
import GalleryPage from './pages/GalleryPage'
// Extras
import ExtrasPage from './pages/ExtrasPage'
import AdminPage from './pages/AdminPage'
import NewTripPage from './pages/NewTripPage'
import RecipesPage from './pages/RecipesPage'
import SharepicPage from './pages/SharepicPage'
import BeerpongPage from './pages/BeerpongPage'
import FriendsPage from './pages/FriendsPage'
// Profil
import NewsPage from './pages/NewsPage'
import ProfilePage from './pages/ProfilePage'
import ProfileEditPage from './pages/ProfileEditPage'
import PastTripsPage from './pages/PastTripsPage'
import BadgesPage from './pages/BadgesPage'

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
        <Route path="mitbringen" element={<BringPage />} />
        <Route path="packliste" element={<Navigate to="/mitbringen" replace />} />
        <Route path="kuechendienst" element={<RosterPage />} />
        <Route path="unterkunft" element={<StayPage />} />
        <Route path="herde" element={<CrewPage />} />
        <Route path="galerie/*" element={<GalleryPage />} />
        <Route path="extras" element={<ExtrasPage />} />
        <Route path="extras/freunde/*" element={<FriendsPage />} />
        <Route path="extras/rezepte/*" element={<RecipesPage />} />
        <Route path="extras/galerie/*" element={<LegacyGalleryRedirect />} />
        <Route path="extras/sharepic" element={<SharepicPage />} />
        <Route path="extras/beerpong/*" element={<BeerpongPage />} />
        <Route path="admin" element={<AdminPage />} />
        <Route path="admin/neu" element={<NewTripPage />} />
        <Route path="neuigkeiten" element={<NewsPage />} />
        <Route path="profil" element={<ProfilePage />} />
        <Route path="profil/bearbeiten" element={<ProfileEditPage />} />
        <Route path="profil/reisen" element={<PastTripsPage />} />
        <Route path="profil/abzeichen" element={<BadgesPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

/** Old links (/extras/galerie/…) → the trip module /galerie/…, keeping photo id and filter. */
function LegacyGalleryRedirect() {
  const { pathname, search } = useLocation()
  return <Navigate to={pathname.replace(/^\/extras\/galerie/, '/galerie') + search} replace />
}
