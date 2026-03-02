# Auth Module — Scaffold Prompt

> Feed this entire file to Claude Code at the start of a new React + Vite + TypeScript + Tailwind project.
> The module implements API-key auth (email/password login → server returns `api_key`) with:
> - `localStorage` persistence
> - Auto-logout on 401/403 via a `CustomEvent` bus
> - Protected route guard
> - Vitest + React Testing Library tests for every file

---

## Customisation checklist (do these before or after scaffolding)

| What to change | Where |
|---|---|
| Base API URL | `.env` → `VITE_API_URL` |
| Login endpoint path | `AuthContext.tsx` → `login()` fetch path |
| Response field name (`api_key`) | `AuthContext.tsx` → `login()` destructure |
| `localStorage` key name (`apiKey`) | `AuthContext.tsx` → `STORAGE_KEY` |
| Post-login side effects (e.g. fetch org/user profile) | `AuthContext.tsx` → `login()`, after `setApiKey` |
| Post-logout side effects (e.g. clear caches) | `AuthContext.tsx` → `logout()` |
| App name / colour tokens in the login form | `LoginPage.tsx` |
| Redirect destination after login | `LoginPage.tsx` → `navigate(...)` |
| Protected-route redirect target | `ProtectedRoute.tsx` (default: `/login`) |

---

## Environment setup

Create a `.env` file at the project root (and `.env.example` for version control):

```env
# .env  (git-ignored)
VITE_API_URL=https://your-backend.example.com

# .env.example  (committed)
VITE_API_URL=
```

Add `.env` to `.gitignore` if not already there. For Vercel/Netlify deployments, set `VITE_API_URL` in the platform's environment variable dashboard.

---

## Files to create

### 1. `src/services/authFetch.ts`

```ts
export function notifyUnauthorized() {
  window.dispatchEvent(new CustomEvent('auth:unauthorized'))
}

export function isAuthError(status: number): boolean {
  return status === 401 || status === 403
}
```

### 2. `src/services/authFetch.test.ts`

```ts
import { describe, it, expect, vi, afterEach } from 'vitest'
import { notifyUnauthorized, isAuthError } from './authFetch'

describe('notifyUnauthorized', () => {
  afterEach(() => vi.restoreAllMocks())

  it('dispatches an auth:unauthorized custom event on window', () => {
    const listener = vi.fn()
    window.addEventListener('auth:unauthorized', listener)
    notifyUnauthorized()
    window.removeEventListener('auth:unauthorized', listener)
    expect(listener).toHaveBeenCalledTimes(1)
  })
})

describe('isAuthError', () => {
  it.each([401, 403])('returns true for %i', (status) => {
    expect(isAuthError(status)).toBe(true)
  })

  it.each([200, 400, 404, 500])('returns false for %i', (status) => {
    expect(isAuthError(status)).toBe(false)
  })
})
```

### 3. `src/context/AuthContext.tsx`

> ✏️ Customise `STORAGE_KEY`, the login endpoint path, the response field name,
> and the `// POST-LOGIN SIDE EFFECTS` / `// POST-LOGOUT SIDE EFFECTS` sections.

```tsx
import { createContext, useContext, useState, useCallback, useEffect } from 'react'
import type { ReactNode } from 'react'

const STORAGE_KEY = 'apiKey' // ✏️ change if needed

interface AuthContextValue {
  apiKey: string | null
  login: (email: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [apiKey, setApiKey] = useState<string | null>(() => localStorage.getItem(STORAGE_KEY))

  const login = useCallback(async (email: string, password: string) => {
    const res = await fetch(`${import.meta.env.VITE_API_URL}/api/users/login`, { // ✏️ endpoint
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.detail ?? 'Invalid email or password')
    }
    const { api_key }: { api_key: string } = await res.json() // ✏️ response field
    localStorage.setItem(STORAGE_KEY, api_key)
    setApiKey(api_key)

    // POST-LOGIN SIDE EFFECTS ✏️
    // e.g. fetch user profile, org info, etc.
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY)
    setApiKey(null)

    // POST-LOGOUT SIDE EFFECTS ✏️
    // e.g. clear caches, reset stores, etc.
  }, [])

  useEffect(() => {
    const handler = () => logout()
    window.addEventListener('auth:unauthorized', handler)
    return () => window.removeEventListener('auth:unauthorized', handler)
  }, [logout])

  return (
    <AuthContext.Provider value={{ apiKey, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
```

### 4. `src/context/AuthContext.test.tsx`

