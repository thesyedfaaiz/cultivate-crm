import { Plus, Trash2 } from 'lucide-react'
import { Button, IconButton, Input } from '../ui'

/** Text rows for what a subcontractor's price covers. No quantity and no price. */
export function IncludedScopeList({
  items,
  onChange,
}: {
  items: string[]
  onChange: (items: string[]) => void
}) {
  const rows = items.length > 0 ? items : ['']

  return (
    <div className="min-w-0">
      <p className="text-xs font-semibold text-ink">Included items</p>
      <div className="mt-1.5 space-y-2">
        {rows.map((item, index) => (
          <div key={index} className="flex items-center gap-2">
            <Input
              size="xs"
              value={item}
              placeholder="In-ground swimming pool (gunite or shotcrete)"
              aria-label={`Included item ${index + 1}`}
              onChange={(event) => {
                const next = rows.slice()
                next[index] = event.target.value
                onChange(next)
              }}
            />
            <IconButton
              className="size-7"
              aria-label={`Remove included item ${index + 1}`}
              tone="danger"
              onClick={() => onChange(rows.filter((_, itemIndex) => itemIndex !== index))}
            >
              <Trash2 className="size-3.5" />
            </IconButton>
          </div>
        ))}
      </div>
      <Button
        type="button"
        variant="outline"
        size="xs"
        className="mt-2"
        onClick={() => onChange([...rows, ''])}
      >
        <Plus className="size-3.5" />
        Add item
      </Button>
    </div>
  )
}
