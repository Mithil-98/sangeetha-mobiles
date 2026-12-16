import { PageTitle } from '../components/PageTitle'
import { CategorySection } from '../components/home/CategorySection'
import { FeatureHighlights } from '../components/home/FeatureHighlights'
import { FeaturedProducts } from '../components/home/FeaturedProducts'
import { HeroSection } from '../components/home/HeroSection'
import { StoreCallout } from '../components/home/StoreCallout'

/** The homepage: a stack of self-contained sections. */
export function HomePage() {
  return (
    <>
      <PageTitle />
      <HeroSection />
      <CategorySection />
      <FeaturedProducts />
      <StoreCallout />
      <FeatureHighlights />
    </>
  )
}
