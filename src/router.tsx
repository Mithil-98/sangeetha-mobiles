import { createBrowserRouter } from 'react-router'
import { SiteLayout } from './layouts/SiteLayout'
import { AccountOrderPage } from './pages/AccountOrderPage'
import { AccountPage } from './pages/AccountPage'
import { CartPage } from './pages/CartPage'
import { CheckoutPage } from './pages/CheckoutPage'
import { AccessoriesPage } from './pages/AccessoriesPage'
import { ComingSoonPage } from './pages/ComingSoonPage'
import { WishlistPage } from './pages/WishlistPage'
import { ComparePage } from './pages/ComparePage'
import { DesignPreviewPage } from './pages/DesignPreviewPage'
import { HomePage } from './pages/HomePage'
import { OrderConfirmationPage } from './pages/OrderConfirmationPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { ProductDetailPage } from './pages/ProductDetailPage'
import { RegisterPage } from './pages/RegisterPage'
import { RouteErrorPage } from './pages/RouteErrorPage'
import { SearchResultsPage } from './pages/SearchResultsPage'
import { SearchInsightsPage } from './pages/SearchInsightsPage'
import { StoresPage } from './pages/StoresPage'
import { SignInPage } from './pages/SignInPage'
import { SmartphonesPage } from './pages/SmartphonesPage'

// Pages that are linked from the navigation but not built yet.
// Each one is replaced by a real page as the project grows.
const upcomingPages = [
  { path: 'offers', title: 'Offers', description: 'Current deals and bank offers in one place.' },
  { path: 'new', title: 'New arrivals', description: 'The latest launches, as soon as they land.' },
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
      { path: 'smartphones', element: <SmartphonesPage /> },
      { path: 'smartphones/:slug', element: <ProductDetailPage /> },
      { path: 'accessories', element: <AccessoriesPage /> },
      { path: 'accessories/:slug', element: <ProductDetailPage /> },
      { path: 'search', element: <SearchResultsPage /> },
      // Development only (shows the 404 page unless VITE_SEARCH_DEV_TOOLS=true)
      { path: 'dev/search-insights', element: <SearchInsightsPage /> },
      { path: 'stores', element: <StoresPage /> },
      { path: 'compare', element: <ComparePage /> },
      { path: 'wishlist', element: <WishlistPage /> },
      { path: 'cart', element: <CartPage /> },
      { path: 'checkout', element: <CheckoutPage /> },
      { path: 'order/:orderNumber', element: <OrderConfirmationPage /> },
      { path: 'account', element: <AccountPage /> },
      { path: 'account/sign-in', element: <SignInPage /> },
      { path: 'account/register', element: <RegisterPage /> },
      { path: 'account/orders/:orderNumber', element: <AccountOrderPage /> },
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
