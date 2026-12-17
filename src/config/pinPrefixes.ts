// Which state or union territory a PIN code belongs to, from its first two
// or three digits (India Post's postal zones). Must match PIN_PREFIXES in
// backend/app/pincodes.py, which is the check the server makes.
//
// The longest matching prefix wins: 403 (Goa) beats 40 (Maharashtra).
// Some prefixes cross a border, so they are listed for both sides and both
// states are accepted, for example 160 (Chandigarh and Mohali, Punjab).

import type { indianStates } from './indianStates'

type IndianState = (typeof indianStates)[number]

const pinPrefixes: Record<IndianState, string[]> = {
  'Andaman and Nicobar Islands': ['744'],
  'Andhra Pradesh': ['51', '52', '53', '533'],
  'Arunachal Pradesh': ['790', '791', '792'],
  Assam: ['78'],
  Bihar: ['80', '81', '82', '83', '84', '85'],
  Chandigarh: ['160'],
  Chhattisgarh: ['49'],
  'Dadra and Nagar Haveli and Daman and Diu': ['362', '396'],
  Delhi: ['110'],
  Goa: ['403'],
  Gujarat: ['36', '37', '38', '39', '362', '396'],
  Haryana: ['12', '13'],
  'Himachal Pradesh': ['17'],
  'Jammu and Kashmir': ['18', '19', '194'],
  Jharkhand: ['81', '82', '83'],
  Karnataka: ['56', '57', '58', '59'],
  Kerala: ['67', '68', '69', '673', '682'],
  Ladakh: ['194'],
  Lakshadweep: ['682'],
  'Madhya Pradesh': ['45', '46', '47', '48'],
  Maharashtra: ['40', '41', '42', '43', '44'],
  Manipur: ['795'],
  Meghalaya: ['793', '794'],
  Mizoram: ['796'],
  Nagaland: ['797', '798'],
  Odisha: ['75', '76', '77'],
  Puducherry: ['533', '605', '607', '609', '673'],
  Punjab: ['14', '15', '160'],
  Rajasthan: ['30', '31', '32', '33', '34'],
  Sikkim: ['737'],
  'Tamil Nadu': ['60', '61', '62', '63', '64', '605', '607', '609'],
  Telangana: ['50'],
  Tripura: ['799'],
  'Uttar Pradesh': ['20', '21', '22', '23', '24', '25', '26', '27', '28', '244', '246', '247', '262'],
  Uttarakhand: ['244', '246', '247', '248', '249', '262', '263'],
  'West Bengal': ['70', '71', '72', '73', '74'],
}

/** The states a 6-digit PIN code can belong to (empty if none). */
export function getStatesForPin(pin: string): IndianState[] {
  let best = 0
  let states: IndianState[] = []
  for (const [state, prefixes] of Object.entries(pinPrefixes) as [IndianState, string[]][]) {
    const length = Math.max(0, ...prefixes.filter((prefix) => pin.startsWith(prefix)).map((p) => p.length))
    if (length === 0 || length < best) continue
    if (length > best) {
      best = length
      states = []
    }
    states.push(state)
  }
  return states
}
