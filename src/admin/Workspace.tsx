import { useEffect, useState } from 'react'
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom'
import { type Api, type Home, type Person, type Photo } from './api'
import { Save, Pager } from './Controls'
import Property from './Property'
import AllHomes from './AllHomes'

function Directory({ api }: { api: Api }) {
  const navigate = useNavigate()
  const [query] = useSearchParams()
  const page = Math.max(1, parseInt(query.get('page') || '1') || 1)
  const [rows, setRows] = useState<Person[]>()
  const [error, setError] = useState('')
  useEffect(() => {
    api<Person[]>('/users?role=HO&page=' + page + '&limit=25')
      .then(setRows)
      .catch((e) => setError(e.message))
  }, [api, page])
  return (
    <>
      <h1>Homeowners</h1>
      <details>
        <summary>Register homeowner</summary>
        <Save
          label="Register homeowner"
          onSave={async (data) => {
            const person = await api<Person>('/users', {
              firebaseUid: String(data.get('uid')).trim(),
            })
            navigate('/admin/owners/' + person.id)
          }}
        >
          <label>
            Firebase UID
            <input required pattern=".*\S.*" maxLength={128} name="uid" />
          </label>
          <p>Use the UID of an existing, enabled Firebase account.</p>
        </Save>
      </details>
      {error ? (
        <p role="alert">{error}</p>
      ) : !rows ? (
        <p>Loading homeowners…</p>
      ) : rows.length === 0 ? (
        <p>No homeowners on this page.</p>
      ) : (
        rows.map((row) => (
          <Link className="row" key={row.id} to={'/admin/owners/' + row.id}>
            <strong>{row.name || 'Unnamed homeowner'}</strong>
            <span>{row.id}</span>
          </Link>
        ))
      )}
      <Pager base="/admin/owners" page={page} more={rows?.length === 25} />
    </>
  )
}

type Access = { api: Api; person: Person; role: 'AD' | 'HO' }
export default function Workspace({ api, person, role }: Access) {
  const location = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.key])
  const admin = role === 'AD'
  const base = admin ? '/admin' : '/homes'
  const title = admin ? 'All Homes' : 'My Homes'
  return (
    <main>
      <nav className="workspace-links" aria-label="Workspace">
        <Link
          to={base}
          aria-current={
            !location.pathname.startsWith('/admin/owners') ? 'page' : undefined
          }
        >
          {title}
        </Link>
        {admin && (
          <Link
            to="/admin/owners"
            aria-current={
              location.pathname.startsWith('/admin/owners') ? 'page' : undefined
            }
          >
            Homeowners
          </Link>
        )}
      </nav>
      <div key={location.key}>
        <Routes>
          {admin && (
            <>
              <Route path="/admin" element={<AllHomes api={api} />} />
              <Route path="/admin/owners" element={<Directory api={api} />} />
              <Route
                path="/admin/owners/:ownerId/*"
                element={<Profile api={api} />}
              />
            </>
          )}
          {admin ? (
            <Route path="/admin/*" element={<Navigate to="/admin" replace />} />
          ) : (
            <Route
              path="/homes/*"
              element={<Homes api={api} actor={person} />}
            />
          )}
        </Routes>
      </div>
    </main>
  )
}

function RegisterHome({ api, ownerId }: { api: Api; ownerId?: string }) {
  const navigate = useNavigate()
  return (
    <details>
      <summary>Register home</summary>
      <Save
        label="Register home"
        onSave={async (data) => {
          const name = String(data.get('name')).trim()
          const address = String(data.get('address')).trim()
          const type = String(data.get('type')).trim()
          const home = await api<{ id: string }>('/homes', {
            name,
            ...(ownerId && { userId: ownerId }),
            ...(address && { address }),
            ...(type && { metadata: { type } }),
          })
          if (ownerId)
            navigate('/admin/owners/' + ownerId, {
              replace: true,
              state: { registered: true },
            })
          else navigate('/homes/' + home.id)
        }}
      >
        <label>
          Home name
          <input name="name" required pattern=".*\S.*" />
        </label>
        <label>
          Address (optional)
          <input name="address" />
        </label>
        <label>
          Property type (optional)
          <input name="type" />
        </label>
      </Save>
    </details>
  )
}

