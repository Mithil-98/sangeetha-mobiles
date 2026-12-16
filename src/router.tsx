import { createBrowserRouter } from 'react-router'
import { SiteLayout } from './layouts/SiteLayout'
import { ComingSoonPage } from './pages/ComingSoonPage'
import { DesignPreviewPage } from './pages/DesignPreviewPage'
import { HomePage } from './pages/HomePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { RouteErrorPage } from './pages/RouteErrorPage'

// Pages that are linked from the navigation but not built yet.
// Each one is replaced by a real page as the project grows.
const upcomingPages = [
  { path: 'smartphones', title: 'Smartphones', description: 'Browse the full smartphone range, with filters for brand, price and storage.' },
  { path: 'accessories', title: 'Accessories', description: 'Cases, chargers, audio and more for your devices.' },
  { path: 'offers', title: 'Offers', description: 'Current deals and bank offers in one place.' },
  { path: 'new', title: 'New arrivals', description: 'The latest launches, as soon as they land.' },
  { path: 'stores', title: 'Stores', description: 'Find a store near you and check live stock before you visit.' },
  { path: 'orders', title: 'Track an order', description: 'Follow your order from confirmation to delivery.' },
  { path: 'returns', title: 'Returns', description: 'How returns and replacements work.' },
  { path: 'contact', title: 'Contact', description: 'Ways to get in touch with the team.' },
  { path: 'about', title: 'About this project', description: 'How and why this portfolio project was built, and the technology behind it.' },
]

/**
 * The map of the site: which page to show for each address.
 * Every page is nested inside SiteLayout, so all of them get the header
 * and footer. "*" matches any address not listed, showing the 404 page.
 */
export const router = createBrowserRouter([
  {
    path: '/',
    element: <SiteLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <HomePage /> },
      // Internal reference page for the design system (not in the navigation)
      { path: 'design', element: <DesignPreviewPage /> },
      {
        path: 'smartphones/:slug',
        element: (
          <ComingSoonPage
            title="Product details"
            description="Gallery, colour and storage selection, and store-wise stock for this phone."
          />
        ),
      },
      ...upcomingPages.map((page) => ({
        path: page.path,
        element: (
          <ComingSoonPage title={page.title} description={page.description} />
        ),
      })),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
