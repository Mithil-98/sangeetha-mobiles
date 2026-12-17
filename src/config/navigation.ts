// Site navigation links, kept in one place so the header, mobile menu and
// footer always stay in sync.
// Each internal href must match a route in src/router.tsx.

export interface NavLink {
  label: string
  href: string
  external?: boolean
}

export interface NavGroup {
  title: string
  links: NavLink[]
}

export const primaryNav: NavLink[] = [
  { label: 'Smartphones', href: '/smartphones' },
  { label: 'Accessories', href: '/accessories' },
  { label: 'Offers', href: '/offers' },
  { label: 'Stores', href: '/stores' },
]

export const footerNav: NavGroup[] = [
  {
    title: 'Shop',
    links: [
      { label: 'Smartphones', href: '/smartphones' },
      { label: 'Accessories', href: '/accessories' },
      { label: 'Offers', href: '/offers' },
      { label: 'New arrivals', href: '/new' },
    ],
  },
  {
    title: 'Help',
    links: [
      { label: 'Store locator', href: '/stores' },
      { label: 'Compare phones', href: '/compare' },
      { label: 'Track an order', href: '/orders' },
      { label: 'Returns', href: '/returns' },
      { label: 'Contact', href: '/contact' },
    ],
  },
  {
    title: 'Project',
    links: [
      { label: 'About this project', href: '/about' },
      {
        label: 'Source code on GitHub',
        href: 'https://github.com/Mithil-98/sangeetha-mobiles',
        external: true,
      },
    ],
  },
]