function Profile({ api }: { api: Api }) {
  const { ownerId } = useParams()
  const location = useLocation()
  const [profile, setProfile] = useState<{ owner: Person; homes: Home[] }>()
  const [error, setError] = useState('')
  useEffect(() => {
    if (!ownerId || !/^[\da-f-]{36}$/i.test(ownerId)) {
      setError('Homeowner not found.')
      return
    }
    Promise.all([
      api<Person>('/users/' + ownerId),
      api<Home[]>('/homes?userId=' + ownerId),
    ])
      .then(([owner, homes]) => setProfile({ owner, homes }))
      .catch((e) => setError(e.message))
  }, [api, ownerId])
  if (error) return <p role="alert">{error}</p>
  if (!profile) return <p>Loading homeowner…</p>
  const base = '/admin/owners/' + ownerId
  const { owner, homes } = profile
  return (
    <Routes>
      <Route
        index
        element={
          <>
            <h1>{owner.name || 'Homeowner'}</h1>
            <p>{owner.id}</p>
            {location.state?.registered && (
              <p role="status">Home registered for this homeowner.</p>
            )}
            {homes.length ? (
              <HomeCards api={api} homes={homes} base={base} />
            ) : (
              <>
                <p>No home registered.</p>
                <RegisterHome api={api} ownerId={ownerId} />
              </>
            )}
          </>
        }
      />
      <Route
        path=":homeId/*"
        element={
          <>
            <Link to={base}>← {owner.name || 'Homeowner'}</Link>
            <Property api={api} homes={homes} ownerPath={base} />
          </>
        }
      />
    </Routes>
  )
}

function HomeCover({ api, home }: { api: Api; home: Home }) {
  const [cover, setCover] = useState<Photo>()
  useEffect(() => {
    if (!home.stats.total_photos) return
    api<Photo[]>('/photos?homeId=' + home.id)
      .then((rows) => setCover(rows.find((p) => p.is_primary) ?? rows[0]))
      .catch(() => setCover(undefined))
  }, [api, home])
  return cover ? (
    <img
      className="cover"
      src={cover.url}
      onError={() => setCover(undefined)}
      alt=""
      referrerPolicy="no-referrer"
    />
  ) : (
    <svg
      width="32"
      height="32"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 11 12 3l10 8M5 9v12h5v-7h4v7h5V9" />
    </svg>
  )
}

function HomeCards({
  homes,
  base,
  api,
}: {
  homes: Home[]
  base: string
  api: Api
}) {
  return (
    <div className="home-grid">
      {homes.map((h) => (
        <Link key={h.id} className="home-card" to={base + '/' + h.id}>
          <HomeCover api={api} home={h} />
          <h2>{h.name || 'Home'}</h2>
          <p>{h.address || 'No address recorded'}</p>
          <p>
            {h.stats.total_items} items · {h.stats.total_photos} photos
          </p>
          <strong>View home →</strong>
        </Link>
      ))}
    </div>
  )
}

function Homes({ api, actor }: { api: Api; actor: Person }) {
  const base = '/homes'
  const [homes, setHomes] = useState<Home[]>()
  const [error, setError] = useState('')
  useEffect(() => {
    api<Home[]>('/homes?userId=' + actor.id)
      .then(setHomes)
      .catch((e) => setError(e.message))
  }, [api, actor.id])
  if (error) return <p role="alert">{error}</p>
  if (!homes) return <p>Loading homes…</p>
  const visible = homes.filter((h) => h.role === 'owner')
  return (
    <Routes>
      <Route
        index
        element={
          <>
            <h1>My Homes</h1>
            {visible.length ? (
              <HomeCards api={api} homes={visible} base={base} />
            ) : (
              <>
                <p>No home registered.</p>
                {!homes.length && <RegisterHome api={api} />}
              </>
            )}
          </>
        }
      />
      <Route
        path=":homeId/*"
        element={<Property api={api} homes={visible} ownerPath={base} />}
      />
    </Routes>
  )
}
