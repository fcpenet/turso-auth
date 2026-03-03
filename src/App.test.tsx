import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import App from './App'

// This test ensures App compiles — catching regressions like missing required
// props on AuthProvider (e.g. apiUrl).
describe('App', () => {
  it('renders without crashing', () => {
    render(<App />)
    // LoginPage is the default unauthenticated view
    expect(screen.getByRole('button', { name: /sign in/i })).toBeDefined()
  })
})
