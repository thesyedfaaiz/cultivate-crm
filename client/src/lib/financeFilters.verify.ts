import {
  financeKindApiParam,
  financeSourceAfterFlowChange,
  financeSourceDisabled,
} from './financeFilters'

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message)
}

assert(financeKindApiParam('all', 'all') === undefined, 'all+all')
assert(financeKindApiParam('in', 'all') === 'in', 'in+all')
assert(financeKindApiParam('out', 'all') === 'out', 'out+all')
assert(financeKindApiParam('all', 'client_in') === 'client_in', 'all+client')
assert(financeKindApiParam('out', 'vendor_out') === 'vendor_out', 'out+vendor')
assert(financeSourceDisabled('partner_out', 'in') === true, 'partner disabled on in')
assert(financeSourceDisabled('client_in', 'out') === true, 'client disabled on out')
assert(financeSourceAfterFlowChange('in', 'vendor_out') === 'all', 'reset vendor on in')

console.log('financeFilters.verify: ok')