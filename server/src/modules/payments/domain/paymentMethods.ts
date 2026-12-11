/** How a client receipt, partner payout, or vendor payment was paid. Stored on the row. */
export const PAYMENT_METHODS = [
  { id: 'bank_transfer', label: 'Bank transfer' },
  { id: 'card', label: 'Card' },
  { id: 'check', label: 'Check' },
  { id: 'cash', label: 'Cash' },
] as const;

export const PAYMENT_METHOD_IDS = PAYMENT_METHODS.map((method) => method.id) as [
  (typeof PAYMENT_METHODS)[number]['id'],
  ...(typeof PAYMENT_METHODS)[number]['id'][],
];

export type PaymentMethodId = (typeof PAYMENT_METHODS)[number]['id'];
