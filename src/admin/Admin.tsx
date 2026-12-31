import { useEffect, useState } from 'react'
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from '@firebase/auth'
import { Link } from 'react-router-dom'
import { auth, client, type Api, type Person } from './api'
import Workspace from './Workspace'
import logo from '../assets/homepro-logo.png'
import './admin.css'

export default function Admin() {
  const [session, setSession] = useState<{ api: Api; person: Person }>()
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
        setError(message)
        setSession(undefined)
        void signOut(provider!)
      }
      const api = client(user, () => reject('Session expired. Sign in again.'))
      try {
        const person = await api<Person>('/users/login')
        if (current !== version) return
        if (!person.roleType.split(',').some((role) => role.trim() === 'AD'))
          return reject('This account does not have administrator access.')
        setSession({ api, person })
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
  return (
    <div className="admin">
      <header>
        <Link to="/">
          <img src={logo} alt="HomePro" />
        </Link>
        {session ? (
          <button
            className="plain"
            onClick={() => {
              setSession(undefined)
              void signOut(auth!)
            }}
          >
            Sign out
          </button>
        ) : (
          <Link to="/">Back to website</Link>
        )}
      </header>
      {session ? (
        <Workspace api={session.api} />
      ) : (
        <main className="login">
          <small>HomePro administration</small>
          <h1>Sign in</h1>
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
                setBusy(true)
                setError('')
                try {
                  await signInWithEmailAndPassword(
                    auth!,
                    String(data.get('email')).trim(),
                    String(data.get('password')),
                  )
                } catch {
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
              {error && <p role="alert">{error}</p>}
              <button disabled={busy}>
                {busy ? 'Checking access…' : 'Sign in'}
              </button>
              <p>
                Use an existing administrator account. First sign-in can create
                a homeowner profile.
              </p>
            </form>
          )}
        </main>
      )}
    </div>
  )
}