```tsx
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { AuthProvider, useAuth } from './AuthContext'

// ✏️ If your login() has post-login side effects that import other modules,
// mock them here so tests stay isolated. Example:
// vi.mock('@/services/organizationService', () => ({
//   organizationService: { getAll: vi.fn().mockResolvedValue([]) },
// }))

function Consumer() {
  const { apiKey } = useAuth()
  return <div data-testid="key">{apiKey ?? 'logged-out'}</div>
}

beforeEach(() => localStorage.clear())
afterEach(() => localStorage.clear())

describe('AuthContext', () => {
  it('reads apiKey from localStorage on mount', () => {
    localStorage.setItem('apiKey', 'stored-key')
    render(<AuthProvider><Consumer /></AuthProvider>)
    expect(screen.getByTestId('key')).toHaveTextContent('stored-key')
  })

  it('shows logged-out when localStorage has no key', () => {
    render(<AuthProvider><Consumer /></AuthProvider>)
    expect(screen.getByTestId('key')).toHaveTextContent('logged-out')
  })

  it('logs out and clears localStorage when auth:unauthorized event fires', async () => {
    localStorage.setItem('apiKey', 'stored-key')
    render(<AuthProvider><Consumer /></AuthProvider>)
    expect(screen.getByTestId('key')).toHaveTextContent('stored-key')

    await act(async () => {
      window.dispatchEvent(new CustomEvent('auth:unauthorized'))
    })

    expect(screen.getByTestId('key')).toHaveTextContent('logged-out')
    expect(localStorage.getItem('apiKey')).toBeNull()
  })
})
```

### 5. `src/pages/LoginPage.tsx`

> ✏️ Update the app name, colour tokens, and `navigate('/...')` destination.

```tsx
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      await login(email, password)
      navigate('/dashboard', { replace: true }) // ✏️ post-login destination
    } catch (err: unknown) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#0d0f14] text-gray-200 font-mono flex items-center justify-center">
      <div className="w-full max-w-sm px-4">
        <div className="mb-8 text-center">
          <span className="text-[#3baaff] font-semibold text-xl">App Name</span> {/* ✏️ */}
          <p className="text-gray-500 text-sm mt-1">Sign in to continue</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-[#13151d] border border-[#2a2d36] rounded-lg p-6 flex flex-col gap-4"
        >
          {error && (
            <div className="text-red-400 text-xs bg-red-400/10 border border-red-400/20 rounded px-3 py-2">
              {error}
            </div>
          )}

          <div className="flex flex-col gap-1">
            <label htmlFor="email" className="text-xs text-gray-400">Email</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              autoComplete="email"
              className="bg-[#0d0f14] border border-[#2a2d36] rounded px-3 py-2 text-sm text-gray-200 focus:outline-none focus:border-[#3baaff]"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="password" className="text-xs text-gray-400">Password</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              className="bg-[#0d0f14] border border-[#2a2d36] rounded px-3 py-2 text-sm text-gray-200 focus:outline-none focus:border-[#3baaff]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 bg-[#3baaff] text-[#0d0f14] font-semibold text-sm py-2 rounded hover:bg-[#5bbfff] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  )
}
```

### 6. `src/components/ProtectedRoute.tsx`

```tsx
import { Navigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from '@/context/AuthContext'

export default function ProtectedRoute({ children }: { children: ReactNode }) {
  const { apiKey } = useAuth()
  if (!apiKey) return <Navigate to="/login" replace />
  return <>{children}</>
}
```

---

## Wiring into App.tsx

```tsx
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from '@/context/AuthContext'
import ProtectedRoute from '@/components/ProtectedRoute'
import LoginPage from '@/pages/LoginPage'
// import your protected pages here

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          {/* ✏️ wrap every protected route in <ProtectedRoute> */}
          <Route path="/dashboard" element={<ProtectedRoute><div>Dashboard</div></ProtectedRoute>} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
```

---

## Pattern for protected API services

Every service that calls the backend should:

1. Import the helpers:
   ```ts
   import { notifyUnauthorized, isAuthError } from './authFetch'
   ```

2. Read the stored key:
   ```ts
   const apiKey = () => localStorage.getItem('apiKey') ?? ''
   ```

3. After every `fetch`, check for auth errors:
   ```ts
   const res = await fetch(url, { headers: { 'X-API-Key': apiKey() } })
   if (isAuthError(res.status)) { notifyUnauthorized(); throw new Error('Unauthorized') }
   if (!res.ok) throw new Error('Request failed')
   ```

4. Mock `authFetch` in service tests:
   ```ts
   vi.mock('./authFetch', () => ({
     notifyUnauthorized: vi.fn(),
     isAuthError: (s: number) => s === 401 || s === 403,
   }))
   ```

---

## Verification

After scaffolding, run:

```bash
npx vitest run
npm run build
```

All auth tests should pass. The build should have no TypeScript errors.
