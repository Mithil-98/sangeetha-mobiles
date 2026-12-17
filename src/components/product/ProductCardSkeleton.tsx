/** Placeholder with the same shape as a ProductCard, shown while loading. */
export function ProductCardSkeleton() {
  return (
    <div aria-hidden="true" className="skeleton rounded-3xl border border-line bg-surface p-5 sm:p-6">
      <div className="flex aspect-[4/5] items-center justify-center rounded-2xl bg-canvas">
        {/* A faint phone outline where the picture will be */}
        <div className="aspect-[9/19] w-[38%] rounded-[1.4rem] bg-line/70" />
      </div>
      <div className="mt-6 h-3 w-12 rounded-full bg-line" />
      <div className="mt-3 h-5 w-32 max-w-full rounded-full bg-line" />
      <div className="mt-4 flex gap-1.5">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="size-4 rounded-full bg-line" />
        ))}
      </div>
      <div className="mt-4 h-3 w-24 rounded-full bg-line" />
      <div className="mt-5 h-4 w-28 rounded-full bg-line" />
    </div>
  )
}
