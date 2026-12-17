import { PageTitle } from '../components/PageTitle'
import { ProductListing } from '../components/catalogue/ProductListing'
import { Container } from '../components/layout/Container'
import { useProducts } from '../hooks/useCatalogue'

export function SmartphonesPage() {
  const { data: smartphones = [], isPending, isError, refetch } = useProducts('smartphones')

  return (
    <Container className="py-12 sm:py-16">
      <PageTitle title="Smartphones" />

      <header className="max-w-2xl">
        <p className="text-xs font-medium tracking-[0.3em] text-ink-subtle uppercase">Shop</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight hyphens-auto max-[22rem]:text-3xl sm:text-6xl">Smartphones</h1>
        <p className="mt-4 text-lg text-ink-muted">
          Filter by brand, price, storage, colour and availability to find the exact phone you want.
        </p>
      </header>

      <ProductListing
        products={smartphones}
        isPending={isPending}
        isError={isError}
        onRetry={() => refetch()}
      />
    </Container>
  )
}
