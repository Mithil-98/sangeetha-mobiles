import { useState } from 'react'
import { ArrowRight, Check, Copy, Info, Layers, Link2, Plus, TrendingUp } from 'lucide-react'
import { Link } from 'react-router'
import { useCompareCombo } from '../../hooks/useCompareCombo'
import type { Combo, InstantAnswer, Relaxation, UpgradeFrom } from '../../types/search'
import { formatStorage } from '../../utils/catalogueFilters'
import { formatPrice } from '../../utils/formatPrice'
import type { PriceView } from '../../utils/pricingSamples'
import { SAMPLE_LABEL } from '../../utils/pricingSamples'
import { fullProductName } from '../../utils/productName'
import { relaxationLabel } from '../../utils/searchUrl'
import { productPath } from '../../utils/productPath'

/** Short answers for questions that aren't about a phone (warranty, returns…). */
export function InstantAnswerCards({
  answers,
  tone = 'solid',
  onNavigate,
}: {
  answers: InstantAnswer[]
  tone?: 'solid' | 'glass'
  onNavigate?: () => void
}) {
  if (!answers.length) return null
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {answers.map((answer) => (
        <li
          key={answer.id}
          className={`rounded-3xl border p-5 ${tone === 'glass' ? 'border-white/40 bg-white/60' : 'border-line bg-surface'}`}
        >
          <p className="flex items-center gap-2 text-xs font-medium tracking-[0.2em] text-ink-subtle uppercase">
            <Info aria-hidden="true" className="size-3.5" strokeWidth={2} /> Quick answer
          </p>
          <h2 className="mt-2 text-lg font-semibold tracking-tight">{answer.title}</h2>
          <p className="mt-1 text-sm text-ink-muted">{answer.body}</p>
          <p className="mt-2 text-xs text-[#A86400]">{answer.placeholder}</p>
          {answer.links.length > 0 && (
            <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {answer.links.map((link) => (
                <Link key={link.href} to={link.href} onClick={onNavigate} className="inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline">
                  {link.label} <ArrowRight aria-hidden="true" className="size-3.5" />
                </Link>
              ))}
            </p>
          )}
        </li>
      ))}
    </ul>
  )
}

