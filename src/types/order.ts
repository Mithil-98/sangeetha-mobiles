// Shapes for placing an order. They mirror backend/app/schemas.py.

/** What the customer types into the checkout form. */
export interface CheckoutForm {
  fullName: string
  phone: string
  email: string
  addressLine1: string
  addressLine2: string
  city: string
  state: string
  postalCode: string
}

export interface OrderRequest {
  customer: CheckoutForm
  items: { variantId: number; quantity: number; unitPrice: number }[]
}

export interface PlacedOrderItem {
  sku: string
  brand: string
  productName: string
  /** For the picture in order lists. Missing in orders saved before accounts existed. */
  productSlug?: string
  colorHex?: string | null
  colorName: string | null
  storageGb: number | null
  unitMrp: number
  unitPrice: number
  quantity: number
  lineTotal: number
}

/** The server's reply after an order is placed. */
export interface PlacedOrder {
  orderNumber: string
  status: string
  createdAt: string
  customerName: string
  city: string
  state: string
  items: PlacedOrderItem[]
  mrpTotal: number
  discountTotal: number
  subtotal: number
  deliveryFee: number
  total: number
  currencyCode: string
}

/** Reasons the server can refuse an order even though the form was valid. */
export type OrderConflict =
  | {
      code: 'price_changed'
      message: string
      items: { variantId: number; price: number; mrp: number }[]
    }
  | { code: 'out_of_stock'; message: string; items: { variantId: number; available: number }[] }
  | { code: 'unavailable'; message: string; variantIds: number[] }
