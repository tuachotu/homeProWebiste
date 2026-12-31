import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Denied, type Api, type Home, type Item, type Photo } from './api'
import { Save, Pager } from './Controls'

const types = [
  'room',
  'utility_control',
  'appliance',
  'structural',
  'observation',
  'wiring',
  'sensor',
  'other',
]
function Photos({ api, target }: { api: Api; target: string }) {
  const path = '/photos?' + target
  const [photos, setPhotos] = useState<Photo[]>()
  const [error, setError] = useState('')
  const [revision, refresh] = useState(0)
  useEffect(() => {
    api<Photo[]>(path)
      .then(setPhotos)
      .catch((e) =>
        setError(
          e instanceof Denied
            ? 'Only a linked owner can view or upload photos.'
            : e.message,
        ),
      )
  }, [api, path, revision])
  return (
    <section>
      <h2>{target.startsWith('homeId') ? 'Home' : 'Item'} photos</h2>
      {error ? (
        <p>{error}</p>
      ) : !photos ? (
        <p>Loading photos…</p>
      ) : (
        <>
          {!photos.length && <p>No photos yet.</p>}
          <div className="gallery">
            {photos.map((photo) => (
              <img
                src={photo.url}
                key={photo.id}
                alt={photo.caption || photo.file_name}
                referrerPolicy="no-referrer"
              />
            ))}
          </div>
          <Save
            label="Upload photo"
            onSave={async (data) => {
              await api(path, data)
              setPhotos(undefined)
              refresh((n) => n + 1)
            }}
          >
            <label>
              Choose an image
              <input type="file" name="photo" accept="image/*" required />
            </label>
          </Save>
        </>
      )}
    </section>
  )
}

function Remove({
  api,
  path,
  back,
  kind,
}: {
  api: Api
  path: string
  back: string
  kind: string
}) {
  const navigate = useNavigate()
  return (
    <details>
      <summary>Delete {kind}</summary>
      <p>This also removes related records. This action cannot be undone.</p>
      <Save
        label={'Permanently delete ' + kind}
        onSave={async () => {
          await api(path, undefined, 'DELETE')
          navigate(back, { replace: true })
        }}
      />
    </details>
  )
}

export default function Property({
  api,
  homes,
  ownerPath,
}: {
  api: Api
  homes: Home[]
  ownerPath: string
}) {
  const { homeId, '*': itemId } = useParams()
  const home = homes.find((h) => h.id === homeId)
  const [params] = useSearchParams()
  const page = Math.max(1, parseInt(params.get('page') || '1') || 1)
  const base = ownerPath + '/homes/' + homeId
  const path = '/homes/' + homeId + '/items'
  const [items, setItems] = useState<Item[]>()
  const [error, setError] = useState('')
  const navigate = useNavigate()
  useEffect(() => {
    if (!home) return
    api<Item[]>(path + '?limit=50&offset=' + (page - 1) * 50)
      .then(setItems)
      .catch((e) =>
        setError(
          e instanceof Denied
            ? 'Only a linked owner can manage inventory.'
            : e.message,
        ),
      )
  }, [api, path, page, home])
  if (!home) return <p>Home not found.</p>
  const item = items?.find((i) => i.id === itemId)
  if (itemId)
    return (
      <>
        <Link to={base + '?page=' + page}>
          {home.name || 'Home'} / Inventory
        </Link>
        {error ? (
          <p role="alert">{error}</p>
        ) : !items ? (
          <p>Loading item…</p>
        ) : !item ? (
          <p>Item not found on this page.</p>
        ) : (
          <>
            <h1>{item.name}</h1>
            <p>
              {item.type.replace('_', ' ')}
              {item.is_emergency ? ' · Emergency' : ''}
            </p>
            {Object.entries(item.data).map(([key, value]) => (
              <p key={key}>
                <strong>{key}</strong> ·{' '}
                {typeof value === 'object'
                  ? JSON.stringify(value)
                  : String(value)}
              </p>
            ))}
            <Photos api={api} target={'homeItemId=' + item.id} />
            <Remove
              api={api}
              path={path + '/' + item.id}
              back={base + '?page=' + page}
              kind="item"
            />
          </>
        )}
      </>
    )
  return (
    <>
      <h1>{home.name || 'Home'}</h1>
      <p>{home.address || 'No address recorded'}</p>
      <p>
        {home.role} · {home.stats.total_items} items ·{' '}
        {home.stats.emergency_items} emergency · {home.stats.total_photos}{' '}
        photos
      </p>
      <section>
        <h2>Inventory</h2>
        {error ? (
          <p>{error}</p>
        ) : !items ? (
          <p>Loading inventory…</p>
        ) : (
          <>
            {items.map((i) => (
              <Link
                className="row"
                key={i.id}
                to={base + '/' + i.id + '?page=' + page}
              >
                <strong>{i.name}</strong>
                <span>
                  {i.type.replace('_', ' ')}
                  {i.is_emergency ? ' · Emergency' : ''}
                </span>
              </Link>
            ))}
            {!items.length && <p>No items on this page.</p>}
            <Pager page={page} base={base} more={items.length === 50} />
            <details>
              <summary>Add item</summary>
              <Save
                label="Add item"
                onSave={async (data) => {
                  const raw = String(data.get('data')).trim()
                  if (raw) {
                    let parsed
                    try {
                      parsed = JSON.parse(raw)
                    } catch {
                      throw Error('Enter a valid JSON object.')
                    }
                    if (
                      !parsed ||
                      Array.isArray(parsed) ||
                      typeof parsed !== 'object'
                    )
                      throw Error('Attributes must be a JSON object.')
                  }
                  await api(path, {
                    name: String(data.get('name')).trim(),
                    itemType: data.get('type'),
                    isEmergency: data.has('emergency'),
                    ...(raw && { data: raw }),
                  })
                  navigate(base)
                }}
              >
                <label>
                  Item name
                  <input required name="name" pattern=".*\S.*" />
                </label>
                <label>
                  Type
                  <select name="type" required>
                    <option value="">Choose a type</option>
                    {types.map((t) => (
                      <option value={t} key={t}>
                        {t.replace('_', ' ')}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <input type="checkbox" name="emergency" /> Emergency item
                </label>
                <label>
                  Attributes (optional JSON object)
                  <textarea name="data" placeholder="{}" />
                </label>
              </Save>
            </details>
          </>
        )}
      </section>
      <Photos api={api} target={'homeId=' + home.id} />
      <section>
        <h2>Support requests</h2>
        <p>
          The support service cannot list or create requests for a selected home
          yet.
        </p>
      </section>
      {items && (
        <Remove
          api={api}
          path={'/homes/' + home.id}
          back={ownerPath}
          kind="home"
        />
      )}
    </>
  )
}
