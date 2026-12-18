// One line in the shopping cart: a specific variant and how many of it.
// Product details are copied in when the phone is added, so the cart can be
// shown without calling the API. Prices will be checked again by the server
// at checkout, so a copied price can never be used to change what is charged.

export interface CartItem {
  variantId: number
  sku: string
  productSlug: string
  brand: string
  name: string
  colorName: string | null
  colorHex: string | null
  storageGb: number | null
  /** RAM in GB when the phone is sold in more than one RAM size */
  ramGb?: number | null
  /** Accessory option, e.g. the phone a case fits */
  optionLabel?: string | null
  /** Maximum retail price for one unit, in rupees */
  mrp: number
  /** Selling price for one unit, in rupees */
  price: number
  quantity: number
}

/** What is needed to add a phone: everything except the quantity. */
export type CartItemInput = Omit<CartItem, 'quantity'>
