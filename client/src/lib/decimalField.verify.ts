import { decimalFieldText, decimalFromText } from './decimalField.ts'

let failed = 0

function check(name: string, actual: string | number, expected: string | number) {
  if (actual !== expected) {
    failed += 1
    console.log(`FAIL ${name} — got ${actual}, expected ${expected}`)
  } else {
    console.log(`PASS ${name}`)
  }
}

check('leading zero drops', decimalFieldText('022'), '22')
check('plain zero stays', decimalFieldText('0'), '0')
check('half stays', decimalFieldText('0.5'), '0.5')
check('unfinished decimal stays', decimalFieldText('0.'), '0.')
check('padded fraction', decimalFieldText('00.50'), '0.50')
check('empty', decimalFieldText(''), '')
check('number from 022', decimalFromText(decimalFieldText('022')), 22)
check('unfinished decimal is zero', decimalFromText('0.'), 0)
check('negative leading zero', decimalFieldText('-022', true), '-22')
check('negative number', decimalFromText(decimalFieldText('-10.5', true)), -10.5)
check('minus is not kept on a cost', decimalFieldText('-22'), '22')

if (failed) throw new Error(`${failed} failed`)
console.log('decimal field checks passed')
