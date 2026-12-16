/** Grey placeholder with the same shape as a ProductCard, shown while loading. */
export function ProductCardSkeleton() {
  return (
    <div aria-hidden="true" className="animate-pulse rounded-3xl border border-line bg-surface p-5 sm:p-6">
      <div className="aspect-[4/5] rounded-2xl bg-canvas" />
      <div className="mt-6 h-3 w-12 rounded-full bg-line" />
      <div className="mt-3 h-5 w-32 rounded-full bg-line" />
      <div className="mt-4 h-3 w-24 rounded-full bg-line" />
      <div className="mt-5 h-4 w-28 rounded-full bg-line" />
    </div>
  )
}
