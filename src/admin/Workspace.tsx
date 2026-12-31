import { useEffect, useState } from 'react'
import {
  Link,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom'
import { type Api, type Home, type Person } from './api'
import { Save, Pager } from './Controls'
import Property from './Property'

export default function Workspace({ api }: { api: Api }) {
  const location = useLocation()
  return (
    <main key={location.key}>
      <Routes>
        <Route index element={<Directory api={api} />} />
        <Route path="owners/:ownerId/*" element={<Owner api={api} />} />
        <Route
          path="*"
          element={<Link to="/admin">Return to homeowners</Link>}
        />
      </Routes>
    </main>
  )
}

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
      <small>Administration</small>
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
      <Pager base="/admin" page={page} more={rows?.length === 25} />
    </>
  )
}

function Owner({ api }: { api: Api }) {
  const { ownerId } = useParams()
  const navigate = useNavigate()
  const [owner, setOwner] = useState<Person>()
  const [homes, setHomes] = useState<Home[]>()
  const [error, setError] = useState('')
  const base = '/admin/owners/' + ownerId
  useEffect(() => {
    if (!ownerId || !/^[\da-f-]{36}$/i.test(ownerId)) {
      setError('Homeowner not found.')
      return
    }
    Promise.all([
      api<Person>('/users/' + ownerId),
      api<Home[]>('/homes?userId=' + ownerId),
    ])
      .then(([person, rows]) => {
        setOwner(person)
        setHomes(rows)
      })
      .catch((e) => setError(e.message))
  }, [api, ownerId])
  return (
    <>
      <nav>
        <Link to="/admin">Homeowners</Link>
        {owner && (
          <>
            {' '}
            / <Link to={base}>{owner.name || owner.id}</Link>
          </>
        )}
      </nav>
      {error ? (
        <p role="alert">{error}</p>
      ) : !owner || !homes ? (
        <p>Loading homeowner…</p>
      ) : (
        <Routes>
          <Route
            index
            element={
              <>
                <h1>{owner.name || 'Homeowner'}</h1>
                <p>
                  {owner.roleType} · {owner.id}
                </p>
                <h2>Homes</h2>
                {homes.map((home) => (
                  <Link
                    className="row"
                    key={home.id}
                    to={base + '/homes/' + home.id}
                  >
                    <strong>{home.name || 'Home'}</strong>
                    <span>{home.address}</span>
                  </Link>
                ))}
                {!homes.length && (
                  <>
                    <p>No home registered.</p>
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
                            userId: owner.id,
                            ...(address && { address }),
                            ...(type && { metadata: { type } }),
                          })
                          navigate(base + '/homes/' + home.id)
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
                  </>
                )}
              </>
            }
          />
          <Route
            path="homes/:homeId/*"
            element={<Property api={api} homes={homes} ownerPath={base} />}
          />
          <Route path="*" element={<p>Page not found.</p>} />
        </Routes>
      )}
    </>
  )
}
