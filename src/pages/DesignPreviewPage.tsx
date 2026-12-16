import { PageTitle } from '../components/PageTitle'
import { Container } from '../components/layout/Container'

// Temporary page that previews the design system (colours, type, buttons).
// It will be replaced by the real homepage in a later step.

const colours = [
  { name: 'canvas', className: 'bg-canvas', use: 'Page background' },
  { name: 'surface', className: 'bg-surface', use: 'Cards and panels' },
  { name: 'ink', className: 'bg-ink', use: 'Text and primary buttons' },
  { name: 'ink-muted', className: 'bg-ink-muted', use: 'Secondary text' },
  { name: 'line', className: 'bg-line', use: 'Borders' },
  { name: 'accent', className: 'bg-accent', use: 'Offers, sparingly' },
  { name: 'success', className: 'bg-success', use: 'In stock' },
  { name: 'warning', className: 'bg-warning', use: 'Low stock' },
]

export function DesignPreviewPage() {
  return (
    <Container className="py-20">
      <PageTitle title="Design system" />
      <p className="text-xs font-medium tracking-[0.3em] text-ink-subtle uppercase">
        Design system preview
      </p>

      <h1 className="mt-6 text-5xl font-semibold tracking-tight sm:text-7xl">
        Sangeetha Mobiles
      </h1>
      <p className="mt-6 max-w-xl text-lg text-ink-muted">
        Premium smartphones, thoughtfully presented. This page shows the
        fonts, colours and buttons that every page of the site will share.
      </p>

      <div className="mt-10 flex flex-wrap gap-4">
        <button
          type="button"
          className="rounded-full bg-ink px-7 py-3 text-sm font-medium text-canvas transition duration-300 ease-premium hover:bg-ink/85"
        >
          Primary button
        </button>
        <button
          type="button"
          className="rounded-full border border-line bg-surface px-7 py-3 text-sm font-medium transition duration-300 ease-premium hover:border-ink"
        >
          Secondary button
        </button>
      </div>

      <section className="mt-20">
        <h2 className="text-2xl font-semibold tracking-tight">Colours</h2>
        <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {colours.map((colour) => (
            <li
              key={colour.name}
              className="rounded-2xl border border-line bg-surface p-3"
            >
              <div
                className={`h-20 rounded-xl border border-line ${colour.className}`}
              />
              <p className="mt-3 text-sm font-medium">{colour.name}</p>
              <p className="text-xs text-ink-muted">{colour.use}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-20">
        <h2 className="text-2xl font-semibold tracking-tight">Product card</h2>
        <article className="mt-6 max-w-xs rounded-3xl border border-line bg-surface p-6">
          <div className="aspect-square rounded-2xl bg-canvas" />
          <p className="mt-5 text-xs font-medium text-success">In stock</p>
          <h3 className="mt-1 text-lg font-semibold tracking-tight">
            iPhone 16
          </h3>
          <p className="text-sm text-ink-muted">128 GB · Black</p>
          <p className="mt-4 flex items-baseline gap-2">
            <span className="text-lg font-semibold">₹74,900</span>
            <span className="text-sm text-ink-subtle line-through">₹79,900</span>
            <span className="text-xs font-medium text-accent">6% off</span>
          </p>
          <p className="mt-2 text-xs text-ink-subtle">Sample development price</p>
        </article>
      </section>
    </Container>
  )
}
