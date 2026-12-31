import Home from '../components/Home'
import { useEffect, useState } from 'react'
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from '@firebase/auth'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { auth, client, type Api, type Person } from './api'
import Workspace from './Workspace'
import logo from '../assets/homepro-logo.png'
import './admin.css'

const labels = { HO: 'Home Owner', AD: 'Admin' }
type Role = keyof typeof labels
const roleKey = 'homepro.role'
export default function Portal() {
  const { pathname } = useLocation()

  const [session, setSession] = useState<{
    api: Api
    role: Role
    person: Person
  }>()
  const [busy, setBusy] = useState(!!auth)
  const [error, setError] = useState('')
  useEffect(() => {
    const provider = auth
    if (!provider) return
    let version = 0
    const unsubscribe = onAuthStateChanged(provider, async (user) => {
      const current = ++version
      setSession(undefined)
      setBusy(!!user)
      if (!user) return
      function reject(message: string) {
        if (current !== version) return
        sessionStorage.removeItem(roleKey)
        setError(message)
        setSession(undefined)
        void signOut(provider!)
      }
      const api = client(user, () => reject('Session expired. Sign in again.'))
      try {
        const person = await api<Person>('/users/login')
        if (current !== version) return
        const selected = sessionStorage.getItem(roleKey)
        if (selected !== 'AD' && selected !== 'HO')
          return reject('Please select a role and sign in again.')
        if (
          !person.roleType.split(',').some((role) => role.trim() === selected)
        )
          return reject(
            'This account does not have ' + labels[selected] + ' access.',
          )
        setSession({ api, person, role: selected })
        setBusy(false)
      } catch {
        reject('Unable to verify access. Check the backend and sign in again.')
      }
    })
    return () => {
      version++
      unsubscribe()
    }
  }, [])
  if (!busy && !session && pathname !== '/') return <Navigate to="/" replace />
  const start = session?.role === 'AD' ? '/admin' : '/homes'
  if (session && pathname !== start && !pathname.startsWith(start + '/'))
    return <Navigate to={start} replace />
  return (
    <div className="admin">
      {session && (
        <header>
          <Link to={start}>
            <img src={logo} alt="HomePro" />
          </Link>
          <div className="identity">
            <strong>{labels[session.role]}</strong>
            <button
              className="plain"
              onClick={() => {
                sessionStorage.removeItem(roleKey)
                setSession(undefined)
                void signOut(auth!)
              }}
            >
              Sign out
            </button>
          </div>
        </header>
      )}
      {session ? (
        <Workspace {...session} />
      ) : (
        <Home>
          {!auth ? (
            <p role="alert">
              Firebase is not configured. Set the web app values in .env.local
              and restart Vite.
            </p>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                const data = new FormData(e.currentTarget)
                const selected = data.get('role')
                if (selected !== 'AD' && selected !== 'HO') return
                sessionStorage.setItem(roleKey, selected)
                setBusy(true)
                setError('')
                try {
                  await signInWithEmailAndPassword(
                    auth!,
                    String(data.get('email')).trim(),
                    String(data.get('password')),
                  )
                } catch {
                  sessionStorage.removeItem(roleKey)
                  setError(
                    'Sign-in failed. Check your email, password and connection.',
                  )
                  setBusy(false)
                }
              }}
            >
              <label>
                Email
                <input
                  type="email"
                  name="email"
                  required
                  autoComplete="username"
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  name="password"
                  required
                  autoComplete="current-password"
                />
              </label>
              <label>
                Sign in as
                <select name="role" defaultValue="HO" disabled={busy}>
                  <option value="HO">Home Owner</option>
                  <option value="EX" disabled>
                    Expert — Coming soon
                  </option>
                  <option value="AD">Admin</option>
                </select>
              </label>
              {error && <p role="alert">{error}</p>}
              <button disabled={busy}>
                {busy ? 'Checking access…' : 'Sign in'}
              </button>
            </form>
          )}
        </Home>
      )}
    </div>
  )
}
