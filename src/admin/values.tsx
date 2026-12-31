import type { ReactNode } from 'react'
export function attributeData(form: FormData) {
  const result: Record<string, string | number> = {}
  for (const [name, value] of form.entries()) {
    if (!name.startsWith('attr-') || typeof value !== 'string' || !value.trim())
      continue
    result[name.slice(5)] =
      name === 'attr-windows' ? Number(value) : value.trim()
  }
  return Object.keys(result).length ? { data: JSON.stringify(result) } : {}
}
export function readable(key: string) {
  const text = key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
export function display(value: unknown): ReactNode {
  if (value == null) return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (Array.isArray(value))
    return (
      <ul>
        {value.map((v, i) => (
          <li key={i}>{display(v)}</li>
        ))}
      </ul>
    )
  if (typeof value === 'object')
    return (
      <dl>
        {Object.entries(value).map(([key, v]) => (
          <div key={key}>
            <dt>{readable(key)}</dt>
            <dd>{display(v)}</dd>
          </div>
        ))}
      </dl>
    )
  return String(value)
}
