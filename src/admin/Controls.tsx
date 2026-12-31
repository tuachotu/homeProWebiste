import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

export function Save({
  children,
  label,
  onSave,
}: {
  children?: ReactNode
  label: string
  onSave: (data: FormData) => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        const form = e.currentTarget
        const data = new FormData(form)
        setBusy(true)
        setError('')
        try {
          await onSave(data)
          form.reset()
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unable to save.')
        } finally {
          setBusy(false)
        }
      }}
    >
      <fieldset disabled={busy}>
        {children}
        {error && <p role="alert">{error}</p>}
        <button>{busy ? 'Working…' : label}</button>
      </fieldset>
    </form>
  )
}
export function Pager({
  page,
  more,
  base,
}: {
  page: number
  more: boolean
  base: string
}) {
  return page > 1 || more ? (
    <div className="bar">
      {page > 1 && <Link to={base + '?page=' + (page - 1)}>Previous</Link>}
      <span>Page {page}</span>
      {more && <Link to={base + '?page=' + (page + 1)}>Next</Link>}
    </div>
  ) : null
}
