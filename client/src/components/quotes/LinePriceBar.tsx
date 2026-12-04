import { Field, Input } from '../ui'

const dollar = (
  <span className="text-[13px] font-semibold text-forest-800 dark:text-forest-200">$</span>
)

/** Outdoor line price: cost and labour build the total, and sell and profit drive each other. */
export function LinePriceBar({
  cost,
  costReadOnly,
  costHint,
  labour,
  labourHint,
  sell,
  profit,
  sellHint,
  onCost,
  onLabour,
  onSell,
  onProfit,
}: {
  cost: number
  costReadOnly: boolean
  costHint?: string
  labour: number
  labourHint?: string
  sell: number
  profit: number
  sellHint?: string
  onCost: (value: number) => void
  onLabour: (value: number) => void
  onSell: (value: number) => void
  onProfit: (value: number) => void
}) {
  return (
    <>
        <Field
          size="sm"
          label="Cost"
          htmlFor="draft-cost"
          hint={costHint}
        >
          <Input
            leadingIcon={dollar}
            id="draft-cost"
            type="number"
            min="0"
            step="0.01"
            readOnly={costReadOnly}
            value={cost}
            title={costReadOnly ? 'Materials on this line' : undefined}
            onChange={(event) => onCost(Number(event.target.value || 0))}
          />
        </Field>
        <Field size="sm" label="Labour" htmlFor="draft-labour" hint={labourHint}>
          <Input
            leadingIcon={dollar}
            id="draft-labour"
            type="number"
            min="0"
            step="0.01"
            value={labour}
            onChange={(event) => onLabour(Number(event.target.value || 0))}
          />
        </Field>
        <Field size="sm" label="Sell" htmlFor="draft-sell" hint={sellHint}>
          <Input
            leadingIcon={dollar}
            id="draft-sell"
            type="number"
            min="0"
            step="0.01"
            value={sell}
            onChange={(event) => onSell(Number(event.target.value || 0))}
          />
        </Field>
        <Field size="sm" label="Profit %" htmlFor="draft-margin">
          <Input
            id="draft-margin"
            type="number"
            step="0.1"
            value={profit}
            onChange={(event) => onProfit(Number(event.target.value || 0))}
          />
        </Field>
    </>
  )
}
