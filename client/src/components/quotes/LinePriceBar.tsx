import type { ReactNode } from 'react'
import { DecimalInput, Field } from '../ui'

const dollar = (
  <span className="text-xs font-semibold text-forest-800 dark:text-forest-200">$</span>
)

/** Outdoor line price: cost and labour build the total, and sell and profit drive each other. */
export function LinePriceBar({
  cost,
  costReadOnly,
  costHint,
  costTitle,
  labour,
  labourHint,
  sell,
  profit,
  sellHint,
  profitHint,
  onCost,
  onLabour,
  onSell,
  onProfit,
  afterLabour,
}: {
  cost: number
  costReadOnly: boolean
  costHint?: string
  costTitle?: string
  labour: number
  labourHint?: string
  sell: number
  profit: number
  sellHint?: string
  profitHint?: string
  onCost: (value: number) => void
  onLabour: (value: number) => void
  onSell: (value: number) => void
  onProfit: (value: number) => void
  afterLabour?: ReactNode
}) {
  return (
    <>
        <Field
          size="xs"
          label="Cost"
          htmlFor="draft-cost"
          hint={costHint}
        >
          <DecimalInput
            leadingIcon={dollar}
            id="draft-cost"
            readOnly={costReadOnly}
            value={cost}
            title={costReadOnly ? costTitle : undefined}
            onValueChange={onCost}
          />
        </Field>
        <Field size="xs" label="Labour" htmlFor="draft-labour" hint={labourHint}>
          <DecimalInput
            leadingIcon={dollar}
            id="draft-labour"
            value={labour}
            onValueChange={onLabour}
          />
        </Field>
        {afterLabour}
        <Field size="xs" label="Sell" htmlFor="draft-sell" hint={sellHint}>
          <DecimalInput
            leadingIcon={dollar}
            id="draft-sell"
            value={sell}
            onValueChange={onSell}
          />
        </Field>
        <Field size="xs" label="Target profit %" htmlFor="draft-margin" hint={profitHint}>
          <DecimalInput
            id="draft-margin"
            allowNegative
            value={profit}
            onValueChange={onProfit}
          />
        </Field>
    </>
  )
}
