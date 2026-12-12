import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ConvexReactClient } from 'convex/react'
import { ConvexAuthProvider } from '@convex-dev/auth/react'
import { api } from '../convex/_generated/api'
import './index.css'
import App from './App.tsx'
import { TransitionRouter } from './components/TransitionRouter'
import { setupServiceWorker } from './lib/registerSW'
import './lib/install'

setupServiceWorker()

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConvexAuthProvider
      client={convex}
      api={{
        refreshSession: api.auth.refreshSession,
        signOut: api.auth.signOut,
        isAuthenticated: api.auth.isAuthenticated,
      }}
    >
      <TransitionRouter>
        <App />
      </TransitionRouter>
    </ConvexAuthProvider>
  </StrictMode>,
)
