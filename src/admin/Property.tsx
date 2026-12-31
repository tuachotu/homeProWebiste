import { AttributeFields } from './Attributes'
import { attributeData, readable, display } from './values'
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
            ? 'You do not have permission to access these photos.'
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

function AddItem({
  api,
  path,
  back,
}: {
  api: Api
  path: string
  back: string
}) {
  const [type, setType] = useState('')
  const navigate = useNavigate()
  return (
    <details>
      <summary>Add item</summary>
      <Save
        label="Add item"
        onSave={async (data) => {
          await api(path, {
            name: String(data.get('name')).trim(),
            itemType: type,
            isEmergency: data.has('emergency'),
            ...attributeData(data),
          })
          navigate(back)
        }}
      >
        <label>
          Item name
          <input required name="name" pattern=".*\S.*" />
        </label>
        <label>
          Type
          <select
            name="type"
            required
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="">Choose a type</option>
            {types.map((t) => (
              <option value={t} key={t}>
                {readable(t)}
              </option>
            ))}
          </select>
        </label>
        <AttributeFields key={type} type={type} />
        <label>
          <input type="checkbox" name="emergency" /> Emergency item
        </label>
      </Save>
    </details>
  )
}

function ItemPreview({
  api,
  item,
  emergency,
}: {
  api: Api
  item: Item
  emergency: boolean
}) {
  const [url, setUrl] = useState(item.primary_photo_url)
  useEffect(() => {
    if (!emergency || item.primary_photo_url || !item.photo_count) return
    api<Photo[]>('/photos?homeItemId=' + item.id)
      .then((rows) => setUrl(rows[0]?.url))
      .catch(() => setUrl(undefined))
  }, [api, item, emergency])
  return url ? (
    <img
      src={url}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setUrl(undefined)}
    />
  ) : null
}

function Inventory({
  api,
  path,
  base,
  emergency,
  itemId,
  page,
}: {
  api: Api
  path: string
  base: string
  emergency: boolean
  itemId?: string
  page: number
}) {
  const [items, setItems] = useState<Item[]>()
  const [error, setError] = useState('')
  const list = base + (emergency ? '/emergency' : '/inventory')
  const back = list + '?page=' + page
  useEffect(() => {
    const query = new URLSearchParams({
      limit: '50',
      offset: String((page - 1) * 50),
    })
    if (emergency) query.set('emergency', 'true')
    api<Item[]>(path + '?' + query)
      .then((rows) =>
        setItems(emergency ? rows.filter((i) => i.is_emergency) : rows),
      )
      .catch((e) =>
        setError(
          e instanceof Denied
            ? 'You do not have permission to manage this inventory.'
            : e.message,
        ),
      )
  }, [api, path, page, emergency])
  const title = emergency ? 'Emergency Items' : 'Inventory'
  if (error) return <p role="alert">{error}</p>
  if (!items) return <p>Loading inventory…</p>
  if (itemId) {
    const item = items.find((i) => i.id === itemId)
    return (
      <>
        <Link to={back}>← {title}</Link>
        {!item ? (
          <p>Item not found on this page.</p>
        ) : (
          <>
            <h2>{item.name}</h2>
            <p>
              {readable(item.type)}
              {item.is_emergency ? ' · Emergency' : ''}
            </p>
            {display(item.data)}
            <Photos api={api} target={'homeItemId=' + item.id} />
            <Remove
              api={api}
              path={path + '/' + item.id}
              kind="item"
              back={back}
            />
          </>
        )}
      </>
    )
  }
  return (
    <>
      <h2>{title}</h2>
      {!items.length && (
        <p>
          {emergency && page === 1
            ? 'No items are marked for emergencies.'
            : 'No items on this page.'}
        </p>
      )}
      {items.map((i) => (
        <Link
          className="row item"
          key={i.id}
          to={list + '/' + i.id + '?page=' + page}
        >
          <ItemPreview api={api} item={i} emergency={emergency} />
          <div>
            <strong>{i.name}</strong>
            <p>
              {readable(i.type)}
              {!emergency && i.is_emergency ? ' · Emergency' : ''}
            </p>
            {emergency && display(i.data)}
          </div>
          <span aria-hidden="true">→</span>
        </Link>
      ))}
      <Pager page={page} base={list} more={items.length === 50} />
      {!emergency && <AddItem api={api} path={path} back={list} />}
    </>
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
  const { homeId, '*': rest = '' } = useParams()
  const home = homes.find((h) => h.id === homeId)
  const [params] = useSearchParams()
  const page = Math.max(1, parseInt(params.get('page') || '1') || 1)
  if (!home) return <p>Home not found or no longer available.</p>
  const base = ownerPath + '/' + home.id
  const path = '/homes/' + home.id
  const [tab, itemId] = rest.split('/')
  const emergency = tab === 'emergency'
  const tabs = [
    ['', 'Overview'],
    ['inventory', 'Inventory'],
    ['photos', 'Photos'],
    ['support', 'Support'],
  ]
  return (
    <>
      <div className="property-heading">
        <h1>{home.name || 'Home'}</h1>
        <Link className="emergency" to={base + '/emergency'}>
          <svg
            aria-hidden="true"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 3 1.5 21h21L12 3ZM12 10v4m0 3v.2" />
          </svg>
          Emergency Items ({home.stats.emergency_items})
        </Link>
      </div>
      <p>{home.address || 'No address recorded'}</p>
      <nav className="tabs" aria-label="Home details">
        {tabs.map(([id, label]) => (
          <Link
            key={id}
            aria-current={tab === id ? 'page' : undefined}
            to={base + (id ? '/' + id : '')}
          >
            {label}
          </Link>
        ))}
      </nav>
      {!tab ? (
        <>
          <h2>Property information</h2>
          {display({
            homeName: home.name,
            address: home.address,
            items: home.stats.total_items,
            photos: home.stats.total_photos,
          })}
          <Remove api={api} path={path} back={ownerPath} kind="home" />
        </>
      ) : tab === 'inventory' || emergency ? (
        <Inventory
          api={api}
          path={path + '/items'}
          base={base}
          emergency={emergency}
          page={page}
          itemId={itemId}
        />
      ) : tab === 'photos' ? (
        <Photos api={api} target={'homeId=' + home.id} />
      ) : tab === 'support' ? (
        <>
          <h2>Support requests</h2>
          <p>
            The support service cannot list or create requests for a selected
            home yet.
          </p>
        </>
      ) : (
        <p>Page not found.</p>
      )}
    </>
  )
}
