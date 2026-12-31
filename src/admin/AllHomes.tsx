import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Api, Home, Person } from './api'

type Listing = { home: Home; owners: Person[] }
const pageSize = 100

export default function AllHomes({ api }: { api: Api }) {
  const [rows, setRows] = useState<Listing[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let stopped = false
    async function load() {
      const listings = new Map<string, Listing>()
      const seen = new Set<string>()
      let failures = 0
      for (let page = 1; !stopped; page++) {
        const users = await api<Person[]>(
          '/users?role=HO&page=' + page + '&limit=' + pageSize,
        )
        if (stopped) return
        const pending = users.filter((user) => {
          if (seen.has(user.id)) return false
          seen.add(user.id)
          return true
        })
        if (users.length && !pending.length)
          throw Error('The homeowner directory repeated a page.')
        // The API requires a user ID. Limit concurrent lookups and stop on navigation.
        for (let i = 0; i < pending.length && !stopped; i += 4) {
          const batch = pending.slice(i, i + 4)
          const results = await Promise.allSettled(
            batch.map((person) =>
              api<Home[]>('/homes?userId=' + encodeURIComponent(person.id)),
            ),
          )
          if (stopped) return
          results.forEach((result, index) => {
            if (result.status === 'rejected') {
              failures++
              return
            }
            for (const home of result.value) {
              const listing = listings.get(home.id) ?? { home, owners: [] }
              if (!listing.owners.some((o) => o.id === batch[index].id))
                listing.owners.push(batch[index])
              listings.set(home.id, listing)
            }
          })
        }
        if (stopped) return
        setRows(
          Array.from(listings.values(), (row) => ({
            ...row,
            owners: [...row.owners],
          })),
        )
        if (users.length < pageSize) break
      }
      if (failures && !stopped)
        setError('Some homes could not be loaded. The list may be incomplete.')
    }
    load()
      .catch((e) => {
        if (!stopped) setError('Could not finish loading homes. ' + e.message)
      })
      .finally(() => {
        if (!stopped) setLoading(false)
      })
    return () => {
      stopped = true
    }
  }, [api])
  return (
    <>
      <h1>All Homes</h1>
      {loading && <p role="status">Loading homes…</p>}
      {error && <p role="alert">{error}</p>}
      {!loading && !error && !rows.length && <p>No homes found.</p>}
      {rows.map(({ home, owners }) => {
        const owner = owners.find((o) => o.name) || owners[0]
        return (
          <Link
            className="row"
            key={home.id}
            to={'/admin/owners/' + owner.id + '/' + home.id}
          >
            <div>
              <strong>{home.name || 'Home'}</strong>
              {home.address && <p>{home.address}</p>}
            </div>
            <span>
              {owners.map((o) => o.name || 'Unnamed homeowner').join(', ')} →
            </span>
          </Link>
        )
      })}
    </>
  )
}
