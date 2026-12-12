/** Shared send rules for the quote builder and the quote preview. */

export const QUOTE_NOT_READY_REASON =
  'Add a client, branch, project name, and at least one service line.'

export const DESIGN_SEND_REASON =
  'Add a design service, or turn on Design already available.'

export const QUOTE_LOCKED_SEND_REASON = 'Accepted or declined quotes cannot be sent again.'

export const QUOTE_APPROVAL_SEND_REASON = 'Quote needs approval before sending.'

export const QUOTE_APPROVAL_CONTRACT_REASON =
  'Quote needs approval before it can become a contract.'

export const QUOTE_CLOSED_CONTRACT_REASON =
  'Declined or expired quotes cannot become contracts.'

export function clientEmailSendReason(clientName?: string) {
  const name = clientName?.trim() || 'This client'
  return `${name} has no email. Add an email on the client before sending.`
}

export function quoteSendReasons(input: {
  ready: boolean
  hasClient: boolean
  hasEmail: boolean
  clientName?: string
  /** Omitted until the user has chosen. Only an explicit "no" blocks sending. */
  designAvailable?: boolean
  hasDesignLine: boolean
  locked?: boolean
  awaitingApproval?: boolean
}) {
  const reasons: string[] = []
  if (input.locked) reasons.push(QUOTE_LOCKED_SEND_REASON)
  if (input.awaitingApproval) reasons.push(QUOTE_APPROVAL_SEND_REASON)
  if (!input.ready) reasons.push(QUOTE_NOT_READY_REASON)
  if (input.hasClient && !input.hasEmail) reasons.push(clientEmailSendReason(input.clientName))
  if (input.designAvailable === false && !input.hasDesignLine) reasons.push(DESIGN_SEND_REASON)
  return reasons
}

/** Drop empty and repeated sentences so the builder and preview show one list. */
export function uniqueReasons(...groups: Array<string | null | undefined>) {
  return [...new Set(groups.filter((reason): reason is string => Boolean(reason)))]
}

const CONTRACT_WITHOUT_APPROVAL = new Set(['approved', 'sent', 'accepted'])

/** A quote can become a contract without emailing the client. */
export function quoteContractReasons(input: {
  ready: boolean
  /** Omitted until the user has chosen. Only an explicit "no" blocks proceeding. */
  designAvailable?: boolean
  hasDesignLine: boolean
  status: string
  needsApproval?: boolean
}) {
  const reasons: string[] = []
  if (input.status === 'declined' || input.status === 'expired') {
    reasons.push(QUOTE_CLOSED_CONTRACT_REASON)
  } else if (
    !CONTRACT_WITHOUT_APPROVAL.has(input.status) &&
    (input.status === 'pending_approval' || input.needsApproval)
  ) {
    reasons.push(QUOTE_APPROVAL_CONTRACT_REASON)
  }
  if (!input.ready) reasons.push(QUOTE_NOT_READY_REASON)
  if (input.designAvailable === false && !input.hasDesignLine) reasons.push(DESIGN_SEND_REASON)
  return reasons
}
