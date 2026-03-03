import { createContext, useContext, useState, useCallback, useEffect } from 'react'
import type { ReactNode } from 'react'

const STORAGE_KEY = 'apiKey' // ✏️ change if needed

interface AuthContextValue {
  apiKey: string | null
  login: (email: string, password: string) => Promise<void>
  logout: () => void
}

interface AuthProviderProps {
  apiUrl: string
  children: ReactNode
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ apiUrl, children }: AuthProviderProps) {
  const [apiKey, setApiKey] = useState<string | null>(() => localStorage.getItem(STORAGE_KEY))

  const login = useCallback(async (email: string, password: string) => {
    const res = await fetch(`${apiUrl}/api/users/login`, { // ✏️ endpoint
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
  }, [apiUrl])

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