/** One-tap ways out of a search that found nothing, with exact counts. */
export function BreakerChips({ relaxations, hrefFor }: { relaxations: Relaxation[]; hrefFor: (r: Relaxation) => string }) {
  if (!relaxations.length) return null
  return (
    <ul className="mt-5 flex flex-wrap justify-center gap-2">
      {relaxations.map((relaxation) => (
        <li key={`${relaxation.kind}-${relaxation.label}-${relaxation.query}`}>
          <Link
            to={hrefFor(relaxation)}
            replace
            className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm transition duration-300 ease-premium hover:border-ink ${
              relaxation.kind === 'raise_budget' ? 'border-[#208356]/40 bg-[#208356]/5' : 'border-line bg-canvas'
            }`}
          >
            {relaxation.kind === 'raise_budget' ? (
              <TrendingUp aria-hidden="true" className="size-3.5 text-[#208356]" strokeWidth={2} />
            ) : null}
            <span className="font-medium">{relaxationLabel(relaxation)}</span>
            <span className="text-ink-muted">
              (+{relaxation.count}
              <span className="sr-only"> {relaxation.count === 1 ? 'phone' : 'phones'}</span>)
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** Sets of different phones whose real prices add up to within the budget. */
export function ComboCards({
  combos,
  budget,
  compact = false,
  onNavigate,
}: {
  combos: Combo[]
  budget: number | null
  compact?: boolean
  /** Called before leaving the page, e.g. to close the search panel */
  onNavigate?: () => void
}) {
  const compareCombo = useCompareCombo()
  if (!combos.length) return null
  return (
    <ol className={`grid gap-4 ${compact ? '' : 'sm:grid-cols-2'}`}>
      {combos.map((combo, index) => (
        <li key={combo.items.map((item) => item.sku).join('+')} className="rounded-3xl border border-line bg-surface p-5">
          <p className="flex items-center justify-between gap-3 text-xs font-medium text-ink-subtle">
            <span className="inline-flex items-center gap-1.5">
              <Layers aria-hidden="true" className="size-3.5" /> Set {index + 1}
            </span>
            {budget ? <span>{formatPrice(combo.remaining)} left of {formatPrice(budget)}</span> : null}
          </p>
          <ul className="mt-3 space-y-2">
            {combo.items.map((item, itemIndex) => (
              <li key={item.sku} className="flex items-center gap-3">
                {itemIndex > 0 && <Plus aria-hidden="true" className="-ml-1 size-3 text-ink-subtle" />}
                <span
                  aria-hidden="true"
                  className="size-3.5 shrink-0 rounded-full ring-1 ring-black/15"
                  style={{ backgroundColor: item.colorHex ?? '#8E8E95' }}
                />
                <Link
                  to={`${productPath(item.slug)}${item.colorName ? `?colour=${encodeURIComponent(item.colorName)}` : ''}`}
                  onClick={onNavigate}
                  className="min-w-0 flex-1 hover:underline"
                >
                  <span className="font-medium">{fullProductName(item.brand, item.name)}</span>
                  <span className="text-ink-muted">
                    {' '}
                    · {[item.colorName, item.storageGb ? formatStorage(item.storageGb) : null].filter(Boolean).join(', ')}
                  </span>
                </Link>
                <span className="shrink-0 text-sm">{formatPrice(item.price)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
            <p>
              <span className="text-sm text-ink-muted">Total </span>
              <span className="font-semibold">{formatPrice(combo.total)}</span>
              {combo.savings > 0 && <span className="ml-2 text-xs text-[#208356]">saves {formatPrice(combo.savings)} on MRP</span>}
            </p>
            <button
              type="button"
              onClick={() => {
                onNavigate?.()
                compareCombo(combo)
              }}
              className="rounded-full bg-ink px-4 py-2 text-xs font-medium text-canvas transition duration-300 ease-premium hover:bg-ink/85"
            >
              Compare set
            </button>
          </div>
        </li>
      ))}
    </ol>
  )
}

export function UpgradeBanner({ from }: { from: UpgradeFrom }) {
  return (
    <p className="mt-4 flex items-start gap-2 text-base text-ink-muted">
      <TrendingUp aria-hidden="true" className="mt-1 size-4 shrink-0" strokeWidth={1.75} />
      <span>
        Upgrades from <strong className="font-semibold text-ink">{fullProductName(from.brand, from.name)}</strong> (from{' '}
        {formatPrice(from.fromPrice)}
        {from.maxStorageGb ? `, up to ${formatStorage(from.maxStorageGb)}` : ''}): in stock now, costing more or with more storage.
      </span>
    </p>
  )
}

/** Smart (reads typos, Hinglish, short forms) or Strict (exactly as typed). */
export function ModeToggle({ mode, onChange }: { mode: 'smart' | 'strict'; onChange: (mode: 'smart' | 'strict') => void }) {
  return (
    <div role="radiogroup" aria-label="Search mode" className="inline-flex rounded-full border border-line bg-surface p-1 text-sm">
      {(['smart', 'strict'] as const).map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={mode === option}
          onClick={() => onChange(option)}
          title={option === 'smart' ? 'Fixes typos and reads Hinglish and short forms' : 'Searches exactly what you typed'}
          className={`rounded-full px-4 py-1.5 transition duration-300 ease-premium ${
            mode === option ? 'bg-ink text-canvas' : 'text-ink-muted hover:text-ink'
          }`}
        >
          {option === 'smart' ? 'Smart' : 'Strict'}
        </button>
      ))}
    </div>
  )
}

const VIEWS: { id: PriceView; label: string }[] = [
  { id: 'price', label: 'Price' },
  { id: 'monthly', label: 'Monthly EMI' },
  { id: 'exchange', label: 'Exchange' },
]

/** Shows each card's price as a sample monthly EMI or after a sample exchange. */
export function PriceViewChips({ view, onChange }: { view: PriceView; onChange: (view: PriceView) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <div role="radiogroup" aria-label="Effective price" className="inline-flex rounded-full border border-line bg-surface p-1 text-xs">
        {VIEWS.map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={view === option.id}
            onClick={() => onChange(option.id)}
            className={`rounded-full px-3 py-1.5 transition duration-300 ease-premium ${
              view === option.id ? 'bg-ink text-canvas' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
      {view !== 'price' && <p className="text-[11px] text-[#A86400]">{SAMPLE_LABEL}</p>}
    </div>
  )
}

/** Copies a clean link to this shortlist and a one-line summary. */
export function ShareShortlist({ build }: { build: () => { url: string; summary: string } }) {
  const [state, setState] = useState<'idle' | 'copied' | { text: string }>('idle')
  const share = async () => {
    const { url, summary } = build()
    const text = `${summary}\n${url}`
    try {
      await navigator.clipboard.writeText(text)
      setState('copied')
      window.setTimeout(() => setState('idle'), 2500)
    } catch {
      // Clipboard blocked: show the text so it can be copied by hand.
      setState({ text })
    }
  }
  return (
    <div className="relative">
      <button
        type="button"
        onClick={share}
        className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium transition duration-300 ease-premium hover:border-ink"
      >
        {state === 'copied' ? <Check aria-hidden="true" className="size-4 text-[#208356]" /> : <Link2 aria-hidden="true" className="size-4" />}
        {state === 'copied' ? 'Link copied' : 'Share shortlist'}
      </button>
      <span className="sr-only" aria-live="polite">
        {state === 'copied' ? 'Shortlist link and summary copied.' : ''}
      </span>
      {typeof state === 'object' && (
        <div className="absolute right-0 z-20 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-surface p-3 shadow-lg">
          <label className="text-xs text-ink-muted" htmlFor="shortlist-text">
            <Copy aria-hidden="true" className="mr-1 inline size-3.5" /> Copy this link
          </label>
          <textarea
            id="shortlist-text"
            readOnly
            value={state.text}
            onFocus={(event) => event.currentTarget.select()}
            className="mt-1 h-24 w-full resize-none rounded-xl border border-line bg-canvas p-2 text-xs"
          />
          <button type="button" onClick={() => setState('idle')} className="mt-1 text-xs underline">
            Close
          </button>
        </div>
      )}
    </div>
  )
}
