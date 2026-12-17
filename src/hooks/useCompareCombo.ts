import { useNavigate } from 'react-router'
import { replaceCompare } from '../store/compareStore'
import type { Combo } from '../types/search'

/** Opens the compare page with the phones of a budget set. */
export function useCompareCombo() {
  const navigate = useNavigate()
  return (combo: Combo) => {
    replaceCompare(
      combo.items.map((item) => ({ slug: item.slug, brand: item.brand, name: item.name, colorHex: item.colorHex })),
      `Comparing a set of ${combo.items.length} phones.`,
    )
    navigate('/compare')
  }
}
