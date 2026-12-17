// Shapes for accounts. They mirror backend/app/schemas.py.

export interface Customer {
  fullName: string
  email: string
  createdAt: string
}

/** Who is signed in on this browser; customer is null when nobody is. */
export interface SessionInfo {
  customer: Customer | null
}

export interface RegisterRequest {
  fullName: string
  email: string
  password: string
}

export interface SignInRequest {
  email: string
  password: string
}
