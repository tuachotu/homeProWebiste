type Field = [string, string, ('date' | 'number')?]
const fields: Record<string, Field[]> = {
  appliance: [
    ['brand', 'Brand'],
    ['model', 'Model'],
    ['purchaseDate', 'Purchase date', 'date'],
    ['warranty', 'Warranty'],
  ],
  utility_control: [
    ['location', 'Location'],
    ['type', 'Control type'],
    ['size', 'Size'],
  ],
  room: [
    ['size', 'Size'],
    ['windows', 'Windows', 'number'],
    ['flooring', 'Flooring'],
  ],
}
export function AttributeFields({ type }: { type: string }) {
  if (!type) return null
  return fields[type] ? (
    <>
      {fields[type].map(([key, label, kind]) => (
        <label key={key}>
          {label}
          <input
            type={kind || 'text'}
            min={kind === 'number' ? 0 : undefined}
            name={'attr-' + key}
          />
        </label>
      ))}
    </>
  ) : (
    <label>
      Details (optional)
      <textarea name="attr-description" rows={3} />
    </label>
  )
}
